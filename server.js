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
const CACHE_TTL_MS = 90 * 1000;
const INTEL_TTL_MS = 5 * 60 * 1000;
const stockCache = new Map();
const intelCache = new Map();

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
  const cleaned = String(val).replace(/[,%원$₩\s배조억]/g, '');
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

// === 1. 네이버 금융 시세/지표/뉴스 ===
async function fetchNaverStock(code) {
  const [basicRes, integRes, newsRes] = await Promise.allSettled([
    fetchJson(`https://m.stock.naver.com/api/stock/${code}/basic`),
    fetchJson(`https://m.stock.naver.com/api/stock/${code}/integration`),
    fetchJson(`https://m.stock.naver.com/api/news/stock/${code}?pageSize=8`)
  ]);

  const basic = basicRes.status === 'fulfilled' ? basicRes.value : null;
  const integ = integRes.status === 'fulfilled' ? integRes.value : null;
  const newsRaw = newsRes.status === 'fulfilled' ? newsRes.value : null;

  if (!basic && !integ) return null;

  const totalInfos = Array.isArray(integ?.totalInfos) ? integ.totalInfos : [];
  const infoMap = {};
  for (const item of totalInfos) {
    if (item && item.code) infoMap[item.code] = item.value;
    if (item && item.key) infoMap[item.key] = item.value;
  }

  const price = parseNum(basic?.closePrice) ?? parseNum(infoMap.lastClosePrice);
  const change = parseNum(basic?.compareToPreviousClosePrice);
  const changePercent = parseNum(basic?.fluctuationsRatio);
  const prevClose =
    price !== null && change !== null ? price - change : parseNum(infoMap.lastClosePrice);

  let marketCap = null;
  const mcRaw = infoMap.marketValue || infoMap['시가총액'];
  if (typeof mcRaw === 'string') {
    const joMatch = mcRaw.match(/([\d,]+)\s*조/);
    const eokMatch = mcRaw.match(/([\d,]+)\s*억/);
    const jo = joMatch ? Number(joMatch[1].replace(/,/g, '')) : 0;
    const eok = eokMatch ? Number(eokMatch[1].replace(/,/g, '')) : 0;
    if (jo > 0 || eok > 0) {
      marketCap = (jo * 10000 + eok) * 100000000;
    }
  }

  const news = [];
  if (Array.isArray(newsRaw)) {
    for (const group of newsRaw) {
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
    eps: parseNum(infoMap.eps || infoMap['EPS']),
    dividendYield: parseNum(infoMap.dividendYieldRatio || infoMap['배당수익률']),
    dividendPerShare: parseNum(infoMap.dividend || infoMap['주당배당금']),
    high52w: parseNum(infoMap.highPriceOf52Weeks || infoMap['52주 최고']),
    low52w: parseNum(infoMap.lowPriceOf52Weeks || infoMap['52주 최저']),
    volume: parseNum(infoMap.accumulatedTradingVolume || infoMap['거래량']),
    foreignRatio: parseNum(infoMap.foreignRate || infoMap['외국인소진율']),
    targetPrice: parseNum(integ?.consensusInfo?.priceTargetMean),
    news
  };
}

// === 2. 야후 파이낸스 차트 & 해외 뉴스 ===
async function fetchYahooChart(symbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    symbol
  )}?range=1y&interval=1d`;
  const data = await fetchJson(url);
  const result = data?.chart?.result?.[0];
  if (!result) return null;

  const meta = result.meta || {};
  const timestamps = result.timestamp || [];
  const quote = result.indicators?.quote?.[0] || {};
  const closes = quote.close || [];
  const volumes = quote.volume || [];

  const history = [];
  for (let i = 0; i < timestamps.length; i++) {
    const c = closes[i];
    if (c === null || c === undefined || !Number.isFinite(c)) continue;
    history.push({
      date: new Date(timestamps[i] * 1000).toISOString().slice(0, 10),
      close: meta.currency === 'KRW' ? Math.round(c) : Number(c.toFixed(2)),
      volume: volumes[i] || 0
    });
  }

  const validVols = history
    .slice(-20)
    .map((h) => h.volume)
    .filter((v) => v > 0);
  const avgVolume = validVols.length
    ? Math.round(validVols.reduce((a, b) => a + b, 0) / validVols.length)
    : null;

  const price =
    meta.regularMarketPrice ?? (history.length ? history[history.length - 1].close : null);
  const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? null;
  const change =
    price !== null && prevClose !== null ? Number((price - prevClose).toFixed(2)) : null;
  const changePercent =
    change !== null && prevClose ? Number(((change / prevClose) * 100).toFixed(2)) : null;

  return {
    name: meta.shortName || meta.longName || symbol,
    currency: meta.currency || (symbol.endsWith('.KS') || symbol.endsWith('.KQ') ? 'KRW' : 'USD'),
    price,
    prevClose,
    change,
    changePercent,
    high52w: meta.fiftyTwoWeekHigh ?? null,
    low52w: meta.fiftyTwoWeekLow ?? null,
    volume:
      meta.regularMarketVolume ?? (history.length ? history[history.length - 1].volume : null),
    avgVolume,
    history
  };
}

async function fetchYahooNews(symbol) {
  try {
    const data = await fetchJson(
      `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
        symbol
      )}&quotesCount=1&newsCount=6`
    );
    const items = Array.isArray(data?.news) ? data.news : [];
    return items.map((n) => ({
      title: decodeHtml(n.title),
      source: n.publisher || 'Yahoo Finance',
      date: n.providerPublishTime
        ? new Date(n.providerPublishTime * 1000).toISOString().slice(0, 10)
        : '',
      url: n.link || `https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}`
    }));
  } catch {
    return [];
  }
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
    while ((m = regex.exec(xml)) !== null && items.length < 6) {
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
            vr.title?.runs?.map((r) => r.text).join('') ||
            vr.title?.simpleText ||
            '';
          const channel =
            vr.ownerText?.runs?.[0]?.text ||
            vr.longBylineText?.runs?.[0]?.text ||
            'YouTube';
          const published = vr.publishedTimeText?.simpleText || '';
          const views = vr.shortViewCountText?.simpleText || vr.viewCountText?.simpleText || '';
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

// === 5. DART 전자공시 / KRX 공시 / SEC 공시 수집 ===
async function fetchDartDisclosures(code, name, market) {
  const isKorean = market === 'KOSPI' || market === 'KOSDAQ';

  if (!isKorean) {
    // 미국 주식: SEC EDGAR 공식 검색 연동 + 최근 공시 안내
    try {
      const secRes = await fetch(
        `https://efts.sec.gov/LATEST/search-index?q=${encodeURIComponent(code)}&forms=10-K,10-Q,8-K`,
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
            title: `[${src.form || 'SEC'}] ${src.display_names?.[0] || name} — ${src.file_description || src.form || '정기/수시 공시'}`,
            source: 'SEC EDGAR',
            date: src.file_date || '',
            badge: src.form || 'SEC',
            url: `https://www.sec.gov/edgar/browse/?CIK=${encodeURIComponent(code)}`
          };
        });
        if (list.length) return list;
      }
    } catch {
      // fallback below
    }
    return [];
  }

  // 한국 주식: 1) 네이버 금융 DART/KRX 공시 API (무키 실시간!)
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
          `https://dart.fss.or.kr/dsab007/main.do?option=corp&textCrpNm=${encodeURIComponent(name)}`;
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
    // fallback to HTML notice parser
  }

  // 2) 만약 모바일 JSON 구조가 다르면 네이버 금융 공시 HTML에서 보조 파싱
  if (disclosures.length === 0) {
    try {
      const html = await fetchText(
        `https://finance.naver.com/item/news_notice.naver?code=${code}&page=1`,
        4000
      );
      const rowRegex = /<td class="title">[\s\S]*?<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<td class="info">([\s\S]*?)<\/td>[\s\S]*?<td class="date">([\s\S]*?)<\/td>/g;
      let m;
      while ((m = rowRegex.exec(html)) !== null && disclosures.length < 8) {
        const title = decodeHtml(m[2]);
        const source = decodeHtml(m[3]) || 'DART/KRX';
        const date = decodeHtml(m[4]).replace(/\./g, '-');
        const href = m[1].startsWith('http')
          ? m[1]
          : `https://finance.naver.com${m[1]}`;
        const badge = title.includes('배당')
          ? '배당공시'
          : title.includes('보고서')
            ? '정기보고서'
            : title.includes('자기주식')
              ? '자사주'
              : '공시';
        disclosures.push({ title, source, date, badge, url: href });
      }
    } catch {
      // ignore
    }
  }

  return disclosures;
}

