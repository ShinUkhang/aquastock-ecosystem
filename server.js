const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const {
  STOCK_CATALOG,
  findCatalogStock,
  searchCatalog,
  generateFallbackHistory,
  buildOfflineSnapshot
} = require('./docs/js/catalog-data.js');

const PORT = Number(process.env.PORT) || 3456;
const DOCS_DIR = path.join(__dirname, 'docs');
const CACHE_TTL_MS = 15 * 1000; // 15초 실시간 캐시 (refresh=1 시 즉시 우회)
const MARKET_TTL_MS = 15 * 1000;
const INTEL_TTL_MS = 3 * 60 * 1000;

const stockCache = new Map();
const intelCache = new Map();
const reutersCache = new Map();
let marketSummaryCache = null;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

const FETCH_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, text/html, application/xml, */*',
  'Accept-Language': 'ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7'
};

function parseNum(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const cleaned = String(val).replace(/[,%원$₩\s배조억USDKRW+]/g, '');
  if (!cleaned || cleaned === '-' || cleaned === 'N/A') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function parseSignedNum(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const cleaned = String(val).replace(/[,%원$₩\s주]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function decodeHtml(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/<[^>]*>/g, '')
    .trim();
}

async function fetchJson(url, timeoutMs = 4500) {
  const res = await fetch(url, {
    headers: FETCH_HEADERS,
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function fetchText(url, timeoutMs = 4500) {
  const res = await fetch(url, {
    headers: FETCH_HEADERS,
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

function normalizeSymbol(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (/^\d{6}$/.test(s)) {
    const cat = findCatalogStock(s);
    if (cat) return cat.symbol;
    return `${s}.KS`;
  }
  return s;
}

// === 0. 오늘의 실시간 시장 전광판 (코스피 · 코스닥 · 나스닥 · S&P500 · 원/달러 환율) ===
async function getMarketSummary(forceRefresh = false) {
  if (
    !forceRefresh &&
    marketSummaryCache &&
    Date.now() - marketSummaryCache.ts < MARKET_TTL_MS
  ) {
    return marketSummaryCache.data;
  }

  const [kospiRes, kosdaqRes, nasdaqRes, sp500Res, fxRes] = await Promise.allSettled([
    fetchJson('https://m.stock.naver.com/api/index/KOSPI/basic'),
    fetchJson('https://m.stock.naver.com/api/index/KOSDAQ/basic'),
    fetchJson('https://api.stock.naver.com/index/.IXIC/basic'),
    fetchJson('https://api.stock.naver.com/index/.INX/basic'),
    fetchJson(
      'https://m.stock.naver.com/front-api/marketIndex/productDetail?category=exchange&reutersCode=FX_USDKRW'
    )
  ]);

  const packIndex = (res, label, code) => {
    if (res.status !== 'fulfilled' || !res.value) return null;
    const v = res.value;
    return {
      code,
      label,
      price: v.closePrice || '-',
      change: v.compareToPreviousClosePrice || '0',
      changePercent: parseSignedNum(v.fluctuationsRatio) ?? 0,
      status: v.marketStatus || '',
      tradedAt: v.localTradedAt || ''
    };
  };

  const items = [
    packIndex(kospiRes, '코스피', 'KOSPI'),
    packIndex(kosdaqRes, '코스닥', 'KOSDAQ'),
    packIndex(nasdaqRes, '나스닥', 'IXIC'),
    packIndex(sp500Res, 'S&P500', 'INX')
  ].filter(Boolean);

  if (fxRes.status === 'fulfilled' && fxRes.value?.result) {
    const fx = fxRes.value.result;
    items.push({
      code: 'USDKRW',
      label: '원/달러',
      price: fx.calcPrice ? `${Number(fx.calcPrice).toLocaleString('ko-KR')}원` : '-',
      change: fx.fluctuations || '0',
      changePercent: parseSignedNum(fx.fluctuationsRatio) ?? 0,
      status: 'LIVE',
      tradedAt: fx.localTradedAt || ''
    });
  }

  const data = {
    source: '네이버 금융 실시간',
    items,
    updatedAt: new Date().toISOString()
  };
  marketSummaryCache = { ts: Date.now(), data };
  return data;
}

// === 1. 네이버 금융 국내 주식 (시세 · 수급 · 증권사 리포트 · 컨센서스 · 연간재무 · 일봉 차트 · 뉴스) ===
async function fetchNaverKoreanStock(code) {
  const [basicRes, integRes, financeRes, priceP1Res, priceP2Res, newsRes] =
    await Promise.allSettled([
      fetchJson(`https://m.stock.naver.com/api/stock/${code}/basic`),
      fetchJson(`https://m.stock.naver.com/api/stock/${code}/integration`),
      fetchJson(`https://m.stock.naver.com/api/stock/${code}/finance/annual`),
      fetchJson(`https://m.stock.naver.com/api/stock/${code}/price?page=1&pageSize=60`),
      fetchJson(`https://m.stock.naver.com/api/stock/${code}/price?page=2&pageSize=60`),
      fetchJson(`https://m.stock.naver.com/api/news/stock/${code}?pageSize=8`)
    ]);

  const basic = basicRes.status === 'fulfilled' ? basicRes.value : null;
  const integ = integRes.status === 'fulfilled' ? integRes.value : null;
  const finance = financeRes.status === 'fulfilled' ? financeRes.value : null;
  if (!basic && !integ) return null;

  const totalInfos = Array.isArray(integ?.totalInfos) ? integ.totalInfos : [];
  const infoMap = {};
  for (const item of totalInfos) {
    if (item?.code) infoMap[item.code] = item.value;
    if (item?.key) infoMap[item.key] = item.value;
  }

  const price = parseNum(basic?.closePrice) ?? parseNum(infoMap.lastClosePrice);
  const rawChange = parseSignedNum(basic?.compareToPreviousClosePrice);
  const rawPct = parseSignedNum(basic?.fluctuationsRatio);
  const isFalling = basic?.compareToPreviousPrice?.name === 'FALLING';
  const change =
    rawChange !== null ? (isFalling && rawChange > 0 ? -rawChange : rawChange) : null;
  const changePercent =
    rawPct !== null ? (isFalling && rawPct > 0 ? -rawPct : rawPct) : null;
  const prevClose =
    price !== null && change !== null ? price - change : parseNum(infoMap.lastClosePrice);

  let marketCap = null;
  const mcRaw = infoMap.marketValue || infoMap['시가총액'];
  if (typeof mcRaw === 'string') {
    const joMatch = mcRaw.match(/([\d,]+)\s*조/);
    const eokMatch = mcRaw.match(/([\d,]+)\s*억/);
    const jo = joMatch ? Number(joMatch[1].replace(/,/g, '')) : 0;
    const eok = eokMatch ? Number(eokMatch[1].replace(/,/g, '')) : 0;
    if (jo > 0 || eok > 0) marketCap = (jo * 10000 + eok) * 100000000;
  }

  // 일별 시세 차트 (네이버 실시간 120거래일 = 약 6개월~1년)
  const rawRows = [
    ...(priceP1Res.status === 'fulfilled' && Array.isArray(priceP1Res.value)
      ? priceP1Res.value
      : []),
    ...(priceP2Res.status === 'fulfilled' && Array.isArray(priceP2Res.value)
      ? priceP2Res.value
      : [])
  ];
  const seenDates = new Set();
  const history = [];
  for (const row of rawRows) {
    const dt = String(row.localTradedAt || '').slice(0, 10);
    const close = parseNum(row.closePrice);
    if (!dt || close === null || seenDates.has(dt)) continue;
    seenDates.add(dt);
    history.push({
      date: dt,
      close: Math.round(close),
      volume: parseNum(row.accumulatedTradingVolume) || 0
    });
  }
  history.sort((a, b) => (a.date < b.date ? -1 : 1));

  const validVols = history
    .slice(-20)
    .map((h) => h.volume)
    .filter((v) => v > 0);
  const avgVolume = validVols.length
    ? Math.round(validVols.reduce((a, b) => a + b, 0) / validVols.length)
    : null;

  // 오늘 장중 OHLC
  const todayRow = rawRows[0] || {};
  const todayStats = {
    open: parseNum(todayRow.openPrice) ?? parseNum(infoMap.openPrice),
    high: parseNum(todayRow.highPrice) ?? parseNum(infoMap.highPrice),
    low: parseNum(todayRow.lowPrice) ?? parseNum(infoMap.lowPrice),
    tradingValue: infoMap.accumulatedTradingValue || infoMap['거래대금'] || null,
    marketStatus: basic?.marketStatus || '',
    tradedAt: basic?.localTradedAt || ''
  };

  // 최근 5일 외국인/기관/개인 수급 (네이버 투자자별 매매동향)
  const dealTrends = (Array.isArray(integ?.dealTrendInfos) ? integ.dealTrendInfos : [])
    .slice(0, 5)
    .map((d) => ({
      date: d.bizdate
        ? `${d.bizdate.slice(0, 4)}-${d.bizdate.slice(4, 6)}-${d.bizdate.slice(6, 8)}`
        : '',
      close: parseNum(d.closePrice),
      foreignNet: parseSignedNum(d.foreignerPureBuyQuant) ?? 0,
      instNet: parseSignedNum(d.organPureBuyQuant) ?? 0,
      indivNet: parseSignedNum(d.individualPureBuyQuant) ?? 0,
      foreignRatio: parseNum(d.foreignerHoldRatio)
    }));

  // 국내 증권사 애널리스트 리포트 (대신증권, IBK투자증권, 삼성증권 등!)
  const brokerageReports = (Array.isArray(integ?.researches) ? integ.researches : [])
    .slice(0, 6)
    .map((r) => ({
      id: r.id,
      broker: r.bnm || '증권사',
      title: decodeHtml(r.tit),
      date: r.wdt ? `${r.wdt.slice(0, 4)}-${r.wdt.slice(4, 6)}-${r.wdt.slice(6, 8)}` : '',
      views: r.rcnt || '',
      url: `https://finance.naver.com/research/company_read.naver?nid=${r.id}`
    }));

  // 증권사 컨센서스 (투자의견 & 평균 목표주가)
  const consensus = integ?.consensusInfo
    ? {
        rating: parseNum(integ.consensusInfo.recommMean),
        targetMean: parseNum(integ.consensusInfo.priceTargetMean),
        targetHigh: parseNum(integ.consensusInfo.priceTargetHigh),
        targetLow: parseNum(integ.consensusInfo.priceTargetLow),
        updatedAt: integ.consensusInfo.createDate || ''
      }
    : null;

  // 실시간 뉴스
  const news = [];
  if (newsRes.status === 'fulfilled' && Array.isArray(newsRes.value)) {
    for (const group of newsRes.value) {
      const items = Array.isArray(group?.items) ? group.items : [group];
      for (const n of items) {
        if (!n?.title) continue;
        news.push({
          title: decodeHtml(n.title),
          source: n.officeName || '네이버 금융',
          date: n.datetime
            ? `${n.datetime.slice(0, 4)}-${n.datetime.slice(4, 6)}-${n.datetime.slice(6, 8)}`
            : '',
          url:
            n.officeId && n.articleId
              ? `https://n.news.naver.com/mnews/article/${n.officeId}/${n.articleId}`
              : `https://finance.naver.com/item/news.naver?code=${code}`
        });
        if (news.length >= 8) break;
      }
      if (news.length >= 8) break;
    }
  }

  const exchange = basic?.stockExchangeType?.nameEng || basic?.stockExchangeName || '';
  const market = exchange.toUpperCase().includes('KOSDAQ') ? 'KOSDAQ' : 'KOSPI';

  // 장외/시간외(프리·애프터) 가격
  const over = basic?.overMarketPriceInfo;
  const overMarket =
    over && over.overPrice
      ? {
          session: over.tradingSessionType || 'AFTER_MARKET',
          status: over.overMarketStatus || '',
          price: parseNum(over.overPrice),
          change: parseSignedNum(over.compareToPreviousClosePrice),
          changePercent: parseSignedNum(over.fluctuationsRatio),
          tradedAt: over.localTradedAt || ''
        }
      : null;

  // 연간 재무제표에서 실제 최신 ROE & 주당배당금(DPS) 추출
  let finRoe = null;
  let finDps = null;
  const finRows = finance?.financeInfo?.rowList || [];
  const latestNonNull = (row) => {
    if (!row?.columns) return null;
    const keys = Object.keys(row.columns).sort();
    for (let i = keys.length - 1; i >= 0; i--) {
      const v = parseSignedNum(row.columns[keys[i]]?.value);
      if (v !== null) return v;
    }
    return null;
  };
  for (const row of finRows) {
    if (row.title === 'ROE') finRoe = latestNonNull(row);
    if (row.title === '주당배당금') finDps = latestNonNull(row);
  }

  const rawDps = parseNum(infoMap.dividend || infoMap['주당배당금']) ?? finDps;
  let rawDivYield = parseNum(infoMap.dividendYieldRatio || infoMap['배당수익률']);
  if (rawDivYield === null && rawDps && price > 0) {
    rawDivYield = Number(((rawDps / price) * 100).toFixed(2));
  }

  return {
    name: basic?.stockName || integ?.stockName || null,
    market,
    price,
    prevClose,
    change,
    changePercent,
    marketCap,
    per: parseNum(infoMap.per || infoMap['PER']),
    pbr: parseNum(infoMap.pbr || infoMap['PBR']),
    roe: finRoe,
    eps: parseNum(infoMap.eps || infoMap['EPS']),
    dividendYield: rawDivYield ?? 0,
    dividendPerShare: rawDps ?? 0,
    exDividendAt: infoMap.exDividendAt || null,
    dividendAt: infoMap.dividendAt || null,
    high52w: parseNum(infoMap.highPriceOf52Weeks || infoMap['52주 최고']),
    low52w: parseNum(infoMap.lowPriceOf52Weeks || infoMap['52주 최저']),
    volume:
      parseNum(todayRow.accumulatedTradingVolume) ??
      parseNum(infoMap.accumulatedTradingVolume || infoMap['거래량']),
    avgVolume,
    foreignRatio:
      dealTrends[0]?.foreignRatio ??
      parseNum(infoMap.foreignRate || infoMap['외국인소진율']),
    targetPrice: consensus?.targetMean ?? null,
    consensus,
    dealTrends,
    brokerageReports,
    todayStats,
    overMarket,
    history,
    news,
    liveProvider: '네이버 금융 · 증권사 리포트 실시간'
  };
}

// === 2. 네이버 금융 미국/해외 주식 실시간 API (정규장 + 프리/애프터마켓 + 컨센서스 + 배당락일!) ===
async function resolveNaverUsReutersCode(ticker) {
  const key = ticker.toUpperCase();
  if (reutersCache.has(key)) return reutersCache.get(key);

  try {
    const ac = await fetchJson(
      `https://ac.stock.naver.com/ac?q=${encodeURIComponent(key)}&target=stock`,
      3500
    );
    const items = Array.isArray(ac?.items) ? ac.items : [];
    const exact = items.find(
      (i) => i.nationCode === 'USA' && String(i.code || '').toUpperCase() === key
    );
    if (exact?.reutersCode) {
      const info = {
        reutersCode: exact.reutersCode,
        isEtf:
          String(exact.name || '').toUpperCase().includes('ETF') ||
          exact.typeCode === 'AMEX',
        korName: exact.name
      };
      reutersCache.set(key, info);
      return info;
    }
  } catch {
    // fallback candidates
  }
  return { reutersCode: `${key}.O`, isEtf: false, korName: null };
}

async function fetchNaverUsStock(ticker) {
  const resolved = await resolveNaverUsReutersCode(ticker);
  const candidates = [
    resolved.isEtf
      ? `https://api.stock.naver.com/etf/${encodeURIComponent(resolved.reutersCode)}`
      : `https://api.stock.naver.com/stock/${encodeURIComponent(resolved.reutersCode)}`,
    `https://api.stock.naver.com/stock/${encodeURIComponent(resolved.reutersCode)}`,
    `https://api.stock.naver.com/etf/${encodeURIComponent(resolved.reutersCode)}`,
    `https://api.stock.naver.com/stock/${encodeURIComponent(ticker)}`
  ];

  let baseUrl = null;
  let basic = null;
  for (const cand of candidates) {
    try {
      const b = await fetchJson(`${cand}/basic`, 4000);
      if (b && (b.closePrice || b.closePriceRaw)) {
        basic = b;
        baseUrl = cand;
        break;
      }
    } catch {
      // try next
    }
  }

  if (!basic || !baseUrl) return null;

  const [integRes, priceP1Res, priceP2Res] = await Promise.allSettled([
    fetchJson(`${baseUrl}/integration`, 4000),
    fetchJson(`${baseUrl}/price?page=1&pageSize=60`, 4000),
    fetchJson(`${baseUrl}/price?page=2&pageSize=60`, 4000)
  ]);

  const integ = integRes.status === 'fulfilled' ? integRes.value : null;

  const totalInfos = Array.isArray(basic.stockItemTotalInfos)
    ? basic.stockItemTotalInfos
    : [];
  const infoMap = {};
  for (const item of totalInfos) {
    if (item?.code) infoMap[item.code] = item.value;
    if (item?.key) infoMap[item.key] = item.value;
  }

  const price = parseNum(basic.closePriceRaw ?? basic.closePrice);
  const rawChg = parseSignedNum(
    basic.compareToPreviousClosePriceRaw ?? basic.compareToPreviousClosePrice
  );
  const rawPct = parseSignedNum(basic.fluctuationsRatioRaw ?? basic.fluctuationsRatio);
  const isFalling = basic?.compareToPreviousPrice?.name === 'FALLING';
  const change =
    rawChg !== null ? (isFalling && rawChg > 0 ? -rawChg : rawChg) : null;
  const changePercent =
    rawPct !== null ? (isFalling && rawPct > 0 ? -rawPct : rawPct) : null;
  const prevClose =
    price !== null && change !== null
      ? Number((price - change).toFixed(2))
      : parseNum(infoMap.basePrice);

  const marketCap = parseNum(basic.marketValueFullRaw);

  // 일별 차트
  const rawRows = [
    ...(priceP1Res.status === 'fulfilled' && Array.isArray(priceP1Res.value)
      ? priceP1Res.value
      : []),
    ...(priceP2Res.status === 'fulfilled' && Array.isArray(priceP2Res.value)
      ? priceP2Res.value
      : [])
  ];
  const seenDates = new Set();
  const history = [];
  for (const row of rawRows) {
    const dt = String(row.localTradedAt || '').slice(0, 10);
    const close = parseNum(row.closePrice);
    if (!dt || close === null || seenDates.has(dt)) continue;
    seenDates.add(dt);
    history.push({
      date: dt,
      close: Number(close.toFixed(2)),
      volume: parseNum(row.accumulatedTradingVolume) || 0
    });
  }
  history.sort((a, b) => (a.date < b.date ? -1 : 1));

  // 프리마켓 / 애프터마켓 실시간 정보
  const over = basic.overMarketPriceInfo;
  const overMarket =
    over && (over.overPriceRaw || over.overPrice)
      ? {
          session: over.tradingSessionType || 'PRE_MARKET',
          status: over.overMarketStatus || '',
          price: parseNum(over.overPriceRaw ?? over.overPrice),
          change: parseSignedNum(
            over.compareToPreviousClosePriceRaw ?? over.compareToPreviousClosePrice
          ),
          changePercent: parseSignedNum(
            over.fluctuationsRatioRaw ?? over.fluctuationsRatio
          ),
          tradedAt: over.localTradedAt || ''
        }
      : null;

  // 글로벌 애널리스트 컨센서스
  const consensus = integ?.consensusInfo
    ? {
        rating: parseNum(integ.consensusInfo.recommMean),
        targetMean: parseNum(integ.consensusInfo.priceTargetMean),
        targetHigh: parseNum(integ.consensusInfo.priceTargetHigh),
        targetLow: parseNum(integ.consensusInfo.priceTargetLow),
        updatedAt: integ.consensusInfo.createDate || ''
      }
    : null;

  // 해외 리포트가 있으면 수집
  const brokerageReports = (Array.isArray(integ?.reports) ? integ.reports : [])
    .slice(0, 5)
    .map((r) => ({
      broker: r.brokerName || r.officeName || '글로벌 리포트',
      title: decodeHtml(r.title || r.tit || ''),
      date: r.writeDate || r.wdt || '',
      url: r.url || `https://m.stock.naver.com/worldstock/stock/${resolved.reutersCode}/total`
    }))
    .filter((r) => r.title);

  const todayStats = {
    open: parseNum(basic.openPriceRaw ?? infoMap.openPrice),
    high: parseNum(basic.highPriceRaw ?? infoMap.highPrice),
    low: parseNum(basic.lowPriceRaw ?? infoMap.lowPrice),
    tradingValue: infoMap.accumulatedTradingValue || null,
    marketStatus: basic.marketStatus || '',
    tradedAt: basic.localTradedAt || ''
  };

  return {
    name: basic.stockName || resolved.korName || ticker,
    enName: basic.stockNameEng || ticker,
    reutersCode: basic.reutersCode || resolved.reutersCode,
    sector: infoMap.industryGroupKor || basic.industryCodeType?.industryGroupKor || null,
    market: 'US',
    currency: 'USD',
    price,
    prevClose,
    change,
    changePercent,
    marketCap,
    per: parseNum(infoMap.per),
    pbr: parseNum(infoMap.pbr),
    eps: parseNum(infoMap.eps),
    dividendYield: parseNum(infoMap.dividendYieldRatio),
    dividendPerShare: parseNum(infoMap.dividend),
    exDividendAt: infoMap.exDividendAt || null,
    dividendAt: infoMap.dividendAt || null,
    high52w: parseNum(infoMap.highPriceOf52Weeks),
    low52w: parseNum(infoMap.lowPriceOf52Weeks),
    volume: parseNum(basic.accumulatedTradingVolumeRaw ?? infoMap.accumulatedTradingVolume),
    avgVolume: null,
    targetPrice: consensus?.targetMean ?? null,
    consensus,
    dealTrends: [],
    brokerageReports,
    todayStats,
    overMarket,
    history,
    liveProvider: '네이버 해외주식 · 글로벌 컨센서스 실시간'
  };
}

// === 3. Google News RSS (한국어 뉴스 보강) ===
async function fetchGoogleNewsRss(query) {
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(
      `${query} 주가`
    )}&hl=ko&gl=KR&ceid=KR:ko`;
    const xml = await fetchText(url, 4000);
    const items = [];
    const regex = /<item>([\s\S]*?)<\/item>/g;
    let m;
    while ((m = regex.exec(xml)) !== null && items.length < 7) {
      const block = m[1];
      const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/);
      const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/);
      const dateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
      const srcMatch = block.match(/<source[^>]*>([\s\S]*?)<\/source>/);
      if (!titleMatch || !linkMatch) continue;
      let dateStr = '';
      if (dateMatch) {
        const d = new Date(dateMatch[1]);
        if (!Number.isNaN(d.getTime())) dateStr = d.toISOString().slice(0, 10);
      }
      items.push({
        title: decodeHtml(titleMatch[1]),
        source: srcMatch ? decodeHtml(srcMatch[1]) : 'Google 뉴스',
        date: dateStr,
        url: decodeHtml(linkMatch[1])
      });
    }
    return items;
  } catch {
    return [];
  }
}

// === 4. YouTube 실시간 분석 영상 수집 (API 키 불필요) ===
async function fetchYouTubeVideos(name, code, market) {
  const q = market === 'US' ? `${name} ${code} 주식 분석` : `${name} 주식 분석 전망`;
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
  try {
    const html = await fetchText(searchUrl, 5000);
    const marker = 'var ytInitialData = ';
    const idx = html.indexOf(marker);
    if (idx === -1) return [];
    const start = idx + marker.length;
    const end = html.indexOf(';</script>', start);
    if (end === -1) return [];
    const json = JSON.parse(html.slice(start, end));

    const videos = [];
    const seen = new Set();

    function walk(node) {
      if (!node || typeof node !== 'object' || videos.length >= 6) return;
      if (node.videoRenderer && node.videoRenderer.videoId) {
        const vr = node.videoRenderer;
        const vid = vr.videoId;
        if (!seen.has(vid)) {
          seen.add(vid);
          const title =
            vr.title?.runs?.map((r) => r.text).join('') || vr.title?.simpleText || '';
          const channel =
            vr.ownerText?.runs?.[0]?.text ||
            vr.longBylineText?.runs?.[0]?.text ||
            'YouTube';
          const published = vr.publishedTimeText?.simpleText || '';
          const views =
            vr.shortViewCountText?.simpleText || vr.viewCountText?.simpleText || '';
          const duration = vr.lengthText?.simpleText || '';
          const thumb =
            vr.thumbnail?.thumbnails?.[vr.thumbnail.thumbnails.length - 1]?.url ||
            `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`;

          if (title) {
            videos.push({
              videoId: vid,
              title,
              channel,
              published,
              views,
              duration,
              thumbnail: thumb,
              url: `https://www.youtube.com/watch?v=${vid}`
            });
          }
        }
        return;
      }
      if (Array.isArray(node)) {
        for (const el of node) walk(el);
      } else {
        for (const key of Object.keys(node)) walk(node[key]);
      }
    }

    walk(json);
    return videos;
  } catch {
    return [];
  }
}

// === 5. DART / KRX / SEC 실시간 전자공시 ===
async function fetchDartDisclosures(code, name, market) {
  const isKorean = market === 'KOSPI' || market === 'KOSDAQ';

  if (!isKorean) {
    try {
      const secRes = await fetch(
        `https://efts.sec.gov/LATEST/search-index?q=${encodeURIComponent(
          code
        )}&forms=10-K,10-Q,8-K`,
        {
          headers: {
            'User-Agent': 'AquaStockResearch/1.0 (contact@aquastock.local)',
            Accept: 'application/json'
          },
          signal: AbortSignal.timeout(4000)
        }
      );
      if (secRes.ok) {
        const secData = await secRes.json();
        const hits = secData?.hits?.hits || [];
        const list = hits.slice(0, 6).map((h) => {
          const src = h._source || {};
          return {
            title: `[${src.form || 'SEC'}] ${src.display_names?.[0] || name} — ${
              src.file_description || src.form || '정기/수시 공시'
            }`,
            source: 'SEC EDGAR',
            date: src.file_date || '',
            badge: src.form || 'SEC',
            url: `https://www.sec.gov/edgar/browse/?CIK=${encodeURIComponent(code)}`
          };
        });
        if (list.length) return list;
      }
    } catch {
      // ignore
    }
    return [];
  }

  const disclosures = [];
  try {
    const data = await fetchJson(
      `https://m.stock.naver.com/api/stock/${code}/disclosure?pageSize=10`,
      4500
    );
    const items = Array.isArray(data)
      ? data
      : Array.isArray(data?.disclosures)
        ? data.disclosures
        : Array.isArray(data?.items)
          ? data.items
          : [];
    for (const item of items) {
      const title = decodeHtml(item.title || item.tit || item.subject || '');
      if (!title) continue;
      const rawDate = String(item.datetime || item.date || item.dt || item.regDate || '');
      let fmtDate = rawDate;
      if (rawDate.includes('T')) {
        fmtDate = rawDate.slice(0, 10);
      } else if (rawDate.length >= 8 && /^\d{8}/.test(rawDate)) {
        fmtDate = `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`;
      }
      const badge = title.includes('배당')
        ? '배당공시'
        : title.includes('실적') || title.includes('매출') || title.includes('영업')
          ? '실적공시'
          : title.includes('자기주식') || title.includes('소각')
            ? '자사주'
            : title.includes('보고서')
              ? '정기보고서'
              : 'DART/KRX';
      const detailUrl = item.disclosureId
        ? `https://m.stock.naver.com/domestic/stock/${code}/notice/${item.disclosureId}`
        : item.url ||
          `https://dart.fss.or.kr/dsab007/main.do?option=corp&textCrpNm=${encodeURIComponent(
            name
          )}`;
      disclosures.push({
        title,
        source: item.author || item.info || item.source || 'DART / KRX 공시',
        date: fmtDate,
        badge,
        url: detailUrl
      });
      if (disclosures.length >= 10) break;
    }
  } catch {
    // ignore
  }
  return disclosures;
}

// === 통합 인텔리전스 (뉴스 + 유튜브 + DART/SEC 공시) ===
async function getStockIntel(symbol, name, market, forceRefresh = false) {
  const key = `${symbol}:${name}`;
  const cached = intelCache.get(key);
  if (!forceRefresh && cached && Date.now() - cached.ts < INTEL_TTL_MS) {
    return cached.data;
  }

  const code = symbol.replace(/\.(KS|KQ)$/i, '');
  const isKorean = market === 'KOSPI' || market === 'KOSDAQ';

  const [naverNewsRes, googleNewsRes, youtubeRes, dartRes] = await Promise.allSettled([
    isKorean
      ? fetchJson(`https://m.stock.naver.com/api/news/stock/${code}?pageSize=8`)
      : Promise.resolve([]),
    fetchGoogleNewsRss(name),
    fetchYouTubeVideos(name, code, market),
    fetchDartDisclosures(code, name, market)
  ]);

  const newsList = [];
  const seenTitles = new Set();
  const pushNews = (item) => {
    if (!item?.title) return;
    const norm = item.title.slice(0, 26);
    if (seenTitles.has(norm)) return;
    seenTitles.add(norm);
    newsList.push(item);
  };

  if (naverNewsRes.status === 'fulfilled' && Array.isArray(naverNewsRes.value)) {
    for (const group of naverNewsRes.value) {
      const items = Array.isArray(group?.items) ? group.items : [group];
      for (const n of items) {
        if (!n?.title) continue;
        pushNews({
          title: decodeHtml(n.title),
          source: n.officeName || '네이버 금융',
          date: n.datetime
            ? `${n.datetime.slice(0, 4)}-${n.datetime.slice(4, 6)}-${n.datetime.slice(6, 8)}`
            : '',
          url:
            n.officeId && n.articleId
              ? `https://n.news.naver.com/mnews/article/${n.officeId}/${n.articleId}`
              : `https://finance.naver.com/item/news.naver?code=${code}`
        });
      }
    }
  }
  if (googleNewsRes.status === 'fulfilled') {
    for (const n of googleNewsRes.value) pushNews(n);
  }

  const youtube = youtubeRes.status === 'fulfilled' ? youtubeRes.value : [];
  const disclosures = dartRes.status === 'fulfilled' ? dartRes.value : [];

  const links = {
    dart: isKorean
      ? `https://dart.fss.or.kr/dsab007/main.do?option=corp&textCrpNm=${encodeURIComponent(name)}`
      : `https://www.sec.gov/edgar/browse/?CIK=${encodeURIComponent(code)}`,
    naverFinance: isKorean
      ? `https://finance.naver.com/item/main.naver?code=${code}`
      : `https://m.stock.naver.com/worldstock/stock/${encodeURIComponent(
          reutersCache.get(code)?.reutersCode || `${code}.O`
        )}/total`,
    youtubeSearch: `https://www.youtube.com/results?search_query=${encodeURIComponent(
      `${name} 주식 분석 전망`
    )}`,
    youtubeEarnings: `https://www.youtube.com/results?search_query=${encodeURIComponent(
      `${name} 실적 배당 분석`
    )}`,
    googleNews: `https://news.google.com/search?q=${encodeURIComponent(
      `${name} 주가`
    )}&hl=ko&gl=KR&ceid=KR:ko`
  };

  const payload = {
    symbol,
    name,
    market,
    news: newsList.slice(0, 10),
    youtube: youtube.slice(0, 6),
    disclosures: disclosures.slice(0, 10),
    links,
    liveFetched: newsList.length > 0 || youtube.length > 0 || disclosures.length > 0,
    fetchedAt: new Date().toISOString()
  };

  intelCache.set(key, { ts: Date.now(), data: payload });
  return payload;
}

// === 통합 종목 데이터 (국내/미국 모두 네이버 실시간 우선!) ===
async function getStockData(rawSymbol, forceRefresh = false) {
  const symbol = normalizeSymbol(rawSymbol);
  const cached = stockCache.get(symbol);
  if (!forceRefresh && cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.data;
  }

  const catalogItem = findCatalogStock(symbol);
  const isKorean = /\.(KS|KQ)$/i.test(symbol);
  const code = symbol.replace(/\.(KS|KQ)$/i, '');

  let live = null;
  try {
    live = isKorean ? await fetchNaverKoreanStock(code) : await fetchNaverUsStock(code);
  } catch {
    live = null;
  }

  const hasLive = Boolean(live && live.price !== null && live.price !== undefined);

  if (!hasLive && catalogItem) {
    const snap = buildOfflineSnapshot(catalogItem);
    stockCache.set(symbol, { ts: Date.now(), data: snap });
    return snap;
  }

  if (!hasLive && !catalogItem) {
    return null;
  }

  const fb = catalogItem?.fallback || {};
  const market =
    catalogItem?.market ||
    live?.market ||
    (symbol.endsWith('.KQ') ? 'KOSDAQ' : symbol.endsWith('.KS') ? 'KOSPI' : 'US');
  const currency = catalogItem?.currency || live?.currency || (isKorean ? 'KRW' : 'USD');

  const price = live.price ?? fb.price ?? 0;
  const prevClose = live.prevClose ?? fb.prevClose ?? price;
  const change =
    live.change ?? (price && prevClose ? Number((price - prevClose).toFixed(2)) : 0);
  const changePercent =
    live.changePercent ??
    (prevClose ? Number(((change / prevClose) * 100).toFixed(2)) : 0);

  const history =
    live.history?.length > 10
      ? live.history
      : catalogItem
        ? generateFallbackHistory(catalogItem, 240)
        : [];

  const merged = {
    symbol,
    code,
    name: catalogItem?.name || live.name || symbol,
    enName: catalogItem?.enName || live.enName || symbol,
    reutersCode: live.reutersCode || code,
    market,
    sector: catalogItem?.sector || live.sector || (isKorean ? '국내 상장종목' : '미국 상장종목'),
    currency,
    dividendFrequency: catalogItem?.dividendFrequency || '공시 확인',
    summary:
      catalogItem?.summary ||
      `${market} 상장 종목 (${symbol}). 네이버 금융 실시간 시세·증권사 컨센서스·수급·유튜브·뉴스·DART 공시를 통합 분석합니다.`,
    relations: catalogItem?.relations || [],
    checkpoints: catalogItem?.checkpoints || [
      {
        category: '수급/리포트',
        title: '외국인·기관 최근 수급과 증권사 목표가 변화 확인',
        detail: '네이버 금융 수급 및 최신 증권사 리포트 논리를 함께 점검하세요.'
      },
      {
        category: '실적/공시',
        title: 'DART/SEC 정기보고서 및 최근 수시공시 확인',
        detail: '공시 탭에서 배당·실적·자사주 관련 주요 공시를 놓치지 마세요.'
      }
    ],
    price,
    prevClose,
    change,
    changePercent,
    marketCap: live.marketCap ?? null,
    per: live.per ?? null,
    pbr: live.pbr ?? null,
    roe: live.roe ?? null,
    eps: live.eps ?? null,
    dividendYield: live.dividendYield ?? 0,
    dividendPerShare: live.dividendPerShare ?? 0,
    exDividendAt: live.exDividendAt || null,
    dividendAt: live.dividendAt || null,
    high52w: live.high52w ?? null,
    low52w: live.low52w ?? null,
    volume: live.volume ?? 0,
    avgVolume: live.avgVolume ?? live.volume ?? 0,
    beta: fb.beta ?? (market === 'KOSDAQ' ? 1.45 : 1.0),
    foreignRatio: live.foreignRatio ?? null,
    targetPrice: live.targetPrice ?? null,
    consensus: live.consensus || null,
    dealTrends: live.dealTrends || [],
    brokerageReports: live.brokerageReports || [],
    todayStats: live.todayStats || null,
    overMarket: live.overMarket || null,
    history,
    news: live.news || [],
    dataSource: 'live',
    liveProvider: live.liveProvider || '네이버 금융 실시간',
    updatedAt: new Date().toISOString()
  };

  stockCache.set(symbol, { ts: Date.now(), data: merged });
  return merged;
}

// === 통합 검색 (로컬 카탈로그 + 네이버 국내/해외 실시간 자동완성!) ===
async function searchStocks(query) {
  const localMatches = searchCatalog(query).map((s) => ({
    symbol: s.symbol,
    code: s.code,
    name: s.name,
    enName: s.enName,
    market: s.market,
    sector: s.sector,
    inCatalog: true
  }));

  if (!query || !query.trim()) return localMatches;

  const seen = new Set(localMatches.map((m) => m.symbol.toUpperCase()));
  const extra = [];

  try {
    const naverAc = await fetchJson(
      `https://ac.stock.naver.com/ac?q=${encodeURIComponent(query.trim())}&target=stock`,
      3500
    );
    if (Array.isArray(naverAc?.items)) {
      for (const item of naverAc.items) {
        if (!item?.code) continue;
        if (item.nationCode === 'KOR' && /^\d{6}$/.test(item.code)) {
          const isKosdaq = String(item.typeCode || '').toUpperCase().includes('KOSDAQ');
          const symbol = `${item.code}.${isKosdaq ? 'KQ' : 'KS'}`;
          if (seen.has(symbol)) continue;
          seen.add(symbol);
          extra.push({
            symbol,
            code: item.code,
            name: item.name,
            enName: item.name,
            market: isKosdaq ? 'KOSDAQ' : 'KOSPI',
            sector: item.typeName || '국내주식',
            inCatalog: false
          });
        } else if (item.nationCode === 'USA') {
          const sym = String(item.code).toUpperCase();
          if (seen.has(sym)) continue;
          seen.add(sym);
          if (item.reutersCode) {
            reutersCache.set(sym, {
              reutersCode: item.reutersCode,
              isEtf:
                String(item.name || '').toUpperCase().includes('ETF') ||
                item.typeCode === 'AMEX',
              korName: item.name
            });
          }
          extra.push({
            symbol: sym,
            code: sym,
            name: item.name || sym,
            enName: sym,
            market: 'US',
            sector: item.typeName || '미국주식',
            inCatalog: false
          });
        }
      }
    }
  } catch {
    // ignore
  }

  return [...localMatches, ...extra].slice(0, 16);
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(payload));
}

function serveStatic(reqPath, res) {
  const cleanPath = reqPath === '/' ? '/index.html' : reqPath;
  const safePath = path.normalize(cleanPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(DOCS_DIR, safePath);

  if (!filePath.startsWith(DOCS_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream'
    });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const parsed = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = parsed.pathname;
    const forceRefresh = parsed.searchParams.get('refresh') === '1';

    if (pathname === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        mode: 'live-naver-server',
        provider: '네이버 금융 · 증권사 리포트 · DART · 유튜브 실시간',
        version: '2.0.0'
      });
    }

    if (pathname === '/api/market-summary') {
      const summary = await getMarketSummary(forceRefresh);
      return sendJson(res, 200, summary);
    }

    if (pathname === '/api/catalog') {
      return sendJson(
        res,
        200,
        STOCK_CATALOG.map((s) => ({
          symbol: s.symbol,
          code: s.code,
          name: s.name,
          enName: s.enName,
          market: s.market,
          sector: s.sector
        }))
      );
    }

    if (pathname === '/api/search') {
      const q = parsed.searchParams.get('q') || '';
      const results = await searchStocks(q);
      return sendJson(res, 200, { results });
    }

    if (pathname === '/api/stock') {
      const symbol = parsed.searchParams.get('symbol') || '';
      if (!symbol) return sendJson(res, 400, { error: 'symbol 파라미터가 필요합니다.' });
      const data = await getStockData(symbol, forceRefresh);
      if (!data) {
        return sendJson(res, 404, {
          error: `'${symbol}' 종목 데이터를 찾을 수 없습니다. 티커 또는 6자리 종목코드를 확인해주세요.`
        });
      }
      return sendJson(res, 200, data);
    }

    if (pathname === '/api/intel') {
      const symbol = normalizeSymbol(parsed.searchParams.get('symbol') || '');
      const catalogItem = findCatalogStock(symbol);
      const name = parsed.searchParams.get('name') || catalogItem?.name || symbol;
      const market =
        parsed.searchParams.get('market') ||
        catalogItem?.market ||
        (symbol.endsWith('.KQ') ? 'KOSDAQ' : symbol.endsWith('.KS') ? 'KOSPI' : 'US');
      const intel = await getStockIntel(symbol, name, market, forceRefresh);
      return sendJson(res, 200, intel);
    }

    serveStatic(pathname, res);
  } catch (err) {
    console.error('[Server Error]', err);
    sendJson(res, 500, { error: '서버 처리 중 오류가 발생했습니다.' });
  }
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`\n🐠 AquaStock 네이버 금융·증권사 실시간 생태계 서버 실행 중!`);
    console.log(`👉 브라우저에서 열기: http://localhost:${PORT}\n`);
  });
}

module.exports = {
  getMarketSummary,
  getStockData,
  getStockIntel,
  searchStocks
};
