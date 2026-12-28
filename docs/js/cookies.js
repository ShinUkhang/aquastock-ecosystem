// 실제 브라우저 쿠키(document.cookie) 기반 영구 저장 매니저 + localStorage 보조 동기화
(function (root) {
  const COOKIE_KEYS = {
    TANK: 'aquastock_tank_v1',
    HISTORY: 'aquastock_history_v1',
    PREFS: 'aquastock_prefs_v1',
    NOTES: 'aquastock_notes_v1'
  };

  const MAX_AGE_SECONDS = 60 * 60 * 24 * 365; // 1년 유지

  function setRawCookie(name, value, maxAge = MAX_AGE_SECONDS) {
    try {
      const encoded = encodeURIComponent(value);
      // 브라우저 단일 쿠키 4KB 제한을 고려해 안전하게 저장
      if (encoded.length < 3800) {
        document.cookie = `${name}=${encoded}; max-age=${maxAge}; path=/; SameSite=Lax`;
      }
      localStorage.setItem(name, value);
      return true;
    } catch {
      return false;
    }
  }

  function getRawCookie(name) {
    try {
      const pairs = document.cookie ? document.cookie.split('; ') : [];
      for (const pair of pairs) {
        const idx = pair.indexOf('=');
        if (idx === -1) continue;
        const k = pair.slice(0, idx);
        if (k === name) {
          return decodeURIComponent(pair.slice(idx + 1));
        }
      }
    } catch {
      // ignore
    }
    try {
      return localStorage.getItem(name);
    } catch {
      return null;
    }
  }

  function deleteCookie(name) {
    try {
      document.cookie = `${name}=; max-age=0; path=/; SameSite=Lax`;
      localStorage.removeItem(name);
    } catch {
      // ignore
    }
  }

  function readJson(key, fallback) {
    const raw = getRawCookie(key);
    if (!raw) return fallback;
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function writeJson(key, obj) {
    return setRawCookie(key, JSON.stringify(obj));
  }

  const CookieStore = {
    KEYS: COOKIE_KEYS,

    loadTankSymbols(defaultSymbols) {
      const list = readJson(COOKIE_KEYS.TANK, null);
      if (Array.isArray(list) && list.length > 0) return list;
      return defaultSymbols;
    },

    saveTankSymbols(symbols) {
      const unique = Array.from(new Set(symbols));
      writeJson(COOKIE_KEYS.TANK, unique);
      return unique;
    },

    loadSearchHistory() {
      const list = readJson(COOKIE_KEYS.HISTORY, []);
      return Array.isArray(list) ? list : [];
    },

    pushSearchHistory(item) {
      const history = this.loadSearchHistory().filter((h) => h.symbol !== item.symbol);
      history.unshift({
        symbol: item.symbol,
        name: item.name,
        market: item.market,
        at: new Date().toISOString()
      });
      const trimmed = history.slice(0, 15);
      writeJson(COOKIE_KEYS.HISTORY, trimmed);
      return trimmed;
    },

    loadPrefs() {
      return {
        colorMode: 'kr', // 'kr': 빨강 상승/파랑 하락, 'us': 초록 상승/빨강 하락
        marketFilter: 'ALL',
        showRelations: true,
        ...readJson(COOKIE_KEYS.PREFS, {})
      };
    },

    savePrefs(prefs) {
      writeJson(COOKIE_KEYS.PREFS, prefs);
    },

    loadNotes() {
      return readJson(COOKIE_KEYS.NOTES, {});
    },

    saveStockNote(symbol, noteData) {
      const all = this.loadNotes();
      all[symbol] = {
        ...all[symbol],
        ...noteData,
        updatedAt: new Date().toISOString()
      };
      writeJson(COOKIE_KEYS.NOTES, all);
      return all[symbol];
    },

    getStockNote(symbol) {
      const all = this.loadNotes();
      return all[symbol] || { memo: '', checked: {}, targetBuy: '' };
    },

    getCookieInspectorData() {
      const tank = this.loadTankSymbols([]);
      const history = this.loadSearchHistory();
      const prefs = this.loadPrefs();
      const notes = this.loadNotes();
      const rawCookieSize = (document.cookie || '').length;
      return {
        tank,
        history,
        prefs,
        notes,
        rawCookieSize,
        hasRealCookie: (document.cookie || '').includes(COOKIE_KEYS.TANK)
      };
    },

    clearAll() {
      Object.values(COOKIE_KEYS).forEach(deleteCookie);
    }
  };

  root.CookieStore = CookieStore;
})(window);
