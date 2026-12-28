// 주식 데이터 -> 해양 생태계(물고기 어종·색상·수심·속도·핵심 시그널) 변환 엔진
(function (root) {
  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function formatPrice(val, currency) {
    if (val === null || val === undefined || !Number.isFinite(val)) return '-';
    if (currency === 'KRW') {
      return `${Math.round(val).toLocaleString('ko-KR')}원`;
    }
    return `$${Number(val).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`;
  }

  function formatMarketCap(cap, currency) {
    if (!cap || !Number.isFinite(cap)) return '-';
    if (currency === 'KRW') {
      const jo = cap / 1e12;
      if (jo >= 1) return `${jo.toFixed(jo >= 100 ? 0 : 1)}조원`;
      const eok = cap / 1e8;
      return `${Math.round(eok).toLocaleString('ko-KR')}억원`;
    }
    if (cap >= 1e12) return `$${(cap / 1e12).toFixed(2)}T`;
    if (cap >= 1e9) return `$${(cap / 1e9).toFixed(1)}B`;
    return `$${(cap / 1e6).toFixed(0)}M`;
  }

  function classifySpecies(stock) {
    const cap = stock.marketCap || 0;
    const isMegaCap =
      stock.currency === 'KRW' ? cap >= 40e12 : cap >= 500e9;
    const div = stock.dividendYield || 0;
    const beta = stock.beta ?? 1.0;
    const per = stock.per;
    const chg = stock.changePercent || 0;

    // 1. 적자 또는 극심한 급락 변동성 -> 경고 복어
    if ((per !== null && per < 0) || (chg <= -3.5 && beta >= 1.5)) {
      return {
        id: 'puffer',
        emoji: '🐡',
        label: '주의 복어',
        tagline: '고변동성 · 적자/급락 주의 구간',
        reason:
          per !== null && per < 0
            ? `현재 적자(PER ${per.toFixed(1)}) 상태로 실적 턴어라운드 전까지 가시를 세운 복어처럼 변동성 주의가 필요합니다.`
            : `높은 변동성(Beta ${beta.toFixed(2)})과 급락세가 나타나 리스크 관리가 필요한 복어형입니다.`
      };
    }

    // 2. 고배당 + 안정적 방어주 -> 배당 거북이 (SK텔레콤 대표!)
    if (div >= 3.5 && beta <= 1.08) {
      return {
        id: 'turtle',
        emoji: '🐢',
        label: '배당 거북이',
        tagline: '고배당 현금흐름 · 든든한 방어주',
        reason: `연 ${div.toFixed(2)}%의 높은 배당수익률과 낮은 변동성(Beta ${beta.toFixed(2)})으로 폭풍우 속에서도 느긋하게 배당 진주를 뿜어내는 장수 거북이형입니다.`
      };
    }

    // 3. 초거대 시총 -> 초대형 고래
    if (isMegaCap) {
      return {
        id: 'whale',
        emoji: '🐋',
        label: '초대형 고래',
        tagline: '시장을 이끄는 압도적 시가총액 대장주',
        reason: `시가총액 ${formatMarketCap(cap, stock.currency)}의 거대한 덩치로 시장 해류를 직접 만드는 최상위 고래 종목입니다.`
      };
    }

    // 4. 고성장 / 고모멘텀 -> 포식자 상어
    if (beta >= 1.25 || (per !== null && per >= 45) || chg >= 3.0) {
      return {
        id: 'shark',
        emoji: '🦈',
        label: '성장 상어',
        tagline: '빠른 성장 · 강한 모멘텀 공격주',
        reason: `높은 성장 기대감과 민첩한 주가 탄력(Beta ${beta.toFixed(2)})으로 바다를 빠르게 가르는 공격형 상어 종목입니다.`
      };
    }

    // 5. 균형형 중견 우량주 -> 열대어
    return {
      id: 'tropical',
      emoji: '🐠',
      label: '밸런스 열대어',
      tagline: '성장과 안정의 균형 · 탄력적 우량주',
      reason: `적정 밸류에이션과 안정적 사업 기반을 갖춘 균형 잡힌 열대어형 종목입니다.`
    };
  }

  function computeDepthZone(stock) {
    const per = stock.per;
    const pbr = stock.pbr;
    const div = stock.dividendYield || 0;
    const pos52 = compute52WeekPos(stock);

    // 심층 (저평가/고배당 가치존): 0.67 ~ 0.85
    if ((per !== null && per > 0 && per <= 13.5) || div >= 4.0 || (pbr !== null && pbr > 0 && pbr <= 1.1)) {
      const ratio = clamp(0.7 + (div >= 5 ? 0.08 : 0) + (per > 0 && per < 8 ? 0.05 : 0), 0.66, 0.84);
      return {
        zone: 'deep',
        label: '💎 심층 (저평가·배당 보물존)',
        shortLabel: '심층 가치존',
        depthY: ratio,
        desc: '낮은 PER/PBR 또는 높은 배당수익률로 안전마진과 진주(배당)가 풍부한 깊은 바다 영역입니다.'
      };
    }

    // 표층 (고성장/고밸류/과열존): 0.16 ~ 0.34
    if ((per !== null && (per >= 35 || per < 0)) || pos52 >= 82) {
      const ratio = clamp(0.2 + (per < 0 || per > 80 ? -0.03 : 0.05), 0.16, 0.33);
      return {
        zone: 'surface',
        label: '☀️ 표층 (고성장·고밸류존)',
        shortLabel: '표층 성장존',
        depthY: ratio,
        desc: '높은 미래 성장 기대감이 선반영되어 햇살을 가장 먼저 받지만, 파도(변동성)도 큰 수면 근처 영역입니다.'
      };
    }

    // 중층 (균형존): 0.38 ~ 0.62
    return {
      zone: 'mid',
      label: '🌊 중층 (적정가치·균형존)',
      shortLabel: '중층 균형존',
      depthY: 0.48,
      desc: '밸류에이션과 성장 기대감이 균형을 이루며 안정적으로 유영하는 중간 수심입니다.'
    };
  }

  function compute52WeekPos(stock) {
    const low = stock.low52w;
    const high = stock.high52w;
    const price = stock.price;
    if (!low || !high || high <= low || !price) return 50;
    return clamp(Math.round(((price - low) / (high - low)) * 100), 0, 100);
  }

  function getFishPalette(stock, colorMode = 'kr') {
    const chg = stock.changePercent || 0;
    const isUp = chg > 0.15;
    const isDown = chg < -0.15;
    const strong = Math.abs(chg) >= 2.2;

    if (colorMode === 'us') {
      if (isUp) {
        return {
          body: strong ? '#10b981' : '#34d399',
          accent: '#a7f3d0',
          fin: '#059669',
          glow: 'rgba(16, 185, 129, 0.45)',
          trendText: '#34d399'
        };
      }
      if (isDown) {
        return {
          body: strong ? '#ef4444' : '#f87171',
          accent: '#fecaca',
          fin: '#b91c1c',
          glow: 'rgba(239, 68, 68, 0.45)',
          trendText: '#f87171'
        };
      }
    } else {
      // 한국 증시 색상: 상승 빨강/코랄, 하락 블루
      if (isUp) {
        return {
          body: strong ? '#ff4d6d' : '#ff758f',
          accent: '#ffd166',
          fin: '#e63946',
          glow: 'rgba(255, 77, 109, 0.48)',
          trendText: '#ff6b81'
        };
      }
      if (isDown) {
        return {
          body: strong ? '#3b82f6' : '#60a5fa',
          accent: '#bae6fd',
          fin: '#1d4ed8',
          glow: 'rgba(59, 130, 246, 0.45)',
          trendText: '#60a5fa'
        };
      }
    }

    // 보합: 청록/아쿠아
    return {
      body: '#2dd4bf',
      accent: '#99f6e4',
      fin: '#0d9488',
      glow: 'rgba(45, 212, 191, 0.4)',
      trendText: '#2dd4bf'
    };
  }

  function computeSize(stock) {
    const cap = stock.marketCap || 0;
    if (!cap) return 1.0;
    // 원화는 달러 환산(대략 1400원)으로 정규화해서 코스피/코스닥/미국주 크기 비교 가능하게!
    const usdEquiv = stock.currency === 'KRW' ? cap / 1400 : cap;
    // log10($1B)=9, log10($3T)=12.5
    const logVal = Math.log10(Math.max(usdEquiv, 5e8));
    return clamp(0.72 + (logVal - 9) * 0.24, 0.72, 1.55);
  }

  function computeSignals(stock) {
    const signals = [];
    const pos52 = compute52WeekPos(stock);
    const volRatio =
      stock.volume && stock.avgVolume ? stock.volume / stock.avgVolume : 1.0;

    // 1. 배당 시그널
    if ((stock.dividendYield || 0) >= 4.0) {
      signals.push({
        type: 'gold',
        icon: '🦪',
        title: `고배당 진주 연 ${stock.dividendYield.toFixed(2)}%`,
        detail: `${stock.dividendFrequency || '배당주'} · 주당 배당금 ${formatPrice(
          stock.dividendPerShare,
          stock.currency
        )}로 강력한 현금흐름을 제공합니다.`
      });
    } else if ((stock.dividendYield || 0) >= 2.0) {
      signals.push({
        type: 'info',
        icon: '💧',
        title: `안정 배당 연 ${stock.dividendYield.toFixed(2)}%`,
        detail: `${stock.dividendFrequency || '정기배당'}으로 하락장에서도 배당 쿠션 역할을 합니다.`
      });
    }

    // 2. 밸류에이션 (PER/PBR)
    if (stock.per !== null && stock.per < 0) {
      signals.push({
        type: 'warn',
        icon: '⚠️',
        title: '적자 구간 (음수 PER)',
        detail: `최근 순이익이 적자 상태입니다. 실적 흑자 전환 시점과 현금흐름을 꼭 확인하세요.`
      });
    } else if (stock.per !== null && stock.per > 0 && stock.per <= 12) {
      signals.push({
        type: 'good',
        icon: '💎',
        title: `저평가 매력 (PER ${stock.per.toFixed(1)}배)`,
        detail:
          stock.pbr && stock.pbr <= 1.1
            ? `PBR도 ${stock.pbr.toFixed(2)}배로 청산가치 부근의 깊은 안전마진 구간입니다.`
            : `이익 대비 주가 부담이 낮은 가치 투자 영역에 있습니다.`
      });
    } else if (stock.per !== null && stock.per >= 50) {
      signals.push({
        type: 'warn',
        icon: '🔥',
        title: `고밸류 성장 프리미엄 (PER ${stock.per.toFixed(1)}배)`,
        detail: `높은 미래 성장이 선반영되어 있어 실적 가이던스 미세 둔화에도 주가가 크게 흔들릴 수 있습니다.`
      });
    }

    // 3. 52주 레인지 위치
    if (pos52 <= 25) {
      signals.push({
        type: 'good',
        icon: '🛟',
        title: `52주 저점 근접 (하위 ${pos52}%)`,
        detail: `1년 중 바닥권 근처에 머물고 있습니다. 악재 해소 시 반등 탄력이 클 수 있는 자리입니다.`
      });
    } else if (pos52 >= 88) {
      signals.push({
        type: 'warn',
        icon: '🌊',
        title: `52주 신고가 영역 (상위 ${pos52}%)`,
        detail: `강한 상승 추세이지만 단기 차익실현 매물이 나올 수 있어 분할 접근이 유리합니다.`
      });
    } else {
      signals.push({
        type: 'info',
        icon: '🧭',
        title: `52주 레인지 ${pos52}% 위치`,
        detail: `연중 저점과 고점 사이 균형 구간에 위치해 있습니다.`
      });
    }

    // 4. 목표주가 상승여력
    if (stock.targetPrice && stock.price) {
      const upside = ((stock.targetPrice - stock.price) / stock.price) * 100;
      if (upside >= 15) {
        signals.push({
          type: 'good',
          icon: '🎯',
          title: `컨센서스 목표가 대비 +${upside.toFixed(1)}% 여력`,
          detail: `증권사 평균 목표가 ${formatPrice(
            stock.targetPrice,
            stock.currency
          )} 대비 저평가 괴리가 존재합니다.`
        });
      } else if (upside <= -5) {
        signals.push({
          type: 'warn',
          icon: '🎯',
          title: `목표가 상회 (${upside.toFixed(1)}%)`,
          detail: `현재 주가가 애널리스트 평균 목표가(${formatPrice(
            stock.targetPrice,
            stock.currency
          )})를 웃돌고 있습니다.`
        });
      }
    }

    // 5. 외국인·기관 최근 수급 (네이버 금융 실시간)
    if (Array.isArray(stock.dealTrends) && stock.dealTrends.length > 0) {
      const latest = stock.dealTrends[0];
      if (latest.foreignNet > 0 && latest.instNet > 0) {
        signals.unshift({
          type: 'good',
          icon: '🏦',
          title: `외국인·기관 쌍끌이 순매수 (${latest.date})`,
          detail: `외국인 +${latest.foreignNet.toLocaleString()}주, 기관 +${latest.instNet.toLocaleString()}주 동반 매수 유입 중입니다.`
        });
      } else if (latest.foreignNet < 0 && latest.instNet < 0) {
        signals.unshift({
          type: 'warn',
          icon: '🏦',
          title: `외국인·기관 동반 순매도 (${latest.date})`,
          detail: `외국인 ${latest.foreignNet.toLocaleString()}주, 기관 ${latest.instNet.toLocaleString()}주 매도 출회 — 단기 수급 주의.`
        });
      }
    }

    // 6. 미국 프리마켓/애프터마켓 실시간 변동
    if (stock.overMarket && Math.abs(stock.overMarket.changePercent || 0) >= 1.5) {
      const sessLabel =
        stock.overMarket.session === 'PRE_MARKET' ? '프리마켓' : '애프터마켓';
      const pct = stock.overMarket.changePercent;
      signals.unshift({
        type: pct > 0 ? 'gold' : 'warn',
        icon: '🌙',
        title: `${sessLabel} 실시간 ${pct > 0 ? '+' : ''}${pct.toFixed(2)}% (${formatPrice(
          stock.overMarket.price,
          stock.currency
        )})`,
        detail: `정규장 외 시간외 거래에서 큰 변동이 진행 중입니다.`
      });
    }

    // 7. 거래량 급증 감지
    if (volRatio >= 1.35) {
      signals.push({
        type: 'gold',
        icon: '⚡',
        title: `거래량 급증 (평균 대비 ${(volRatio * 100).toFixed(0)}%)`,
        detail: `평소보다 많은 자금이 유입/회전 중입니다. 최근 뉴스·공시 이벤트를 확인해보세요.`
      });
    }

    // 8. 외국인 지분율 (한국 주식)
    if (stock.foreignRatio !== null && stock.foreignRatio !== undefined && stock.foreignRatio >= 40) {
      signals.push({
        type: 'info',
        icon: '🌐',
        title: `외국인 핵심 보유 (지분 ${stock.foreignRatio.toFixed(1)}%)`,
        detail: `글로벌 기관 자금 비중이 높아 수급 안정성과 배당·밸류업 정책에 민감하게 반응합니다.`
      });
    }

    return signals.slice(0, 6);
  }

  function computeScores(stock) {
    // 4축 점수 (0~100)
    const per = stock.per;
    const pbr = stock.pbr;
    const div = stock.dividendYield || 0;
    const beta = stock.beta ?? 1.0;
    const pos52 = compute52WeekPos(stock);
    const chg = stock.changePercent || 0;

    let value = 55;
    if (per !== null) {
      if (per < 0) value = 22;
      else if (per <= 10) value = 92;
      else if (per <= 16) value = 78;
      else if (per <= 28) value = 60;
      else if (per <= 50) value = 42;
      else value = 28;
    }
    if (pbr !== null && pbr > 0 && pbr <= 1.1) value = Math.min(98, value + 8);

    const dividend = clamp(Math.round(div * 15), 5, 98);
    const stability = clamp(Math.round(105 - beta * 38), 18, 96);
    const momentum = clamp(Math.round(pos52 * 0.65 + 20 + chg * 4), 12, 98);
    const overall = Math.round(value * 0.3 + dividend * 0.22 + stability * 0.23 + momentum * 0.25);

    return { value, dividend, stability, momentum, overall };
  }

  function analyzeStock(stock, colorMode = 'kr') {
    const species = classifySpecies(stock);
    const depth = computeDepthZone(stock);
    const palette = getFishPalette(stock, colorMode);
    const size = computeSize(stock);
    const pos52 = compute52WeekPos(stock);
    const signals = computeSignals(stock);
    const scores = computeScores(stock);
    const beta = stock.beta ?? 1.0;
    const swimSpeed = clamp(0.45 + beta * 0.55, 0.4, 2.0);

    const hasPearl = (stock.dividendYield || 0) >= 3.5;
    const hasAlert = signals.some((s) => s.type === 'warn');

    return {
      species,
      depth,
      palette,
      size,
      pos52,
      signals,
      scores,
      swimSpeed,
      hasPearl,
      hasAlert
    };
  }

  root.EcosystemEngine = {
    analyzeStock,
    formatPrice,
    formatMarketCap,
    compute52WeekPos
  };
})(window);
