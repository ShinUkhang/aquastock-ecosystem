// AquaStock 메인 컨트롤러: 검색 · 쿠키 영구저장 · 수족관 동기화 · 정밀분석 · 유튜브/뉴스/DART 연동
(function () {
  const DEFAULT_TANK = [
    '017670.KS', // SK텔레콤 (기본 포커스!)
    '030200.KS', // KT (SKT 경쟁사 생태계)
    '005930.KS', // 삼성전자
    '000660.KS', // SK하이닉스
    '196170.KQ', // 알테오젠 (코스닥)
    '247540.KQ', // 에코프로비엠 (코스닥 경고복어)
    'NVDA',      // 엔비디아 (미국)
    'TSLA',      // 테슬라 (미국)
    'SCHD'       // SCHD (미국 배당)
  ];

  const PRESETS = {
    telecom: {
      label: 'SKT 통신 3사 + AI 생태계',
      symbols: ['017670.KS', '030200.KS', '032640.KS', '000660.KS', 'NVDA'],
      focus: '017670.KS'
    },
    ai: {
      label: '한·미 AI 반도체 생태계',
      symbols: ['NVDA', '000660.KS', '005930.KS', '058470.KQ', 'MSFT', 'PLTR'],
      focus: 'NVDA'
    },
    dividend: {
      label: '고배당 진주 포트폴리오',
      symbols: ['017670.KS', '030200.KS', '105560.KS', '033780.KS', 'SCHD', 'O'],
      focus: '017670.KS'
    },
    kosdaq: {
      label: '코스닥 핫종목 생태계',
      symbols: ['196170.KQ', '247540.KQ', '086520.KQ', '028300.KQ', '058470.KQ', '277810.KQ'],
      focus: '196170.KQ'
    }
  };

  const state = {
    liveServer: false,
    prefs: CookieStore.loadPrefs(),
    tankSymbols: [],
    stocksMap: new Map(), // symbol -> { stock, analysis }
    intelMap: new Map(),  // symbol -> { news, youtube, disclosures, links }
    selectedSymbol: null,
    activeDetailTab: 'overview',
    chartRangeDays: 66,
    searchResults: []
  };

  let aquarium = null;
  let searchTimer = null;
  let toastTimer = null;
  let autoRefreshTimer = null;

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function trendColor(val) {
    if (val > 0) return state.prefs.colorMode === 'us' ? '#34d399' : '#ff6b81';
    if (val < 0) return state.prefs.colorMode === 'us' ? '#f87171' : '#60a5fa';
    return '#94a3b8';
  }

  // 서버 연동 모드 확인 (로컬 서버가 없으면 GitHub Pages용 실시간 동기화 JSON 자동 로드!)
  async function loadSyncedSnapshot() {
    try {
      const res = await fetch(`data/live-snapshot.json?t=${Date.now()}`, {
        signal: AbortSignal.timeout(4000)
      });
      if (res.ok) {
        const snap = await res.json();
        if (snap && snap.stocks) {
          state.syncedSnapshot = snap;
          return snap;
        }
      }
    } catch {
      // ignore
    }
    return null;
  }

  async function detectServerMode() {
    const badge = $('serverModeBadge');
    try {
      const res = await fetch('/api/health', { signal: AbortSignal.timeout(1800) });
      if (res.ok) {
        const json = await res.json();
        if (json?.ok) {
          state.liveServer = true;
          badge.textContent = '🟢 네이버 금융 · 증권사 실시간 연동';
          badge.className = 'status-pill live';
          return true;
        }
      }
    } catch {
      // GitHub Pages or static file mode
    }
    state.liveServer = false;
    const snap = await loadSyncedSnapshot();
    if (snap) {
      badge.textContent = `🟢 네이버 실시간 동기화 (${snap.syncedAtKst || '최신'})`;
      badge.className = 'status-pill live';
    } else {
      badge.textContent = '🌐 스탠드얼론 모드 (GitHub Pages 호환)';
      badge.className = 'status-pill static';
    }
    return false;
  }

  function renderMarketSummaryItems(data, timeText) {
    const listEl = $('marketIndicesList');
    const syncEl = $('lastSyncTime');
    if (Array.isArray(data?.items) && data.items.length) {
      listEl.innerHTML = data.items
        .map((it) => {
          const pct = Number(it.changePercent) || 0;
          const sign = pct > 0 ? '+' : '';
          const col = trendColor(pct);
          return `
            <span class="idx-pill">
              <span class="idx-name">${escapeHtml(it.label)}</span>
              <span class="idx-val">${escapeHtml(it.price)}</span>
              <span style="color:${col};font-weight:700">${sign}${pct.toFixed(2)}%</span>
            </span>
          `;
        })
        .join('');
      syncEl.textContent = timeText;
    }
  }

  // 오늘의 실시간 시장 전광판 (코스피 · 코스닥 · 나스닥 · S&P500 · 원/달러)
  async function fetchMarketSummary(forceRefresh = false) {
    const listEl = $('marketIndicesList');
    const syncEl = $('lastSyncTime');
    if (!state.liveServer) {
      if (forceRefresh) await loadSyncedSnapshot();
      if (state.syncedSnapshot?.marketSummary) {
        renderMarketSummaryItems(
          state.syncedSnapshot.marketSummary,
          `네이버 동기화: ${state.syncedSnapshot.syncedAtKst || '오늘'}`
        );
        return;
      }
      listEl.innerHTML =
        '<span class="tiny-note">로컬 서버(npm start) 실행 시 코스피·코스닥·나스닥·환율이 실시간으로 표시됩니다</span>';
      syncEl.textContent = '스탠드얼론 모드';
      return;
    }
    try {
      const res = await fetch(`/api/market-summary${forceRefresh ? '?refresh=1' : ''}`);
      if (!res.ok) return;
      const data = await res.json();
      renderMarketSummaryItems(
        data,
        `네이버 실시간 갱신: ${new Date().toLocaleTimeString('ko-KR')}`
      );
    } catch {
      // ignore transient network error
    }
  }

  async function runLiveRefreshCycle(silent = true) {
    if (!state.liveServer) {
      await loadSyncedSnapshot();
      await fetchMarketSummary(false);
      await Promise.all(state.tankSymbols.map((s) => fetchStock(s, true)));
      syncAquariumAndTank();
      if (state.selectedSymbol) await renderDetailPanel(state.selectedSymbol, true);
      if (!silent) showToast('✅ 최신 네이버 동기화 데이터로 새로고침 완료!');
      return;
    }
    await Promise.all([
      fetchMarketSummary(true),
      ...state.tankSymbols.map((s) => fetchStock(s, true))
    ]);
    syncAquariumAndTank();
    if (state.selectedSymbol) {
      await renderDetailPanel(state.selectedSymbol, true);
    }
    if (!silent) showToast('✅ 오늘의 네이버 금융 · 증권사 실시간 데이터 갱신 완료!');
  }

  function startAutoRefresh() {
    stopAutoRefresh();
    if (!state.liveServer) return;
    autoRefreshTimer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        runLiveRefreshCycle(true);
      }
    }, 30 * 1000);
  }

  function stopAutoRefresh() {
    if (autoRefreshTimer) {
      clearInterval(autoRefreshTimer);
      autoRefreshTimer = null;
    }
  }

  // 종목 데이터 가져오기 (실시간 네이버 서버 -> GitHub 동기화 스냅샷 -> 카탈로그 폴백)
  async function fetchStock(symbol, forceRefresh = false) {
    const sym = symbol.trim().toUpperCase();
    if (!forceRefresh && state.stocksMap.has(sym)) {
      return state.stocksMap.get(sym);
    }

    let stock = null;
    if (state.liveServer) {
      try {
        const res = await fetch(
          `/api/stock?symbol=${encodeURIComponent(sym)}${forceRefresh ? '&refresh=1' : ''}`
        );
        if (res.ok) {
          stock = await res.json();
        }
      } catch {
        // fallback below
      }
    }

    // GitHub Pages 환경: 최신 네이버 금융 실시간 동기화 JSON 우선 사용!
    if (!stock && state.syncedSnapshot?.stocks) {
      const cat = StockCatalog.findCatalogStock(sym);
      const lookupSym = cat ? cat.symbol : sym;
      if (state.syncedSnapshot.stocks[lookupSym]) {
        stock = state.syncedSnapshot.stocks[lookupSym];
      }
    }

    if (!stock) {
      const cat = StockCatalog.findCatalogStock(sym);
      if (cat) {
        stock = StockCatalog.buildOfflineSnapshot(cat);
      } else if (!state.liveServer) {
        // 스탠드얼론 모드에서 사용자가 직접 입력한 커스텀 티커도 수족관에 추가 가능!
        const isKr = /^\d{6}(\.(KS|KQ))?$/.test(sym);
        const cleanCode = sym.replace(/\.(KS|KQ)$/, '');
        const normSym = isKr && !sym.includes('.') ? `${cleanCode}.KS` : sym;
        const market = normSym.endsWith('.KQ') ? 'KOSDAQ' : normSym.endsWith('.KS') ? 'KOSPI' : 'US';
        stock = {
          symbol: normSym,
          code: cleanCode,
          name: cleanCode,
          enName: cleanCode,
          market,
          sector: market === 'US' ? '미국 상장종목' : '국내 상장종목',
          currency: isKr ? 'KRW' : 'USD',
          dividendFrequency: 'DART/공시 확인',
          summary: `${market} 종목 (${normSym}). 로컬 실시간 서버(npm start) 실행 시 실시간 시세·유튜브·뉴스·DART 공시가 자동 수집됩니다.`,
          relations: [],
          checkpoints: [
            { category: '공시', title: 'DART / SEC 최근 정기보고서 확인', detail: '아래 DART/SEC 바로가기에서 최근 분기 실적을 확인하세요.' },
            { category: '리서치', title: '유튜브·뉴스 최근 이슈 점검', detail: '유튜브/뉴스 탭의 바로가기로 최신 분석을 확인하세요.' }
          ],
          price: isKr ? 50000 : 100,
          prevClose: isKr ? 50000 : 100,
          change: 0,
          changePercent: 0,
          marketCap: null,
          per: null,
          pbr: null,
          roe: null,
          eps: null,
          dividendYield: 0,
          dividendPerShare: 0,
          high52w: null,
          low52w: null,
          volume: 0,
          avgVolume: 0,
          beta: 1.0,
          foreignRatio: null,
          targetPrice: null,
          history: [],
          news: [],
          dataSource: 'custom-static'
        };
      }
    }

    if (!stock) return null;

    const analysis = EcosystemEngine.analyzeStock(stock, state.prefs.colorMode);
    const entry = { stock, analysis };
    state.stocksMap.set(stock.symbol, entry);
    return entry;
  }

  // 유튜브 + 뉴스 + DART 공시 인텔리전스 로드
  async function fetchIntel(stock, forceRefresh = false) {
    if (!forceRefresh && state.intelMap.has(stock.symbol)) {
      return state.intelMap.get(stock.symbol);
    }

    const isKorean = stock.market === 'KOSPI' || stock.market === 'KOSDAQ';
    const fallbackLinks = {
      dart: isKorean
        ? `https://dart.fss.or.kr/dsab007/main.do?option=corp&textCrpNm=${encodeURIComponent(stock.name)}`
        : `https://www.sec.gov/edgar/browse/?CIK=${encodeURIComponent(stock.code)}`,
      naverFinance: isKorean
        ? `https://finance.naver.com/item/main.naver?code=${stock.code}`
        : `https://finance.yahoo.com/quote/${encodeURIComponent(stock.symbol)}`,
      youtubeSearch: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${stock.name} 주식 분석 전망`)}`,
      youtubeEarnings: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${stock.name} 실적 배당 분석`)}`,
      googleNews: `https://news.google.com/search?q=${encodeURIComponent(`${stock.name} 주가`)}&hl=ko&gl=KR&ceid=KR:ko`
    };

    if (state.liveServer) {
      try {
        const url = `/api/intel?symbol=${encodeURIComponent(stock.symbol)}&name=${encodeURIComponent(
          stock.name
        )}&market=${encodeURIComponent(stock.market)}${forceRefresh ? '&refresh=1' : ''}`;
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          state.intelMap.set(stock.symbol, data);
          return data;
        }
      } catch {
        // fallback below
      }
    }

    if (state.syncedSnapshot?.intel?.[stock.symbol]) {
      const synced = state.syncedSnapshot.intel[stock.symbol];
      state.intelMap.set(stock.symbol, synced);
      return synced;
    }

    // 스탠드얼론 / 오프라인 폴백 인텔리전스
    const staticIntel = {
      symbol: stock.symbol,
      name: stock.name,
      market: stock.market,
      news: stock.news || [],
      youtube: [],
      disclosures: isKorean
        ? [
            {
              title: `[DART 바로가기] ${stock.name} 정기보고서 · 분기/반기보고서 · 배당결정 공시 조회`,
              source: '금융감독원 DART',
              date: '공식 조회',
              badge: 'DART',
              url: fallbackLinks.dart
            },
            {
              title: `[네이버 금융] ${stock.name}(${stock.code}) 실시간 전자공시 · KRX 공시 목록`,
              source: '네이버 금융 공시',
              date: '공식 조회',
              badge: 'KRX',
              url: `https://finance.naver.com/item/news_notice.naver?code=${stock.code}`
            }
          ]
        : [
            {
              title: `[SEC EDGAR] ${stock.name} (${stock.code}) 10-K · 10-Q · 8-K 공식 공시 조회`,
              source: 'SEC EDGAR',
              date: '공식 조회',
              badge: 'SEC',
              url: fallbackLinks.dart
            }
          ],
      links: fallbackLinks,
      liveFetched: false
    };

    state.intelMap.set(stock.symbol, staticIntel);
    return staticIntel;
  }

  // 수족관 & UI 전체 동기화
  function syncAquariumAndTank(newlyAddedSymbol = null) {
    const entries = state.tankSymbols
      .map((sym) => state.stocksMap.get(sym))
      .filter(Boolean);

    // 색상 모드 변경 시 분석 재계산
    entries.forEach((e) => {
      e.analysis = EcosystemEngine.analyzeStock(e.stock, state.prefs.colorMode);
    });

    aquarium.setOptions({
      showRelations: state.prefs.showRelations,
      marketFilter: state.prefs.marketFilter
    });
    aquarium.syncStocks(entries, newlyAddedSymbol);
    aquarium.setSelected(state.selectedSymbol);

    renderTankChips(entries);
    renderHistoryChips();
    updateCookieBadge();
  }

  function updateCookieBadge() {
    $('cookieCountBadge').textContent = state.tankSymbols.length;
    $('tankCount').textContent = state.tankSymbols.length;
  }

  function renderTankChips(entries) {
    const container = $('tankChips');
    if (!entries.length) {
      container.innerHTML = '<span class="tiny-note">아직 물고기가 없습니다. 위에서 종목을 검색해 입수시켜보세요!</span>';
      return;
    }
    container.innerHTML = entries
      .map(({ stock, analysis }) => {
        const active = stock.symbol === state.selectedSymbol ? 'active' : '';
        const chg = stock.changePercent || 0;
        const sign = chg > 0 ? '+' : '';
        return `
          <div class="tank-chip ${active}" data-sym="${escapeHtml(stock.symbol)}">
            <span>${analysis.species.emoji}</span>
            <span>${escapeHtml(stock.name)}</span>
            <span style="color:${analysis.palette.trendText};font-size:11px">${sign}${chg.toFixed(1)}%</span>
            <button class="chip-x" data-remove="${escapeHtml(stock.symbol)}" title="방생">✕</button>
          </div>
        `;
      })
      .join('');

    container.querySelectorAll('.tank-chip').forEach((chip) => {
      chip.addEventListener('click', (e) => {
        const removeBtn = e.target.closest('[data-remove]');
        if (removeBtn) {
          e.stopPropagation();
          removeStockFromTank(removeBtn.dataset.remove);
          return;
        }
        selectStock(chip.dataset.sym);
      });
    });
  }

  function renderHistoryChips() {
    const history = CookieStore.loadSearchHistory();
    const container = $('historyChips');
    if (!history.length) {
      container.innerHTML = '<span class="tiny-note">검색한 종목이 쿠키에 기록됩니다</span>';
      return;
    }
    container.innerHTML = history
      .slice(0, 8)
      .map(
        (h) => `
          <button class="history-chip" data-hsym="${escapeHtml(h.symbol)}">
            ${escapeHtml(h.name)}
          </button>
        `
      )
      .join('');

    container.querySelectorAll('[data-hsym]').forEach((btn) => {
      btn.addEventListener('click', () => addAndSelectStock(btn.dataset.hsym));
    });
  }

  // 종목 추가 (검색/프리셋/관계도 클릭 시) + 쿠키 저장
  async function addAndSelectStock(rawSymbol, metaName = null) {
    const entry = await fetchStock(rawSymbol);
    if (!entry) {
      showToast(`'${rawSymbol}' 종목을 찾지 못했습니다. 티커나 6자리 코드를 확인해주세요.`);
      return;
    }

    const sym = entry.stock.symbol;
    const isNew = !state.tankSymbols.includes(sym);
    if (isNew) {
      state.tankSymbols.push(sym);
      CookieStore.saveTankSymbols(state.tankSymbols);
    }

    CookieStore.pushSearchHistory({
      symbol: sym,
      name: metaName || entry.stock.name,
      market: entry.stock.market
    });

    // 시장 필터가 현재 종목을 숨기고 있다면 전체 바다로 전환
    if (state.prefs.marketFilter !== 'ALL' && state.prefs.marketFilter !== entry.stock.market) {
      state.prefs.marketFilter = 'ALL';
      CookieStore.savePrefs(state.prefs);
      updateMarketTabUI();
    }

    state.selectedSymbol = sym;
    syncAquariumAndTank(isNew ? sym : null);
    await renderDetailPanel(sym);

    showToast(
      isNew
        ? `🐠 '${entry.stock.name}' 수족관 입수 완료! (🍪 쿠키에 저장됨)`
        : `🔍 '${entry.stock.name}' 분석 화면으로 이동했습니다`
    );
  }

  function removeStockFromTank(symbol) {
    state.tankSymbols = state.tankSymbols.filter((s) => s !== symbol);
    CookieStore.saveTankSymbols(state.tankSymbols);
    if (state.selectedSymbol === symbol) {
      state.selectedSymbol = state.tankSymbols[0] || null;
    }
    syncAquariumAndTank();
    if (state.selectedSymbol) {
      renderDetailPanel(state.selectedSymbol);
    } else {
      $('analysisContent').classList.add('hidden');
      $('analysisEmpty').classList.remove('hidden');
    }
    showToast('🌊 물고기를 바다로 방생했습니다 (쿠키 업데이트 완료)');
  }

  async function selectStock(symbol) {
    state.selectedSymbol = symbol;
    aquarium.setSelected(symbol);
    renderTankChips(
      state.tankSymbols.map((s) => state.stocksMap.get(s)).filter(Boolean)
    );
    await renderDetailPanel(symbol);
  }

  // === 우측 정밀 분석 패널 렌더링 ===
  async function renderDetailPanel(symbol, skipIntel = false) {
    const entry = state.stocksMap.get(symbol);
    if (!entry) return;

    $('analysisEmpty').classList.add('hidden');
    $('analysisContent').classList.remove('hidden');

    const { stock, analysis } = entry;
    const { formatPrice, formatMarketCap } = EcosystemEngine;

    // 1. Hero
    $('detailEmoji').textContent = analysis.species.emoji;
    $('detailName').textContent = stock.name;
    const mBadge = $('detailMarketBadge');
    mBadge.textContent = stock.market;
    mBadge.className = `market-badge ${stock.market}`;
    $('detailCode').textContent = stock.code;
    $('detailSector').textContent = `${stock.sector} · ${analysis.species.label} · ${analysis.depth.shortLabel}`;

    $('detailPrice').textContent = formatPrice(stock.price, stock.currency);
    const chg = stock.change || 0;
    const chgPct = stock.changePercent || 0;
    const sign = chg > 0 ? '+' : '';
    const chgEl = $('detailChange');
    const tradedStamp = stock.todayStats?.tradedAt
      ? stock.todayStats.tradedAt.replace('T', ' ').slice(5, 16)
      : '';
    const statusLabel =
      stock.dataSource === 'live'
        ? `네이버 실시간${tradedStamp ? ` (${tradedStamp})` : ''}`
        : '스냅샷';
    chgEl.textContent = `${sign}${formatPrice(chg, stock.currency)} (${sign}${chgPct.toFixed(2)}%) · ${statusLabel}`;
    chgEl.style.color = analysis.palette.trendText;

    // 프리마켓 / 애프터마켓 실시간 배지
    const overEl = $('overMarketBadge');
    if (stock.overMarket && stock.overMarket.price) {
      const om = stock.overMarket;
      const omSign = (om.changePercent || 0) > 0 ? '+' : '';
      const omLabel =
        om.session === 'PRE_MARKET' ? '🌅 프리마켓' : '🌙 애프터마켓';
      overEl.innerHTML = `${omLabel} <b>${formatPrice(
        om.price,
        stock.currency
      )}</b> <span style="color:${trendColor(om.changePercent || 0)}">${omSign}${(
        om.changePercent || 0
      ).toFixed(2)}%</span>`;
      overEl.classList.remove('hidden');
    } else {
      overEl.classList.add('hidden');
    }

    // 오늘 장중 시가·고가·저가·거래량·배당락일 바
    const statsEl = $('todayStatsBar');
    const ts = stock.todayStats;
    if (ts && (ts.open || ts.high || ts.low || stock.volume)) {
      const parts = [];
      if (ts.open) parts.push(`시가 <b>${formatPrice(ts.open, stock.currency)}</b>`);
      if (ts.high) parts.push(`고가 <b>${formatPrice(ts.high, stock.currency)}</b>`);
      if (ts.low) parts.push(`저가 <b>${formatPrice(ts.low, stock.currency)}</b>`);
      if (stock.volume) parts.push(`거래량 <b>${Number(stock.volume).toLocaleString()}</b>`);
      if (stock.exDividendAt) parts.push(`배당락일 <b>${escapeHtml(stock.exDividendAt)}</b>`);
      statsEl.innerHTML = parts.join(' · ');
      statsEl.classList.remove('hidden');
    } else {
      statsEl.classList.add('hidden');
    }

    $('detailOverallScore').textContent = analysis.scores.overall;
    $('detailSummary').textContent = stock.summary || '';

    // 외부 퀵 링크
    const isKorean = stock.market === 'KOSPI' || stock.market === 'KOSDAQ';
    const dartUrl = isKorean
      ? `https://dart.fss.or.kr/dsab007/main.do?option=corp&textCrpNm=${encodeURIComponent(stock.name)}`
      : `https://www.sec.gov/edgar/browse/?CIK=${encodeURIComponent(stock.code)}`;
    const financeUrl = isKorean
      ? `https://finance.naver.com/item/main.naver?code=${stock.code}`
      : `https://m.stock.naver.com/worldstock/stock/${encodeURIComponent(
          stock.reutersCode || `${stock.code}.O`
        )}/total`;
    const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${stock.name} 주식 분석`)}`;

    $('quickExtLinks').innerHTML = `
      <a class="ext-link-btn" href="${dartUrl}" target="_blank" rel="noopener">📑 ${isKorean ? 'DART 전자공시' : 'SEC 공시'} ↗</a>
      <a class="ext-link-btn" href="${ytUrl}" target="_blank" rel="noopener">▶️ 유튜브 분석 ↗</a>
      <a class="ext-link-btn" href="${financeUrl}" target="_blank" rel="noopener">📊 네이버 금융 ↗</a>
    `;

    // 2. 물고기 생태 프로필
    $('ecoProfileBox').innerHTML = `
      <div class="eco-profile-head">
        <span>${analysis.species.emoji} ${analysis.species.label} — ${analysis.species.tagline}</span>
        <span style="font-size:11px;color:#fde047">${analysis.depth.shortLabel}</span>
      </div>
      <div style="color:#cbd5e1">${escapeHtml(analysis.species.reason)}</div>
    `;

    // 3. 핵심 시그널
    $('signalsList').innerHTML = analysis.signals
      .map(
        (sig) => `
        <div class="signal-card ${sig.type}">
          <div class="signal-icon">${sig.icon}</div>
          <div>
            <div class="signal-title">${escapeHtml(sig.title)}</div>
            <div class="signal-desc">${escapeHtml(sig.detail)}</div>
          </div>
        </div>
      `
      )
      .join('');

    // 3.5 증권사 컨센서스 · 최근 5일 외국인/기관 수급 · 국내 증권사 리포트
    renderBrokerageAndFlow(stock);

    // 4. 4축 점수 바
    const axes = [
      { label: '💎 가치(저평가)', val: analysis.scores.value, color: '#38bdf8' },
      { label: '🦪 배당 매력', val: analysis.scores.dividend, color: '#facc15' },
      { label: '🛡️ 방어/안정성', val: analysis.scores.stability, color: '#34d399' },
      { label: '⚡ 추세/모멘텀', val: analysis.scores.momentum, color: '#fb7185' }
    ];
    $('scoreBars').innerHTML = axes
      .map(
        (a) => `
        <div class="sbar-row">
          <div class="sbar-top"><span>${a.label}</span><span style="color:${a.color}">${a.val}점</span></div>
          <div class="sbar-track"><div class="sbar-fill" style="width:${a.val}%;background:${a.color}"></div></div>
        </div>
      `
      )
      .join('');

    // 5. 차트
    StockChart.drawStockChart($('stockChartCanvas'), stock.history, {
      currency: stock.currency,
      color: analysis.palette.trendText,
      rangeDays: state.chartRangeDays
    });

    // 6. 52주 레인지
    $('range52Box').innerHTML = `
      <div class="range52-labels">
        <span>52주 최저: <b>${formatPrice(stock.low52w, stock.currency)}</b></span>
        <span>현재 위치: <b style="color:#fde047">${analysis.pos52}%</b></span>
        <span>52주 최고: <b>${formatPrice(stock.high52w, stock.currency)}</b></span>
      </div>
      <div class="range52-track">
        <div class="range52-pin" style="left:${analysis.pos52}%"></div>
      </div>
    `;

    // 7. 핵심 재무 지표 그리드
    const metrics = [
      ['시가총액', formatMarketCap(stock.marketCap, stock.currency)],
      ['PER', stock.per !== null && stock.per !== undefined ? `${stock.per.toFixed(1)}배` : '-'],
      ['PBR', stock.pbr !== null && stock.pbr !== undefined ? `${stock.pbr.toFixed(2)}배` : '-'],
      ['ROE', stock.roe !== null && stock.roe !== undefined ? `${stock.roe.toFixed(1)}%` : '-'],
      ['배당수익률', stock.dividendYield ? `${stock.dividendYield.toFixed(2)}%` : '무배당'],
      ['배당주기', stock.dividendFrequency || '-'],
      ['목표주가', stock.targetPrice ? formatPrice(stock.targetPrice, stock.currency) : '-'],
      [
        isKorean ? '외국인 비중' : '변동성(Beta)',
        isKorean
          ? stock.foreignRatio !== null && stock.foreignRatio !== undefined
            ? `${stock.foreignRatio.toFixed(1)}%`
            : '-'
          : stock.beta
            ? `${stock.beta.toFixed(2)}`
            : '-'
      ]
    ];
    $('metricsGrid').innerHTML = metrics
      .map(([k, v]) => `<div class="metric-cell"><span>${k}</span><b>${escapeHtml(v)}</b></div>`)
      .join('');

    // 8. 배당 시뮬레이터
    renderDividendCalc(stock);

    // 9. 생태계 관계망
    const rels = stock.relations || [];
    if (rels.length) {
      $('relationsList').innerHTML = rels
        .map((r) => {
          const inTank = state.tankSymbols.includes(r.symbol);
          const typeKo =
            r.type === 'competitor' ? '경쟁사' : r.type === 'partner' ? '협력사' : '생태계';
          return `
            <div class="rel-card">
              <div>
                <span class="rel-badge ${r.type}">${typeKo}</span>
                <b>${escapeHtml(r.name)}</b>
                <span style="color:var(--text-sub);margin-left:5px">${escapeHtml(r.label)}</span>
              </div>
              <button class="btn-ghost-sm" data-rel-sym="${escapeHtml(r.symbol)}">
                ${inTank ? '보기 →' : '+ 입수'}
              </button>
            </div>
          `;
        })
        .join('');
      $('relationsList').querySelectorAll('[data-rel-sym]').forEach((btn) => {
        btn.addEventListener('click', () => addAndSelectStock(btn.dataset.relSym));
      });
    } else {
      $('relationsList').innerHTML =
        '<div class="tiny-note">다른 경쟁사·관련주를 검색해서 수족관에 추가해 비교해보세요.</div>';
    }

    // 10. 체크포인트 & 내 메모 (쿠키 저장 연동)
    if (!skipIntel) renderCheckpointsAndMemo(stock);

    // 11. 유튜브 · 뉴스 · DART 인텔리전스 비동기 로드
    if (!skipIntel) loadAndRenderIntel(stock, false);
  }

  function renderBrokerageAndFlow(stock) {
    const sec = $('brokerageSection');
    const cBox = $('consensusBox');
    const dBox = $('dealTrendsBox');
    const rBox = $('brokerReportsList');
    const { formatPrice } = EcosystemEngine;

    const hasConsensus = Boolean(stock.consensus && (stock.consensus.targetMean || stock.consensus.rating));
    const hasDeals = Array.isArray(stock.dealTrends) && stock.dealTrends.length > 0;
    const hasReports = Array.isArray(stock.brokerageReports) && stock.brokerageReports.length > 0;

    if (!hasConsensus && !hasDeals && !hasReports) {
      sec.classList.add('hidden');
      return;
    }
    sec.classList.remove('hidden');

    // 1) 증권사 컨센서스
    if (hasConsensus) {
      const c = stock.consensus;
      const ratingText = c.rating
        ? c.rating >= 4.0
          ? `매수 (${c.rating.toFixed(2)}/5.0)`
          : c.rating >= 3.0
            ? `중립/매수 (${c.rating.toFixed(2)}/5.0)`
            : `보유/주의 (${c.rating.toFixed(2)}/5.0)`
        : '컨센서스';
      const upside =
        c.targetMean && stock.price
          ? (((c.targetMean - stock.price) / stock.price) * 100).toFixed(1)
          : null;
      const rangeStr =
        c.targetLow && c.targetHigh
          ? ` (최저 ${formatPrice(c.targetLow, stock.currency)} ~ 최고 ${formatPrice(
              c.targetHigh,
              stock.currency
            )})`
          : '';
      cBox.innerHTML = `
        <div>
          <div style="font-size:11px;color:var(--text-sub)">증권사 컨센서스 ${
            c.updatedAt ? `(${escapeHtml(c.updatedAt)})` : ''
          }</div>
          <div class="consensus-rating">투자의견: ${ratingText}</div>
        </div>
        <div style="text-align:right">
          <div style="font-size:11px;color:var(--text-sub)">평균 목표주가${rangeStr}</div>
          <div style="font-size:14px;font-weight:800">
            ${c.targetMean ? formatPrice(c.targetMean, stock.currency) : '-'}
            ${
              upside !== null
                ? `<span style="color:${Number(upside) >= 0 ? '#34d399' : '#fb7185'};font-size:12px"> (${
                    Number(upside) > 0 ? '+' : ''
                  }${upside}%)</span>`
                : ''
            }
          </div>
        </div>
      `;
      cBox.classList.remove('hidden');
    } else {
      cBox.classList.add('hidden');
    }

    // 2) 최근 5일 외국인/기관/개인 수급표
    if (hasDeals) {
      const fmtFlow = (n) => {
        const sign = n > 0 ? '+' : '';
        return `<span style="color:${trendColor(n)};font-weight:700">${sign}${Number(
          n
        ).toLocaleString()}</span>`;
      };
      dBox.innerHTML = `
        <div style="font-size:11px;color:var(--text-sub);margin-bottom:5px;font-weight:700">
          📊 최근 투자자별 순매매 수량 (주 · 네이버 금융 실시간)
        </div>
        <table class="deal-table">
          <thead>
            <tr>
              <th>날짜</th>
              <th>외국인</th>
              <th>기관</th>
              <th>개인</th>
            </tr>
          </thead>
          <tbody>
            ${stock.dealTrends
              .map(
                (row) => `
                <tr>
                  <td>${escapeHtml(row.date.slice(5))}</td>
                  <td>${fmtFlow(row.foreignNet)}</td>
                  <td>${fmtFlow(row.instNet)}</td>
                  <td>${fmtFlow(row.indivNet)}</td>
                </tr>
              `
              )
              .join('')}
          </tbody>
        </table>
      `;
      dBox.classList.remove('hidden');
    } else {
      dBox.classList.add('hidden');
    }

    // 3) 증권사 최신 애널리스트 리포트
    if (hasReports) {
      rBox.innerHTML = stock.brokerageReports
        .map(
          (rep) => `
          <a class="report-card" href="${escapeHtml(rep.url)}" target="_blank" rel="noopener">
            <div style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
              <span class="broker-tag">${escapeHtml(rep.broker)}</span>
              <span>${escapeHtml(rep.title)}</span>
            </div>
            <span style="font-size:10.5px;color:var(--text-sub);white-space:nowrap">${escapeHtml(
              rep.date
            )} ↗</span>
          </a>
        `
        )
        .join('');
      rBox.classList.remove('hidden');
    } else {
      rBox.classList.add('hidden');
    }
  }

  function renderDividendCalc(stock) {
    const sec = $('dividendCalcSection');
    const divYield = stock.dividendYield || 0;
    if (divYield <= 0) {
      sec.classList.add('hidden');
      return;
    }
    sec.classList.remove('hidden');

    const isKRW = stock.currency === 'KRW';
    $('divCurrencyLabel').textContent = isKRW ? '만원' : '달러($)';
    const input = $('divInvestInput');
    if (input.dataset.currency !== stock.currency) {
      input.value = isKRW ? 1000 : 10000;
      input.step = isKRW ? 100 : 1000;
      input.dataset.currency = stock.currency;
    }

    const updateCalc = () => {
      const raw = Number(input.value) || 0;
      const principal = isKRW ? raw * 10000 : raw;
      const annualPreTax = principal * (divYield / 100);
      const taxRate = 0.154; // 한국/미국 배당소득세 15~15.4% 기준
      const annualAfterTax = annualPreTax * (1 - taxRate);
      const monthly = annualAfterTax / 12;
      const shares = stock.price ? Math.floor(principal / stock.price) : 0;

      const fmt = (n) =>
        isKRW ? `${Math.round(n).toLocaleString('ko-KR')}원` : `$${n.toFixed(1)}`;

      $('divCalcResult').innerHTML = `
        약 <b>${shares.toLocaleString()}주</b> 매수 가능 · 세전 연 <b>${fmt(annualPreTax)}</b><br/>
        세후(15.4% 기준) 연 <b>${fmt(annualAfterTax)}</b> (월 환산 약 <b>${fmt(monthly)}</b>)
      `;
    };

    input.oninput = updateCalc;
    updateCalc();
  }

  function renderCheckpointsAndMemo(stock) {
    const note = CookieStore.getStockNote(stock.symbol);
    const cps = stock.checkpoints || [];
    const cpBox = $('checkpointsList');

    cpBox.innerHTML = cps
      .map((cp, idx) => {
        const isChecked = Boolean(note.checked?.[idx]);
        return `
          <label class="cp-item ${isChecked ? 'checked' : ''}">
            <input type="checkbox" data-cp-idx="${idx}" ${isChecked ? 'checked' : ''} />
            <div>
              <div><span class="cp-cat">[${escapeHtml(cp.category)}]</span><span class="cp-title">${escapeHtml(cp.title)}</span></div>
              <div class="cp-detail">${escapeHtml(cp.detail)}</div>
            </div>
          </label>
        `;
      })
      .join('');

    cpBox.querySelectorAll('[data-cp-idx]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const cur = CookieStore.getStockNote(stock.symbol);
        const checked = { ...(cur.checked || {}), [cb.dataset.cpIdx]: cb.checked };
        CookieStore.saveStockNote(stock.symbol, { checked });
        cb.closest('.cp-item').classList.toggle('checked', cb.checked);
      });
    });

    $('memoTargetInput').value = note.targetBuy || '';
    $('memoTextArea').value = note.memo || '';
    $('memoSavedStatus').textContent = note.updatedAt
      ? `🍪 마지막 쿠키 저장: ${new Date(note.updatedAt).toLocaleString('ko-KR')}`
      : '입력 후 저장하면 쿠키에 보관됩니다';
  }

  // === 유튜브 / 뉴스 / DART 탭 렌더링 ===
  async function loadAndRenderIntel(stock, forceRefresh = false) {
    const isKorean = stock.market === 'KOSPI' || stock.market === 'KOSDAQ';
    $('dartTabTitle').textContent = isKorean
      ? '📑 DART 전자공시 · KRX 공시'
      : '📑 SEC EDGAR 미국 공시 (10-K / 10-Q / 8-K)';
    $('dartTabSub').textContent = isKorean
      ? `${stock.name} 배당·실적·자사주·정기보고서 공시`
      : `${stock.name} 미국 증권거래위원회(SEC) 공식 공시`;

    // 로딩 상태 표시
    if (forceRefresh || !state.intelMap.has(stock.symbol)) {
      $('youtubeFeed').innerHTML = '<div class="loading-box">▶️ 유튜브 최신 분석 영상 수집 중...</div>';
      $('newsFeed').innerHTML = '<div class="loading-box">📰 최신 뉴스 수집 중...</div>';
      $('dartFeed').innerHTML = '<div class="loading-box">📑 DART / 공시 정보 불러오는 중...</div>';
    }

    const intel = await fetchIntel(stock, forceRefresh);
    // 사용자가 그새 다른 종목을 클릭했으면 무시
    if (state.selectedSymbol !== stock.symbol) return;

    // 1. 유튜브 숏컷 + 영상 리스트
    const ytQueries = [
      { label: `🔥 ${stock.name} 최신 분석`, q: `${stock.name} 주식 분석 전망` },
      { label: `📊 실적·재무`, q: `${stock.name} 실적 분석` },
      { label: `🦪 배당·주주환원`, q: `${stock.name} 배당` },
      { label: `⚠️ 리스크 점검`, q: `${stock.name} 주가 리스크` }
    ];
    $('youtubeShortcuts').innerHTML = ytQueries
      .map(
        (item) =>
          `<a class="shortcut-chip" href="https://www.youtube.com/results?search_query=${encodeURIComponent(
            item.q
          )}" target="_blank" rel="noopener">${escapeHtml(item.label)} ↗</a>`
      )
      .join('');

    if (intel.youtube && intel.youtube.length > 0) {
      $('youtubeFeed').innerHTML = intel.youtube
        .map(
          (v) => `
          <a class="yt-card" href="${escapeHtml(v.url)}" target="_blank" rel="noopener">
            <div class="yt-thumb-wrap">
              <img src="${escapeHtml(v.thumbnail)}" alt="" loading="lazy" />
              ${v.duration ? `<span class="yt-dur">${escapeHtml(v.duration)}</span>` : ''}
            </div>
            <div class="yt-info">
              <div class="yt-title">${escapeHtml(v.title)}</div>
              <div class="yt-meta">${escapeHtml(v.channel)} ${v.views ? `· ${escapeHtml(v.views)}` : ''} ${
            v.published ? `· ${escapeHtml(v.published)}` : ''
          }</div>
            </div>
          </a>
        `
        )
        .join('');
    } else {
      $('youtubeFeed').innerHTML = `
        <a class="feed-card" href="${escapeHtml(intel.links.youtubeSearch)}" target="_blank" rel="noopener">
          <div class="feed-title">▶️ 유튜브에서 "${escapeHtml(stock.name)} 주식 분석 전망" 영상 바로 보기 ↗</div>
          <div class="feed-meta">
            <span>${
              state.liveServer
                ? '네트워크 환경으로 인해 바로가기 링크를 제공합니다'
                : '로컬 서버(npm start)로 실행하면 유튜브 썸네일·영상 목록이 여기에 자동 수집됩니다!'
            }</span>
          </div>
        </a>
        <a class="feed-card" href="${escapeHtml(intel.links.youtubeEarnings)}" target="_blank" rel="noopener">
          <div class="feed-title">📊 유튜브에서 "${escapeHtml(stock.name)} 실적 · 배당 분석" 검색하기 ↗</div>
          <div class="feed-meta"><span>YouTube 바로가기</span></div>
        </a>
      `;
    }

    // 2. 뉴스 리스트
    const newsItems = intel.news?.length ? intel.news : stock.news || [];
    if (newsItems.length > 0) {
      $('newsFeed').innerHTML =
        newsItems
          .map(
            (n) => `
            <a class="feed-card" href="${escapeHtml(n.url)}" target="_blank" rel="noopener">
              <div class="feed-title">${escapeHtml(n.title)}</div>
              <div class="feed-meta">
                <span>${escapeHtml(n.source || '뉴스')}</span>
                <span>${escapeHtml(n.date || '')}</span>
                <span style="margin-left:auto;color:var(--accent)">원문 보기 ↗</span>
              </div>
            </a>
          `
          )
          .join('') +
        `<a class="feed-card" href="${escapeHtml(intel.links.googleNews)}" target="_blank" rel="noopener" style="text-align:center;color:#7dd3fc">
          🔍 구글 뉴스에서 "${escapeHtml(stock.name)}" 뉴스 더 보기 ↗
        </a>`;
    } else {
      $('newsFeed').innerHTML = `
        <a class="feed-card" href="${escapeHtml(intel.links.googleNews)}" target="_blank" rel="noopener">
          <div class="feed-title">📰 "${escapeHtml(stock.name)}" 최신 뉴스 검색 바로가기 ↗</div>
          <div class="feed-meta"><span>Google 뉴스</span></div>
        </a>
      `;
    }

    // 3. DART / SEC 공시 배너 + 리스트
    $('dartBanner').innerHTML = `
      <div>
        <b>${isKorean ? '🏛️ 금융감독원 DART 전자공시' : '🏛️ SEC EDGAR 공식 공시'}</b>
        <div class="tiny-note">${
          isKorean
            ? '사업보고서·배당결정·자사주 소각 원문 직접 확인'
            : '10-K(연간)·10-Q(분기)·8-K(수시공시) 원문 직접 확인'
        }</div>
      </div>
      <a class="btn-primary-sm" href="${escapeHtml(intel.links.dart)}" target="_blank" rel="noopener">
        ${isKorean ? 'DART 열기 ↗' : 'SEC 열기 ↗'}
      </a>
    `;

    const discList = intel.disclosures || [];
    if (discList.length > 0) {
      $('dartFeed').innerHTML = discList
        .map((d) => {
          const isGold = ['배당공시', '자사주', '실적공시'].includes(d.badge);
          return `
            <a class="feed-card" href="${escapeHtml(d.url)}" target="_blank" rel="noopener">
              <div class="feed-title">
                <span class="dart-badge ${isGold ? 'gold' : ''}">${escapeHtml(d.badge || '공시')}</span>
                ${escapeHtml(d.title)}
              </div>
              <div class="feed-meta">
                <span>${escapeHtml(d.source || 'DART')}</span>
                <span>${escapeHtml(d.date || '')}</span>
                <span style="margin-left:auto;color:var(--accent)">공시 확인 ↗</span>
              </div>
            </a>
          `;
        })
        .join('');
    } else {
      $('dartFeed').innerHTML = `
        <a class="feed-card" href="${escapeHtml(intel.links.dart)}" target="_blank" rel="noopener">
          <div class="feed-title">📑 ${escapeHtml(stock.name)} 최근 DART/공시 목록 열기 ↗</div>
          <div class="feed-meta"><span>공식 전자공시시스템 바로가기</span></div>
        </a>
      `;
    }
  }

  // === 검색 자동완성 ===
  async function handleSearchInput(val) {
    const q = val.trim();
    const dropdown = $('searchDropdown');

    let results = StockCatalog.searchCatalog(q).map((s) => ({
      symbol: s.symbol,
      code: s.code,
      name: s.name,
      enName: s.enName,
      market: s.market,
      sector: s.sector
    }));

    if (state.liveServer && q.length >= 1) {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.results) && data.results.length) {
            results = data.results;
          }
        }
      } catch {
        // use local catalog results
      }
    }

    state.searchResults = results;
    renderSearchDropdown(results, q);
    dropdown.classList.remove('hidden');
  }

  function renderSearchDropdown(results, q) {
    const dropdown = $('searchDropdown');
    let html = results
      .map((item) => {
        const inTank = state.tankSymbols.includes(item.symbol);
        return `
          <div class="search-item" data-sym="${escapeHtml(item.symbol)}" data-name="${escapeHtml(item.name)}">
            <div class="search-item-main">
              <div class="search-item-name">
                <span class="market-badge ${item.market}">${item.market}</span>
                <span>${escapeHtml(item.name)}</span>
                <span class="code-text">${escapeHtml(item.code)}</span>
              </div>
              <div class="search-item-meta">${escapeHtml(item.sector || '')} ${item.enName && item.enName !== item.name ? `· ${escapeHtml(item.enName)}` : ''}</div>
            </div>
            <span class="search-item-action">${inTank ? '분석 보기' : '+ 수족관 입수'}</span>
          </div>
        `;
      })
      .join('');

    if (q && !results.some((r) => r.code.toUpperCase() === q.toUpperCase() || r.symbol.toUpperCase() === q.toUpperCase())) {
      html += `
        <div class="search-item" data-sym="${escapeHtml(q.toUpperCase())}" data-name="${escapeHtml(q.toUpperCase())}">
          <div class="search-item-main">
            <div class="search-item-name">🔎 "${escapeHtml(q.toUpperCase())}" 직접 티커/종목코드로 조회</div>
            <div class="search-item-meta">코스피/코스닥 6자리 코드 또는 미국 티커 (예: 017670, AAPL, QQQ)</div>
          </div>
          <span class="search-item-action">직접 입수 +</span>
        </div>
      `;
    }

    dropdown.innerHTML = html || '<div class="loading-box">검색 결과가 없습니다.</div>';
    dropdown.querySelectorAll('.search-item').forEach((row) => {
      row.addEventListener('click', () => {
        const sym = row.dataset.sym;
        const name = row.dataset.name;
        dropdown.classList.add('hidden');
        $('stockSearchInput').value = '';
        addAndSelectStock(sym, name);
      });
    });
  }

  // === 쿠키 인스펙터 모달 ===
  function openCookieModal() {
    const info = CookieStore.getCookieInspectorData();
    const noteCount = Object.values(info.notes || {}).filter(
      (n) => (n.memo && n.memo.trim()) || (n.targetBuy && n.targetBuy.trim())
    ).length;

    $('cookieModalBody').innerHTML = `
      <div class="cookie-stat-grid">
        <div class="cookie-stat"><b>${info.tank.length}</b><span>저장된 물고기</span></div>
        <div class="cookie-stat"><b>${info.history.length}</b><span>검색 기록</span></div>
        <div class="cookie-stat"><b>${noteCount}</b><span>작성된 메모</span></div>
      </div>
      <p style="margin-bottom:8px;color:#cbd5e1">
        브라우저 실제 쿠키(<code>document.cookie</code>) 상태:
        <b style="color:${info.hasRealCookie ? '#34d399' : '#fde047'}">
          ${info.hasRealCookie ? '✅ 쿠키 정상 기록됨' : 'ℹ️ 로컬 스토리지 동기화 활성'}
        </b> (${info.rawCookieSize} bytes · 유효기간 365일)
      </p>
      <div class="cookie-pre">${escapeHtml(JSON.stringify({ tank: info.tank, recentHistory: info.history.slice(0, 6), prefs: info.prefs }, null, 2))}</div>
    `;
    $('cookieModal').classList.remove('hidden');
  }

  function updateMarketTabUI() {
    $('marketTabs').querySelectorAll('.tab-pill').forEach((b) => {
      b.classList.toggle('active', b.dataset.market === state.prefs.marketFilter);
    });
  }

  function updateColorModeUI() {
    $('colorModeBtn').textContent =
      state.prefs.colorMode === 'kr' ? '🇰🇷 빨강상승' : '🇺🇸 초록상승';
  }

  // === 이벤트 바인딩 ===
  function bindUIEvents() {
    const input = $('stockSearchInput');
    const dropdown = $('searchDropdown');

    input.addEventListener('focus', () => handleSearchInput(input.value));
    input.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => handleSearchInput(input.value), 180);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const first = state.searchResults[0];
        const target = first ? first.symbol : input.value.trim();
        if (target) {
          dropdown.classList.add('hidden');
          input.value = '';
          addAndSelectStock(target, first?.name);
        }
      } else if (e.key === 'Escape') {
        dropdown.classList.add('hidden');
      }
    });

    $('searchAddBtn').addEventListener('click', () => {
      const val = input.value.trim();
      const first = state.searchResults[0];
      const target = val ? (first ? first.symbol : val) : '017670.KS';
      dropdown.classList.add('hidden');
      input.value = '';
      addAndSelectStock(target, first?.name);
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.search-wrap')) {
        dropdown.classList.add('hidden');
      }
    });

    // 시장 필터 탭
    $('marketTabs').querySelectorAll('.tab-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.prefs.marketFilter = btn.dataset.market;
        CookieStore.savePrefs(state.prefs);
        updateMarketTabUI();
        aquarium.setOptions({ marketFilter: state.prefs.marketFilter });
      });
    });

    // 관계선 토글
    $('relationToggle').checked = state.prefs.showRelations;
    $('relationToggle').addEventListener('change', (e) => {
      state.prefs.showRelations = e.target.checked;
      CookieStore.savePrefs(state.prefs);
      aquarium.setOptions({ showRelations: state.prefs.showRelations });
    });

    // 색상 모드 토글
    updateColorModeUI();
    $('colorModeBtn').addEventListener('click', () => {
      state.prefs.colorMode = state.prefs.colorMode === 'kr' ? 'us' : 'kr';
      CookieStore.savePrefs(state.prefs);
      updateColorModeUI();
      syncAquariumAndTank();
      fetchMarketSummary(false);
      if (state.selectedSymbol) renderDetailPanel(state.selectedSymbol, true);
      showToast(
        state.prefs.colorMode === 'kr'
          ? '🇰🇷 한국식 색상 (상승 빨강 / 하락 파랑)'
          : '🇺🇸 미국식 색상 (상승 초록 / 하락 빨강)'
      );
    });

    // 30초 실시간 자동갱신 토글
    const autoToggle = $('autoRefreshToggle');
    if (autoToggle) {
      autoToggle.addEventListener('change', (e) => {
        if (e.target.checked) {
          startAutoRefresh();
          showToast('🟢 30초 네이버 금융 실시간 자동갱신이 켜졌습니다');
        } else {
          stopAutoRefresh();
          showToast('⏸️ 실시간 자동갱신이 일시정지되었습니다');
        }
      });
    }

    // 전체 새로고침 (시장지수 + 전체 종목 즉시 네이버 실시간 갱신)
    $('refreshAllBtn').addEventListener('click', async () => {
      showToast('↻ 오늘의 네이버 금융 · 증권사 실시간 데이터를 불러오는 중...');
      await runLiveRefreshCycle(false);
    });

    // 프리셋 버튼
    document.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const preset = PRESETS[btn.dataset.preset];
        if (!preset) return;
        state.tankSymbols = [...preset.symbols];
        CookieStore.saveTankSymbols(state.tankSymbols);
        state.prefs.marketFilter = 'ALL';
        CookieStore.savePrefs(state.prefs);
        updateMarketTabUI();

        await Promise.all(state.tankSymbols.map((s) => fetchStock(s)));
        state.selectedSymbol = preset.focus;
        syncAquariumAndTank(preset.focus);
        await renderDetailPanel(preset.focus);
        showToast(`🌊 '${preset.label}' 생태계로 전환 (🍪 쿠키 저장됨)`);
      });
    });

    // 상세 탭 전환
    $('detailTabs').querySelectorAll('.dtab').forEach((tab) => {
      tab.addEventListener('click', () => {
        state.activeDetailTab = tab.dataset.tab;
        $('detailTabs').querySelectorAll('.dtab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        document.querySelectorAll('.tab-pane').forEach((p) => {
          p.classList.toggle('active', p.dataset.pane === state.activeDetailTab);
        });
        if (state.activeDetailTab === 'overview' && state.selectedSymbol) {
          const e = state.stocksMap.get(state.selectedSymbol);
          if (e) {
            StockChart.drawStockChart($('stockChartCanvas'), e.stock.history, {
              currency: e.stock.currency,
              color: e.analysis.palette.trendText,
              rangeDays: state.chartRangeDays
            });
          }
        }
      });
    });

    // 차트 기간 버튼
    $('chartRangeBtns').querySelectorAll('.rbtn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.chartRangeDays = Number(btn.dataset.days);
        $('chartRangeBtns').querySelectorAll('.rbtn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const e = state.stocksMap.get(state.selectedSymbol);
        if (e) {
          StockChart.drawStockChart($('stockChartCanvas'), e.stock.history, {
            currency: e.stock.currency,
            color: e.analysis.palette.trendText,
            rangeDays: state.chartRangeDays
          });
        }
      });
    });

    // 유튜브/뉴스/DART 갱신 버튼
    document.querySelectorAll('.intel-refresh-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const e = state.stocksMap.get(state.selectedSymbol);
        if (e) loadAndRenderIntel(e.stock, true);
      });
    });

    // 방생 버튼
    $('removeStockBtn').addEventListener('click', () => {
      if (state.selectedSymbol) removeStockFromTank(state.selectedSymbol);
    });

    // 메모 저장 (자동 + 버튼)
    const saveMemo = (notify = false) => {
      if (!state.selectedSymbol) return;
      const saved = CookieStore.saveStockNote(state.selectedSymbol, {
        targetBuy: $('memoTargetInput').value,
        memo: $('memoTextArea').value
      });
      $('memoSavedStatus').textContent = `🍪 쿠키 저장 완료 (${new Date(
        saved.updatedAt
      ).toLocaleTimeString('ko-KR')})`;
      if (notify) showToast('🍪 나만의 분석 메모가 쿠키에 저장되었습니다!');
    };
    $('memoTargetInput').addEventListener('input', () => saveMemo(false));
    $('memoTextArea').addEventListener('input', () => saveMemo(false));
    $('saveMemoBtn').addEventListener('click', () => saveMemo(true));

    // 쿠키 모달
    $('cookieBtn').addEventListener('click', openCookieModal);
    $('closeCookieModal').addEventListener('click', () => $('cookieModal').classList.add('hidden'));
    $('cookieModal').addEventListener('click', (e) => {
      if (e.target.id === 'cookieModal') $('cookieModal').classList.add('hidden');
    });

    $('resetCookiesBtn').addEventListener('click', async () => {
      CookieStore.clearAll();
      state.tankSymbols = [...DEFAULT_TANK];
      CookieStore.saveTankSymbols(state.tankSymbols);
      await Promise.all(state.tankSymbols.map((s) => fetchStock(s)));
      state.selectedSymbol = '017670.KS';
      syncAquariumAndTank();
      await renderDetailPanel('017670.KS');
      $('cookieModal').classList.add('hidden');
      showToast('🍪 쿠키를 기본 생태계(SK텔레콤 중심)로 초기화했습니다.');
    });

    $('exportCookiesBtn').addEventListener('click', async () => {
      const data = JSON.stringify(CookieStore.getCookieInspectorData(), null, 2);
      try {
        await navigator.clipboard.writeText(data);
        showToast('📋 쿠키 백업 JSON이 클립보드에 복사되었습니다!');
      } catch {
        showToast('백업 복사 권한이 제한되어 있습니다.');
      }
    });
  }

  // === 부트스트랩 ===
  async function init() {
    await detectServerMode();

    // 캔버스 수족관 초기화
    const tooltip = $('fishTooltip');
    aquarium = new StockAquarium($('aquariumCanvas'), {
      onSelect: (sym) => selectStock(sym),
      onHover: (info) => {
        if (!info) {
          tooltip.classList.add('hidden');
          return;
        }
        const { stock, analysis, x, y } = info;
        const chg = stock.changePercent || 0;
        const sign = chg > 0 ? '+' : '';
        tooltip.innerHTML = `
          <div style="font-weight:800;margin-bottom:3px">${analysis.species.emoji} ${escapeHtml(
          stock.name
        )} <span style="font-size:10.5px;color:#94a3b8">${stock.market}</span></div>
          <div style="font-size:13px;font-weight:800">${EcosystemEngine.formatPrice(
            stock.price,
            stock.currency
          )} <span style="color:${analysis.palette.trendText}">${sign}${chg.toFixed(2)}%</span></div>
          <div style="font-size:11px;color:#cbd5e1;margin-top:3px">
            PER ${stock.per ? stock.per.toFixed(1) : '-'} · 배당 ${
          stock.dividendYield ? `${stock.dividendYield.toFixed(2)}%` : '무배당'
        }<br/>
            ${analysis.depth.shortLabel} · 클릭해서 유튜브/뉴스/DART 보기
          </div>
        `;
        tooltip.classList.remove('hidden');
        const stageW = $('canvasStage').clientWidth;
        const tx = Math.min(stageW - 220, Math.max(12, x + 16));
        const ty = Math.max(12, y - 42);
        tooltip.style.left = `${tx}px`;
        tooltip.style.top = `${ty}px`;
      }
    });

    bindUIEvents();
    updateMarketTabUI();

    // 쿠키에서 내 수족관 로드 (첫 방문 시 SK텔레콤 중심 기본 생태계 저장!)
    state.tankSymbols = CookieStore.loadTankSymbols([...DEFAULT_TANK]);
    CookieStore.saveTankSymbols(state.tankSymbols);

    await Promise.all([
      fetchMarketSummary(false),
      ...state.tankSymbols.map((s) => fetchStock(s))
    ]);
    state.selectedSymbol = state.tankSymbols.includes('017670.KS')
      ? '017670.KS'
      : state.tankSymbols[0] || null;

    syncAquariumAndTank();
    if (state.selectedSymbol) {
      await renderDetailPanel(state.selectedSymbol);
    }

    if ($('autoRefreshToggle')?.checked) {
      startAutoRefresh();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