// === 통합 인텔리전스 (뉴스 + 유튜브 + DART/SEC 공시) ===
async function getStockIntel(symbol, name, market) {
  const key = `${symbol}:${name}`;
  const cached = intelCache.get(key);
  if (cached && Date.now() - cached.ts < INTEL_TTL_MS) {
    return cached.data;
  }

  const code = symbol.replace(/\.(KS|KQ)$/i, '');
  const isKorean = market === 'KOSPI' || market === 'KOSDAQ';

  const [naverNewsRes, googleNewsRes, yahooNewsRes, youtubeRes, dartRes] =
    await Promise.allSettled([
      isKorean
        ? fetchJson(`https://m.stock.naver.com/api/news/stock/${code}?pageSize=6`)
        : Promise.resolve([]),
      fetchGoogleNewsRss(name),
      !isKorean ? fetchYahooNews(symbol) : Promise.resolve([]),
      fetchYouTubeVideos(name, code, market),
      fetchDartDisclosures(code, name, market)
    ]);

  // 뉴스 합치기 + 중복 제거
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
  if (yahooNewsRes.status === 'fulfilled') {
    for (const n of yahooNewsRes.value) pushNews(n);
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
      : `https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}`,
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
    disclosures: disclosures.slice(0, 8),
    links,
    liveFetched: newsList.length > 0 || youtube.length > 0 || disclosures.length > 0,
    fetchedAt: new Date().toISOString()
  };

  intelCache.set(key, { ts: Date.now(), data: payload });
  return payload;
}

async function getStockData(rawSymbol) {
  const symbol = normalizeSymbol(rawSymbol);
  const cached = stockCache.get(symbol);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.data;
  }

  const catalogItem = findCatalogStock(symbol);
  const isKorean = /\.(KS|KQ)$/i.test(symbol);
  const code = symbol.replace(/\.(KS|KQ)$/i, '');

  let naver = null;
  let yahoo = null;
  let yahooNews = [];

  if (isKorean) {
    const [nRes, yRes] = await Promise.allSettled([
      fetchNaverStock(code),
      fetchYahooChart(symbol)
    ]);
    naver = nRes.status === 'fulfilled' ? nRes.value : null;
    yahoo = yRes.status === 'fulfilled' ? yRes.value : null;
  } else {
    const [yRes, ynRes] = await Promise.allSettled([
      fetchYahooChart(symbol),
      fetchYahooNews(symbol)
    ]);
    yahoo = yRes.status === 'fulfilled' ? yRes.value : null;
    yahooNews = ynRes.status === 'fulfilled' ? ynRes.value : [];
  }

  const hasLive = Boolean(naver?.price || yahoo?.price);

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
    naver?.market ||
    (symbol.endsWith('.KQ') ? 'KOSDAQ' : symbol.endsWith('.KS') ? 'KOSPI' : 'US');
  const currency = catalogItem?.currency || yahoo?.currency || (isKorean ? 'KRW' : 'USD');

  const price = naver?.price ?? yahoo?.price ?? fb.price ?? 0;
  const prevClose = naver?.prevClose ?? yahoo?.prevClose ?? fb.prevClose ?? price;
  const change =
    naver?.change ??
    yahoo?.change ??
    (price && prevClose ? Number((price - prevClose).toFixed(2)) : 0);
  const changePercent =
    naver?.changePercent ??
    yahoo?.changePercent ??
    (prevClose ? Number(((change / prevClose) * 100).toFixed(2)) : 0);

  const history =
    yahoo?.history?.length > 10
      ? yahoo.history
      : catalogItem
        ? generateFallbackHistory(catalogItem, 240)
        : [];

  const news =
    (naver?.news?.length
      ? naver.news
      : yahooNews.length
        ? yahooNews
        : catalogItem?.fallbackNews) || [
      {
        title: `${catalogItem?.name || naver?.name || yahoo?.name || symbol} 시세 및 공시 상세 보기`,
        source: isKorean ? '네이버 금융' : 'Yahoo Finance',
        date: '바로가기',
        url: isKorean
          ? `https://finance.naver.com/item/main.naver?code=${code}`
          : `https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}`
      }
    ];

  const merged = {
    symbol,
    code,
    name: catalogItem?.name || naver?.name || yahoo?.name || symbol,
    enName: catalogItem?.enName || yahoo?.name || symbol,
    market,
    sector: catalogItem?.sector || (isKorean ? '국내 상장종목' : '미국 상장종목'),
    currency,
    dividendFrequency: catalogItem?.dividendFrequency || '공시 확인 필요',
    summary:
      catalogItem?.summary ||
      `${market} 상장 종목 (${symbol}). 실시간 시세, 유튜브·뉴스·DART 공시와 핵심 시그널을 자동으로 분석합니다.`,
    relations: catalogItem?.relations || [],
    checkpoints: catalogItem?.checkpoints || [
      {
        category: '밸류에이션',
        title: '52주 고점·저점 대비 현재 위치 점검',
        detail: '단기 급등 추격 매수보다 52주 레인지와 거래량 추세를 함께 확인하세요.'
      },
      {
        category: '실적/공시',
        title: 'DART/SEC 정기보고서 및 최근 수시공시 확인',
        detail: '아래 DART 공시·유튜브·뉴스 탭에서 최신 실적 발표와 주요 경영사항을 점검하세요.'
      }
    ],
    price,
    prevClose,
    change,
    changePercent,
    marketCap: naver?.marketCap ?? fb.marketCap ?? null,
    per: naver?.per ?? fb.per ?? null,
    pbr: naver?.pbr ?? fb.pbr ?? null,
    roe: fb.roe ?? null,
    eps: naver?.eps ?? fb.eps ?? null,
    dividendYield: naver?.dividendYield ?? fb.dividendYield ?? 0,
    dividendPerShare: naver?.dividendPerShare ?? fb.dividendPerShare ?? 0,
    high52w: naver?.high52w ?? yahoo?.high52w ?? fb.high52w ?? price * 1.15,
    low52w: naver?.low52w ?? yahoo?.low52w ?? fb.low52w ?? price * 0.85,
    volume: naver?.volume ?? yahoo?.volume ?? fb.volume ?? 0,
    avgVolume: yahoo?.avgVolume ?? fb.avgVolume ?? naver?.volume ?? 0,
    beta: fb.beta ?? (market === 'KOSDAQ' ? 1.45 : 1.0),
    foreignRatio: naver?.foreignRatio ?? fb.foreignRatio ?? null,
    targetPrice: naver?.targetPrice ?? fb.targetPrice ?? null,
    history,
    news,
    dataSource: 'live',
    updatedAt: new Date().toISOString()
  };

  stockCache.set(symbol, { ts: Date.now(), data: merged });
  return merged;
}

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

  const [naverAc, yahooAc] = await Promise.allSettled([
    fetchJson(
      `https://ac.stock.naver.com/ac?q=${encodeURIComponent(query.trim())}&target=stock`,
      3000
    ),
    fetchJson(
      `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
        query.trim()
      )}&quotesCount=8&newsCount=0`,
      3000
    )
  ]);

  if (naverAc.status === 'fulfilled' && Array.isArray(naverAc.value?.items)) {
    for (const item of naverAc.value.items) {
      if (!item?.code || !/^\d{6}$/.test(item.code)) continue;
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
    }
  }

  if (yahooAc.status === 'fulfilled' && Array.isArray(yahooAc.value?.quotes)) {
    for (const q of yahooAc.value.quotes) {
      if (!q?.symbol || !['EQUITY', 'ETF'].includes(q.quoteType)) continue;
      const sym = q.symbol.toUpperCase();
      if (seen.has(sym)) continue;
      const market = sym.endsWith('.KS')
        ? 'KOSPI'
        : sym.endsWith('.KQ')
          ? 'KOSDAQ'
          : 'US';
      if (market === 'US' && sym.includes('.')) continue;
      seen.add(sym);
      extra.push({
        symbol: sym,
        code: sym.replace(/\.(KS|KQ)$/, ''),
        name: q.shortname || q.longname || sym,
        enName: q.longname || q.shortname || sym,
        market,
        sector: q.sector || q.quoteType || '해외주식',
        inCatalog: false
      });
    }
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

    if (pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, mode: 'live-server', version: '1.1.0' });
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
      const data = await getStockData(symbol);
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
      const intel = await getStockIntel(symbol, name, market);
      return sendJson(res, 200, intel);
    }

    serveStatic(pathname, res);
  } catch (err) {
    console.error('[Server Error]', err);
    sendJson(res, 500, { error: '서버 처리 중 오류가 발생했습니다.' });
  }
});

server.listen(PORT, () => {
  console.log(`\n🐠 AquaStock 주식 생태계 수족관 서버 실행 중!`);
  console.log(`👉 브라우저에서 열기: http://localhost:${PORT}\n`);
});
