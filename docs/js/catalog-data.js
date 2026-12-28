(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.StockCatalog = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // 코스피 / 코스닥 / 미국 주요 종목 카탈로그 & 생태계 메타데이터
  // 로컬 서버 실행 시 네이버 금융 / 야후 파이낸스 실시간 데이터와 자동 결합되며,
  // GitHub Pages 정적 배포 또는 오프라인 환경에서도 완벽하게 분석 가능하도록 기본 스냅샷 포함
  const STOCK_CATALOG = [
    // === KOSPI ===
    {
      symbol: '017670.KS',
      code: '017670',
      name: 'SK텔레콤',
      enName: 'SK Telecom',
      aliases: ['skt', '에스케이텔레콤', '에스케이티', 'sk텔레콤', '통신', '배당주', '에이닷'],
      market: 'KOSPI',
      sector: '통신/AI인프라',
      currency: 'KRW',
      dividendFrequency: '분기배당 (연 4회)',
      summary: '국내 1위 이동통신사이자 AI 데이터센터(AIDC)·에이닷(A.)으로 전환 중인 대표 고배당 방어주.',
      relations: [
        { symbol: '030200.KS', name: 'KT', type: 'competitor', label: '국내 통신 경쟁사' },
        { symbol: '032640.KS', name: 'LG유플러스', type: 'competitor', label: '국내 통신 경쟁사' },
        { symbol: 'NVDA', name: '엔비디아', type: 'partner', label: 'AI 데이터센터 GPU 협력' },
        { symbol: '000660.KS', name: 'SK하이닉스', type: 'group', label: 'SK그룹 AI 밸류체인' }
      ],
      checkpoints: [
        { category: '배당', title: '분기배당 안정성 & 기준일 체크', detail: '연간 DPS 3,540원 수준(분기당 약 830~1,050원) 유지 여부와 배당기준일(분기말/이사회 결의)을 놓치지 마세요.' },
        { category: '성장동력', title: 'AI 데이터센터(AIDC) & B2B 매출 비중', detail: '무선통신 ARPU 정체를 AI 클라우드·GPUaaS·데이터센터 매출이 얼마나 상쇄하는지가 밸류 리레이팅의 핵심.' },
        { category: '리스크', title: '통신요금 정책 및 보안·설비투자(CAPEX)', detail: '정부 가계통신비 인하 압박, 단통법 폐지 이후 마케팅비 경쟁, 일회성 보안/네트워크 비용 발생 여부 주시.' },
        { category: '수급/환원', title: '외국인 한도(49%) 및 자사주 매입·소각', detail: '통신업 외국인 지분 한도 소진율과 자사주 소각 공시가 주가 하방을 강하게 방어합니다.' }
      ],
      fallbackNews: [
        { title: 'SK텔레콤, 소버린 AI 데이터센터(AIDC) 및 글로벌 텔코 AI 얼라이언스 확대', source: '생태계 브리핑', date: '최근', url: 'https://finance.naver.com/item/main.naver?code=017670' },
        { title: '통신 3사 배당 매력 재부각… 분기배당·자사주 소각 주주환원 점검', source: '생태계 브리핑', date: '최근', url: 'https://finance.naver.com/item/news.naver?code=017670' }
      ],
      fallback: {
        price: 56400,
        prevClose: 55800,
        change: 600,
        changePercent: 1.08,
        marketCap: 12110000000000,
        per: 10.6,
        pbr: 1.02,
        roe: 9.8,
        eps: 5320,
        dividendYield: 6.28,
        dividendPerShare: 3540,
        high52w: 61800,
        low52w: 49250,
        volume: 742000,
        avgVolume: 685000,
        beta: 0.42,
        foreignRatio: 42.3,
        targetPrice: 68000
      }
    },
    {
      symbol: '005930.KS',
      code: '005930',
      name: '삼성전자',
      enName: 'Samsung Electronics',
      aliases: ['삼전', 'samsung', '반도체', '메모리'],
      market: 'KOSPI',
      sector: '반도체/IT',
      currency: 'KRW',
      dividendFrequency: '분기배당 (연 4회)',
      summary: '글로벌 메모리 반도체·스마트폰·가전 1위 기업. 코스피 시가총액 대장주.',
      relations: [
        { symbol: '000660.KS', name: 'SK하이닉스', type: 'competitor', label: 'HBM/DRAM 경쟁사' },
        { symbol: 'NVDA', name: '엔비디아', type: 'partner', label: 'HBM 공급 핵심 고객' },
        { symbol: 'AAPL', name: '애플', type: 'competitor', label: '스마트폰 경쟁·부품 공급' }
      ],
      checkpoints: [
        { category: '핵심촉매', title: 'HBM3E/HBM4 엔비디아 퀄테스트 및 출하량', detail: 'AI 메모리 점유율 회복 속도가 밸류에이션 리레이팅의 핵심.' },
        { category: '사이클', title: '범용 DRAM/NAND 고정거래가 및 파운드리 가동률', detail: '메모리 업황 사이클과 파운드리 적자 축소 추이 확인.' },
        { category: '주주환원', title: '분기 균등배당 + 자사주 매입/소각', detail: '연 1,444원 기본 배당과 잉여현금흐름(FCF) 기반 추가 환원 체크.' }
      ],
      fallback: {
        price: 58900,
        prevClose: 58200,
        change: 700,
        changePercent: 1.2,
        marketCap: 351600000000000,
        per: 11.4,
        pbr: 1.05,
        roe: 9.4,
        eps: 5166,
        dividendYield: 2.45,
        dividendPerShare: 1444,
        high52w: 88800,
        low52w: 49900,
        volume: 18500000,
        avgVolume: 19200000,
        beta: 1.08,
        foreignRatio: 51.2,
        targetPrice: 76000
      }
    },
    {
      symbol: '000660.KS',
      code: '000660',
      name: 'SK하이닉스',
      enName: 'SK Hynix',
      aliases: ['하닉', '하이닉스', 'hynix', 'hbm', '반도체'],
      market: 'KOSPI',
      sector: '반도체/IT',
      currency: 'KRW',
      dividendFrequency: '분기배당 (연 4회)',
      summary: '글로벌 HBM(고대역폭메모리) 선두주자. AI 서버 수요의 직접적 수혜 기업.',
      relations: [
        { symbol: 'NVDA', name: '엔비디아', type: 'partner', label: 'HBM 핵심 파트너' },
        { symbol: '005930.KS', name: '삼성전자', type: 'competitor', label: '메모리 반도체 경쟁사' },
        { symbol: '017670.KS', name: 'SK텔레콤', type: 'group', label: 'SK그룹 계열사' }
      ],
      checkpoints: [
        { category: '핵심촉매', title: '엔비디아 차세대 GPU 로드맵과 HBM 공급 비중', detail: 'HBM 매출 비중과 영업이익률(OPM) 유지 여부가 핵심.' },
        { category: '리스크', title: '미국 빅테크 AI CAPEX 둔화 우려', detail: '마이크로소프트·메타·구글 설비투자 가이던스 변화에 민감.' }
      ],
      fallback: {
        price: 198500,
        prevClose: 193200,
        change: 5300,
        changePercent: 2.74,
        marketCap: 144500000000000,
        per: 8.2,
        pbr: 1.95,
        roe: 26.5,
        eps: 24200,
        dividendYield: 0.76,
        dividendPerShare: 1500,
        high52w: 248500,
        low52w: 144700,
        volume: 4210000,
        avgVolume: 3600000,
        beta: 1.48,
        foreignRatio: 55.4,
        targetPrice: 265000
      }
    },
    {
      symbol: '030200.KS',
      code: '030200',
      name: 'KT',
      enName: 'KT Corp',
      aliases: ['케이티', '통신', '배당주'],
      market: 'KOSPI',
      sector: '통신/AI인프라',
      currency: 'KRW',
      dividendFrequency: '분기배당 (연 4회)',
      summary: '유무선 통신 + 부동산/클라우드 + MS 협력 기반 AICT 전환 기업.',
      relations: [
        { symbol: '017670.KS', name: 'SK텔레콤', type: 'competitor', label: '국내 통신 경쟁사' },
        { symbol: '032640.KS', name: 'LG유플러스', type: 'competitor', label: '국내 통신 경쟁사' },
        { symbol: 'MSFT', name: '마이크로소프트', type: 'partner', label: '한국형 AI/클라우드 전략 제휴' }
      ],
      checkpoints: [
        { category: '밸류업', title: '기업가치 제고 계획 & 자사주 소각', detail: '부동산 분양 이익 및 인력 효율화로 ROE 9~10% 목표 달성 추이.' },
        { category: '배당', title: '분기배당 상향 여부', detail: 'SKT 대비 배당수익률 및 주가 모멘텀 비교 점검.' }
      ],
      fallback: {
        price: 46800,
        prevClose: 46450,
        change: 350,
        changePercent: 0.75,
        marketCap: 11790000000000,
        per: 9.8,
        pbr: 0.71,
        roe: 7.4,
        eps: 4775,
        dividendYield: 4.35,
        dividendPerShare: 2040,
        high52w: 49500,
        low52w: 33100,
        volume: 510000,
        avgVolume: 590000,
        beta: 0.45,
        foreignRatio: 49.0,
        targetPrice: 54000
      }
    },
    {
      symbol: '032640.KS',
      code: '032640',
      name: 'LG유플러스',
      enName: 'LG Uplus',
      aliases: ['유플러스', '엘지유플러스', 'lgu+', '통신'],
      market: 'KOSPI',
      sector: '통신/AI인프라',
      currency: 'KRW',
      dividendFrequency: '반기배당 (연 2회)',
      summary: '통신 3사 중 저PBR·고배당 매력이 높은 통신/AI 에이전트 사업자.',
      relations: [
        { symbol: '017670.KS', name: 'SK텔레콤', type: 'competitor', label: '국내 통신 경쟁사' },
        { symbol: '030200.KS', name: 'KT', type: 'competitor', label: '국내 통신 경쟁사' }
      ],
      checkpoints: [
        { category: '수익성', title: '무형자산 상각비 부담 완화 시점', detail: '차세대 전산망 투자 상각이 영업이익에 미치는 영향 체크.' },
        { category: '배당', title: '배당성향 40% 이상 정책 유지 여부', detail: '연 650원 수준 배당 유지 여부 확인.' }
      ],
      fallback: {
        price: 10950,
        prevClose: 11020,
        change: -70,
        changePercent: -0.64,
        marketCap: 4780000000000,
        per: 8.6,
        pbr: 0.56,
        roe: 6.7,
        eps: 1273,
        dividendYield: 5.94,
        dividendPerShare: 650,
        high52w: 11850,
        low52w: 9410,
        volume: 890000,
        avgVolume: 1020000,
        beta: 0.48,
        foreignRatio: 35.1,
        targetPrice: 13200
      }
    },
    {
      symbol: '005380.KS',
      code: '005380',
      name: '현대차',
      enName: 'Hyundai Motor',
      aliases: ['현대자동차', 'hyundai', '자동차', '밸류업'],
      market: 'KOSPI',
      sector: '자동차/모빌리티',
      currency: 'KRW',
      dividendFrequency: '분기배당 (연 4회)',
      summary: '하이브리드·SUV 고수익 믹스와 적극적 주주환원으로 재평가받는 글로벌 완성차.',
      relations: [
        { symbol: '000270.KS', name: '기아', type: 'group', label: '현대차그룹 형제사' },
        { symbol: 'TSLA', name: '테슬라', type: 'competitor', label: '글로벌 EV/자율주행 경쟁' }
      ],
      checkpoints: [
        { category: '관세/환율', title: '미국 관세 정책 및 원/달러 환율 영향', detail: '북미 판매 비중이 높아 환율과 현지 공장(HMGMA) 가동률이 핵심.' },
        { category: '주주환원', title: '총주주환원율(TSR) 35% + 최소배당 1만원', detail: '고배당 + 자사주 매입 소각 일정 확인.' }
      ],
      fallback: {
        price: 214500,
        prevClose: 212000,
        change: 2500,
        changePercent: 1.18,
        marketCap: 44900000000000,
        per: 4.8,
        pbr: 0.58,
        roe: 12.6,
        eps: 44680,
        dividendYield: 5.59,
        dividendPerShare: 12000,
        high52w: 299500,
        low52w: 196000,
        volume: 780000,
        avgVolume: 820000,
        beta: 0.96,
        foreignRatio: 39.8,
        targetPrice: 310000
      }
    },
    {
      symbol: '000270.KS',
      code: '000270',
      name: '기아',
      enName: 'Kia Corp',
      aliases: ['kia', '자동차', '고배당'],
      market: 'KOSPI',
      sector: '자동차/모빌리티',
      currency: 'KRW',
      dividendFrequency: '연배당 (자사주 병행)',
      summary: '업계 최고 수준 영업이익률과 고배당·자사주 소각을 겸비한 완성차 우량주.',
      relations: [
        { symbol: '005380.KS', name: '현대차', type: 'group', label: '현대차그룹' },
        { symbol: 'TSLA', name: '테슬라', type: 'competitor', label: '글로벌 EV 경쟁' }
      ],
      checkpoints: [
        { category: '수익성', title: '하이브리드 판매 비중 및 인센티브 추이', detail: '미국 시장 인센티브 증가 시 마진 압박 여부 점검.' }
      ],
      fallback: {
        price: 98400,
        prevClose: 97600,
        change: 800,
        changePercent: 0.82,
        marketCap: 39100000000000,
        per: 4.1,
        pbr: 0.74,
        roe: 19.2,
        eps: 24000,
        dividendYield: 6.1,
        dividendPerShare: 6000,
        high52w: 135000,
        low52w: 88200,
        volume: 1120000,
        avgVolume: 1250000,
        beta: 0.94,
        foreignRatio: 39.2,
        targetPrice: 138000
      }
    },
    {
      symbol: '035420.KS',
      code: '035420',
      name: 'NAVER',
      enName: 'Naver Corp',
      aliases: ['네이버', '검색', '플랫폼', 'ai'],
      market: 'KOSPI',
      sector: '플랫폼/인터넷',
      currency: 'KRW',
      dividendFrequency: '연배당',
      summary: '국내 1위 검색·커머스·웹툰 플랫폼. AI 브리핑과 커머스 수수료 개편 추진.',
      relations: [
        { symbol: '035720.KS', name: '카카오', type: 'competitor', label: '국내 플랫폼 경쟁사' },
        { symbol: 'GOOGL', name: '알파벳(구글)', type: 'competitor', label: '검색·AI 글로벌 경쟁' }
      ],
      checkpoints: [
        { category: '성장', title: '서치플랫폼 광고 성장률 & 네이버플러스 스토어', detail: '쿠팡·알리/테무와의 커머스 점유율 방어 여부 체크.' }
      ],
      fallback: {
        price: 204500,
        prevClose: 201000,
        change: 3500,
        changePercent: 1.74,
        marketCap: 32400000000000,
        per: 18.5,
        pbr: 1.32,
        roe: 7.5,
        eps: 11050,
        dividendYield: 0.59,
        dividendPerShare: 1205,
        high52w: 235000,
        low52w: 151100,
        volume: 920000,
        avgVolume: 870000,
        beta: 1.15,
        foreignRatio: 47.1,
        targetPrice: 255000
      }
    },
    {
      symbol: '035720.KS',
      code: '035720',
      name: '카카오',
      enName: 'Kakao Corp',
      aliases: ['kakao', '톡', '플랫폼'],
      market: 'KOSPI',
      sector: '플랫폼/인터넷',
      currency: 'KRW',
      dividendFrequency: '연배당',
      summary: '국민 메신저 카카오톡 기반 플랫폼 기업. 핵심 사업 집중 및 AI 에이전트 추진.',
      relations: [
        { symbol: '035420.KS', name: 'NAVER', type: 'competitor', label: '국내 플랫폼 경쟁사' }
      ],
      checkpoints: [
        { category: '리스크', title: '자회사 실적 부진 및 거버넌스 이슈', detail: '비핵심 계열사 정리 속도와 톡비즈 성장률 회복 확인.' }
      ],
      fallback: {
        price: 41200,
        prevClose: 41850,
        change: -650,
        changePercent: -1.55,
        marketCap: 18300000000000,
        per: 36.2,
        pbr: 1.78,
        roe: 4.9,
        eps: 1138,
        dividendYield: 0.15,
        dividendPerShare: 61,
        high52w: 61900,
        low52w: 32550,
        volume: 1950000,
        avgVolume: 1800000,
        beta: 1.32,
        foreignRatio: 28.4,
        targetPrice: 52000
      }
    },
    {
      symbol: '105560.KS',
      code: '105560',
      name: 'KB금융',
      enName: 'KB Financial',
      aliases: ['국민은행', '금융', '은행', '밸류업', '배당'],
      market: 'KOSPI',
      sector: '금융/은행',
      currency: 'KRW',
      dividendFrequency: '분기배당 (연 4회)',
      summary: '국내 리딩 금융지주이자 기업가치 제고(밸류업) 선도 고배당주.',
      relations: [
        { symbol: '055550.KS', name: '신한지주', type: 'competitor', label: '국내 금융지주 경쟁사' },
        { symbol: '017670.KS', name: 'SK텔레콤', type: 'peer', label: '국내 대표 분기배당주' }
      ],
      checkpoints: [
        { category: '핵심지표', title: 'CET1(보통주자본비율) 13% 초과분 환원', detail: '금리 인하기 순이자마진(NIM) 방어와 주주환원율 40%+ 추이.' }
      ],
      fallback: {
        price: 87600,
        prevClose: 86800,
        change: 800,
        changePercent: 0.92,
        marketCap: 34400000000000,
        per: 6.8,
        pbr: 0.59,
        roe: 8.9,
        eps: 12880,
        dividendYield: 3.65,
        dividendPerShare: 3200,
        high52w: 103900,
        low52w: 58900,
        volume: 980000,
        avgVolume: 1100000,
        beta: 0.78,
        foreignRatio: 76.2,
        targetPrice: 112000
      }
    },
    {
      symbol: '055550.KS',
      code: '055550',
      name: '신한지주',
      enName: 'Shinhan Financial',
      aliases: ['신한은행', '금융', '배당'],
      market: 'KOSPI',
      sector: '금융/은행',
      currency: 'KRW',
      dividendFrequency: '분기배당 (연 4회)',
      summary: '균형 잡힌 비은행 포트폴리오와 분기 균등배당을 실시하는 대표 금융지주.',
      relations: [
        { symbol: '105560.KS', name: 'KB금융', type: 'competitor', label: '국내 금융지주 경쟁사' }
      ],
      checkpoints: [
        { category: '주주환원', title: '자사주 매입 소각을 통한 주식수 축소', detail: '총주주환원율 40~50% 로드맵 이행 여부 점검.' }
      ],
      fallback: {
        price: 51800,
        prevClose: 51500,
        change: 300,
        changePercent: 0.58,
        marketCap: 26300000000000,
        per: 5.7,
        pbr: 0.48,
        roe: 8.6,
        eps: 9080,
        dividendYield: 4.17,
        dividendPerShare: 2160,
        high52w: 64100,
        low52w: 40500,
        volume: 1050000,
        avgVolume: 1180000,
        beta: 0.74,
        foreignRatio: 60.4,
        targetPrice: 68000
      }
    },
    {
      symbol: '373220.KS',
      code: '373220',
      name: 'LG에너지솔루션',
      enName: 'LG Energy Solution',
      aliases: ['엘지에너지솔루션', '엔솔', '배터리', '2차전지'],
      market: 'KOSPI',
      sector: '2차전지/에너지',
      currency: 'KRW',
      dividendFrequency: '무배당',
      summary: '글로벌 탑티어 전기차/ESS 배터리 제조사.',
      relations: [
        { symbol: '247540.KQ', name: '에코프로비엠', type: 'partner', label: '양극재 밸류체인' },
        { symbol: 'TSLA', name: '테슬라', type: 'partner', label: '4680 원통형 배터리 고객' }
      ],
      checkpoints: [
        { category: '정책', title: '미국 IRA AMPC 세액공제 지속 여부', detail: 'AMPC 제외 본업 영업이익 흑자 전환 및 ESS 수주 확인.' }
      ],
      fallback: {
        price: 368000,
        prevClose: 374500,
        change: -6500,
        changePercent: -1.74,
        marketCap: 86100000000000,
        per: 95.0,
        pbr: 4.1,
        roe: 4.2,
        eps: 3870,
        dividendYield: 0,
        dividendPerShare: 0,
        high52w: 448000,
        low52w: 318000,
        volume: 280000,
        avgVolume: 240000,
        beta: 1.38,
        foreignRatio: 4.8,
        targetPrice: 440000
      }
    },
    {
      symbol: '012450.KS',
      code: '012450',
      name: '한화에어로스페이스',
      enName: 'Hanwha Aerospace',
      aliases: ['한화에어로', '방산', '우주'],
      market: 'KOSPI',
      sector: '방산/우주항공',
      currency: 'KRW',
      dividendFrequency: '연배당',
      summary: 'K9 자주포·천무 등 글로벌 수주 잔고를 기반으로 급성장 중인 K-방산 대장주.',
      relations: [
        { symbol: '005930.KS', name: '삼성전자', type: 'peer', label: '코스피 수출 주도주' }
      ],
      checkpoints: [
        { category: '수주잔고', title: '유럽·중동 추가 수주 및 납품 마진', detail: '폴란드 2차 실행계약 및 루마니아/중동 수주 파이프라인 체크.' }
      ],
      fallback: {
        price: 382000,
        prevClose: 371500,
        change: 10500,
        changePercent: 2.83,
        marketCap: 17400000000000,
        per: 24.5,
        pbr: 4.8,
        roe: 21.4,
        eps: 15590,
        dividendYield: 0.47,
        dividendPerShare: 1800,
        high52w: 425000,
        low52w: 128000,
        volume: 410000,
        avgVolume: 330000,
        beta: 1.24,
        foreignRatio: 43.2,
        targetPrice: 460000
      }
    },
    {
      symbol: '207940.KS',
      code: '207940',
      name: '삼성바이오로직스',
      enName: 'Samsung Biologics',
      aliases: ['삼바', '바이오', 'cdmo'],
      market: 'KOSPI',
      sector: '바이오/헬스케어',
      currency: 'KRW',
      dividendFrequency: '무배당',
      summary: '글로벌 1위 바이오의약품 위탁생산(CDMO) 기업.',
      relations: [
        { symbol: '196170.KQ', name: '알테오젠', type: 'peer', label: '국내 바이오 대표주' }
      ],
      checkpoints: [
        { category: '증설', title: '5공장 가동 및 미국 생물보안법 반사이익', detail: '글로벌 빅파마 장기 수주 공시와 환율 수혜 확인.' }
      ],
      fallback: {
        price: 992000,
        prevClose: 985000,
        change: 7000,
        changePercent: 0.71,
        marketCap: 70600000000000,
        per: 64.0,
        pbr: 6.8,
        roe: 11.2,
        eps: 15500,
        dividendYield: 0,
        dividendPerShare: 0,
        high52w: 1120000,
        low52w: 718000,
        volume: 62000,
        avgVolume: 68000,
        beta: 0.68,
        foreignRatio: 13.5,
        targetPrice: 1220000
      }
    },
    {
      symbol: '033780.KS',
      code: '033780',
      name: 'KT&G',
      enName: 'KT&G',
      aliases: ['케이티앤지', '담배', '배당주', '고배당'],
      market: 'KOSPI',
      sector: '필수소비재',
      currency: 'KRW',
      dividendFrequency: '반기배당 (연 2회)',
      summary: '국내 대표 현금창출 고배당·자사주 소각 방어주.',
      relations: [
        { symbol: '017670.KS', name: 'SK텔레콤', type: 'peer', label: '대표 고배당 방어주' }
      ],
      checkpoints: [
        { category: '주주환원', title: '배당금 상향 + 대규모 자사주 소각', detail: '해외 궐련(CC)과 NGP(전자담배) 매출 성장률 확인.' }
      ],
      fallback: {
        price: 112500,
        prevClose: 111800,
        change: 700,
        changePercent: 0.63,
        marketCap: 14100000000000,
        per: 13.4,
        pbr: 1.48,
        roe: 11.5,
        eps: 8395,
        dividendYield: 4.8,
        dividendPerShare: 5400,
        high52w: 124000,
        low52w: 84200,
        volume: 290000,
        avgVolume: 310000,
        beta: 0.35,
        foreignRatio: 44.8,
        targetPrice: 135000
      }
    },

    // === KOSDAQ ===
    {
      symbol: '196170.KQ',
      code: '196170',
      name: '알테오젠',
      enName: 'Alteogen',
      aliases: ['바이오', '코스닥대장', '피하주사', 'sc제형'],
      market: 'KOSDAQ',
      sector: '바이오/헬스케어',
      currency: 'KRW',
      dividendFrequency: '무배당',
      summary: '정맥주사를 피하주사(SC)로 바꾸는 플랫폼(ALT-B4) 보유 코스닥 시총 1위 바이오주.',
      relations: [
        { symbol: '207940.KS', name: '삼성바이오로직스', type: 'peer', label: '국내 바이오 대형주' },
        { symbol: '028300.KQ', name: 'HLB', type: 'peer', label: '코스닥 바이오 핵심주' }
      ],
      checkpoints: [
        { category: '마일스톤', title: '머크 키트루다SC 상업화 및 추가 기술수출', detail: '로열티 유입 시점과 특허 분쟁 리스크 해제 여부 필수 점검.' },
        { category: '변동성', title: '코스닥 고밸류 바이오 특유의 급등락 주의', detail: '공매도·수급 변화 및 코스피 이전 상장 이슈 체크.' }
      ],
      fallback: {
        price: 342000,
        prevClose: 329500,
        change: 12500,
        changePercent: 3.79,
        marketCap: 18200000000000,
        per: 168.0,
        pbr: 48.2,
        roe: 18.0,
        eps: 2035,
        dividendYield: 0,
        dividendPerShare: 0,
        high52w: 455500,
        low52w: 71500,
        volume: 890000,
        avgVolume: 710000,
        beta: 1.72,
        foreignRatio: 16.4,
        targetPrice: 460000
      }
    },
    {
      symbol: '247540.KQ',
      code: '247540',
      name: '에코프로비엠',
      enName: 'EcoPro BM',
      aliases: ['에코프로', '양극재', '2차전지', '배터리'],
      market: 'KOSDAQ',
      sector: '2차전지/에너지',
      currency: 'KRW',
      dividendFrequency: '연배당(소액)',
      summary: '하이니켈 양극재 선도 기업. 코스닥 대표 2차전지 소재주.',
      relations: [
        { symbol: '086520.KQ', name: '에코프로', type: 'group', label: '지주사' },
        { symbol: '373220.KS', name: 'LG에너지솔루션', type: 'partner', label: '배터리 셀 밸류체인' },
        { symbol: 'TSLA', name: '테슬라', type: 'peer', label: '글로벌 EV 수요 연동' }
      ],
      checkpoints: [
        { category: '리스크', title: '리튬 판가 하락 및 EV 캐즘(수요 둔화)', detail: '양극재 출하량 반등과 적자 탈출 시점을 분기 실적에서 반드시 확인.' },
        { category: '이벤트', title: '코스피 이전 상장 진행 현황', detail: '이전 상장 시 패시브 수급 변화 체크.' }
      ],
      fallback: {
        price: 124500,
        prevClose: 129800,
        change: -5300,
        changePercent: -4.08,
        marketCap: 12180000000000,
        per: -42.0,
        pbr: 7.4,
        roe: -8.2,
        eps: -2960,
        dividendYield: 0.1,
        dividendPerShare: 125,
        high52w: 315000,
        low52w: 112000,
        volume: 1150000,
        avgVolume: 760000,
        beta: 1.92,
        foreignRatio: 11.2,
        targetPrice: 145000
      }
    },
    {
      symbol: '086520.KQ',
      code: '086520',
      name: '에코프로',
      enName: 'EcoPro',
      aliases: ['2차전지', '코스닥'],
      market: 'KOSDAQ',
      sector: '2차전지/에너지',
      currency: 'KRW',
      dividendFrequency: '연배당(소액)',
      summary: '에코프로비엠·에코프로머티 등을 보유한 2차전지 소재 지주사.',
      relations: [
        { symbol: '247540.KQ', name: '에코프로비엠', type: 'group', label: '핵심 자회사' }
      ],
      checkpoints: [
        { category: '리스크', title: '개인 수급 쏠림 및 높은 변동성', detail: '자회사 실적 턴어라운드 전까지 고변동성 주의.' }
      ],
      fallback: {
        price: 68200,
        prevClose: 70500,
        change: -2300,
        changePercent: -3.26,
        marketCap: 9080000000000,
        per: -35.0,
        pbr: 4.9,
        roe: -6.5,
        eps: -1948,
        dividendYield: 0.15,
        dividendPerShare: 100,
        high52w: 138000,
        low52w: 61500,
        volume: 1420000,
        avgVolume: 980000,
        beta: 2.05,
        foreignRatio: 21.3,
        targetPrice: 78000
      }
    },
    {
      symbol: '028300.KQ',
      code: '028300',
      name: 'HLB',
      enName: 'HLB Inc',
      aliases: ['에이치엘비', '리보세라닙', '바이오'],
      market: 'KOSDAQ',
      sector: '바이오/헬스케어',
      currency: 'KRW',
      dividendFrequency: '무배당',
      summary: '간암 신약 리보세라닙 미국 FDA 승인을 추진 중인 코스닥 바이오 대표주.',
      relations: [
        { symbol: '196170.KQ', name: '알테오젠', type: 'peer', label: '코스닥 바이오 대형주' }
      ],
      checkpoints: [
        { category: '핵심이벤트', title: 'FDA 신약 승인(PDUFA) 일정 및 CMC 실사', detail: '바이너리 이벤트 성격이 매우 강하므로 비중 관리 필수.' }
      ],
      fallback: {
        price: 76400,
        prevClose: 74100,
        change: 2300,
        changePercent: 3.1,
        marketCap: 10020000000000,
        per: -58.0,
        pbr: 14.5,
        roe: -14.2,
        eps: -1317,
        dividendYield: 0,
        dividendPerShare: 0,
        high52w: 129000,
        low52w: 44600,
        volume: 1680000,
        avgVolume: 1250000,
        beta: 1.88,
        foreignRatio: 22.1,
        targetPrice: 105000
      }
    },
    {
      symbol: '058470.KQ',
      code: '058470',
      name: '리노공업',
      enName: 'Leeno Industrial',
      aliases: ['반도체소부장', '리노핀', '테스트소켓'],
      market: 'KOSDAQ',
      sector: '반도체/IT',
      currency: 'KRW',
      dividendFrequency: '연배당',
      summary: '온디바이스 AI·모바일 AP 테스트 소켓 세계 1위, 영업이익률 40%대 초우량 소부장.',
      relations: [
        { symbol: '005930.KS', name: '삼성전자', type: 'partner', label: '반도체 테스트 생태계' },
        { symbol: 'NVDA', name: '엔비디아', type: 'peer', label: 'AI 칩 고사양화 수혜' }
      ],
      checkpoints: [
        { category: '수익성', title: '40%대 압도적 영업이익률 & 무차입 경영', detail: '온디바이스 AI 칩 핀수 증가에 따른 ASP 상승 추적.' }
      ],
      fallback: {
        price: 208500,
        prevClose: 204000,
        change: 4500,
        changePercent: 2.21,
        marketCap: 3180000000000,
        per: 25.4,
        pbr: 5.2,
        roe: 21.8,
        eps: 8208,
        dividendYield: 1.44,
        dividendPerShare: 3000,
        high52w: 287500,
        low52w: 162000,
        volume: 95000,
        avgVolume: 88000,
        beta: 1.18,
        foreignRatio: 35.4,
        targetPrice: 255000
      }
    },
    {
      symbol: '277810.KQ',
      code: '277810',
      name: '레인보우로보틱스',
      enName: 'Rainbow Robotics',
      aliases: ['로봇', '협동로봇', '삼성로봇'],
      market: 'KOSDAQ',
      sector: '로봇/AI',
      currency: 'KRW',
      dividendFrequency: '무배당',
      summary: '삼성전자가 최대주주로 올라선 국내 대표 협동로봇·휴머노이드 기업.',
      relations: [
        { symbol: '005930.KS', name: '삼성전자', type: 'group', label: '최대주주 및 휴머노이드 협력' },
        { symbol: 'TSLA', name: '테슬라', type: 'peer', label: '휴머노이드 로봇 테마' }
      ],
      checkpoints: [
        { category: '밸류에이션', title: '실적 대비 높은 기대감 반영', detail: '삼성향 실제 매출 발생 시점과 휴머노이드 상용화 일정 점검.' }
      ],
      fallback: {
        price: 248000,
        prevClose: 235000,
        change: 13000,
        changePercent: 5.53,
        marketCap: 4810000000000,
        per: 210.0,
        pbr: 32.5,
        roe: 2.1,
        eps: 1180,
        dividendYield: 0,
        dividendPerShare: 0,
        high52w: 295000,
        low52w: 112000,
        volume: 920000,
        avgVolume: 510000,
        beta: 1.85,
        foreignRatio: 6.4,
        targetPrice: 270000
      }
    },

    // === US STOCKS ===
    {
      symbol: 'NVDA',
      code: 'NVDA',
      name: '엔비디아',
      enName: 'NVIDIA Corp',
      aliases: ['nvidia', 'ai', 'gpu', '미국반도체'],
      market: 'US',
      sector: '반도체/IT',
      currency: 'USD',
      dividendFrequency: '분기배당 (소액)',
      summary: '글로벌 AI 가속기(GPU) 및 CUDA 생태계를 독점하는 AI 시대의 최상위 포식자.',
      relations: [
        { symbol: '000660.KS', name: 'SK하이닉스', type: 'partner', label: 'HBM 메모리 핵심 공급사' },
        { symbol: '017670.KS', name: 'SK텔레콤', type: 'partner', label: '소버린 AI 데이터센터 협력' },
        { symbol: 'MSFT', name: '마이크로소프트', type: 'partner', label: 'AI 클라우드 핵심 고객' },
        { symbol: 'AAPL', name: '애플', type: 'peer', label: '글로벌 시총 1위 경쟁' }
      ],
      checkpoints: [
        { category: '핵심지표', title: '데이터센터 매출 성장률 & 매출총이익률(GPM 70%+)', detail: '차세대 아키텍처(Blackwell/Rubin) 양산 수율과 마진 방어가 핵심.' },
        { category: '리스크', title: '빅테크 자체 ASIC 칩 확대 & 중국 수출 규제', detail: '구글 TPU·아마존 Trainium 등 자체칩 비중 변화 추적.' }
      ],
      fallback: {
        price: 139.4,
        prevClose: 135.8,
        change: 3.6,
        changePercent: 2.65,
        marketCap: 3410000000000,
        per: 48.2,
        pbr: 44.5,
        roe: 115.0,
        eps: 2.89,
        dividendYield: 0.03,
        dividendPerShare: 0.04,
        high52w: 152.89,
        low52w: 75.6,
        volume: 215000000,
        avgVolume: 195000000,
        beta: 1.66,
        foreignRatio: null,
        targetPrice: 175.0
      }
    },
    {
      symbol: 'AAPL',
      code: 'AAPL',
      name: '애플',
      enName: 'Apple Inc',
      aliases: ['apple', '아이폰', '빅테크'],
      market: 'US',
      sector: '반도체/IT',
      currency: 'USD',
      dividendFrequency: '분기배당 (연 4회)',
      summary: '22억 대 활성 기기 생태계와 막강한 서비스 마진·자사주 매입을 자랑하는 초거대 고래.',
      relations: [
        { symbol: '005930.KS', name: '삼성전자', type: 'competitor', label: '스마트폰 경쟁 및 부품 공급' },
        { symbol: 'MSFT', name: '마이크로소프트', type: 'peer', label: '미국 빅테크 시총 최상위' }
      ],
      checkpoints: [
        { category: '성장', title: '서비스 매출 비중 확대 & Apple Intelligence 교체 수요', detail: '아이폰 중국 판매량 둔화를 고마진 서비스 매출이 상쇄하는지 확인.' },
        { category: '주주환원', title: '연 900억~1,000억 달러 규모 자사주 매입', detail: '강력한 현금흐름이 주가 하방을 방어.' }
      ],
      fallback: {
        price: 248.2,
        prevClose: 246.5,
        change: 1.7,
        changePercent: 0.69,
        marketCap: 3750000000000,
        per: 34.8,
        pbr: 54.0,
        roe: 147.0,
        eps: 7.13,
        dividendYield: 0.41,
        dividendPerShare: 1.0,
        high52w: 260.1,
        low52w: 164.08,
        volume: 42000000,
        avgVolume: 46000000,
        beta: 1.12,
        foreignRatio: null,
        targetPrice: 265.0
      }
    },
    {
      symbol: 'MSFT',
      code: 'MSFT',
      name: '마이크로소프트',
      enName: 'Microsoft Corp',
      aliases: ['마소', 'microsoft', '클라우드', 'ai', '오픈ai'],
      market: 'US',
      sector: '플랫폼/인터넷',
      currency: 'USD',
      dividendFrequency: '분기배당 (연 4회)',
      summary: 'Azure 클라우드 + Office 365 Copilot + OpenAI 파트너십을 보유한 엔터프라이즈 AI 제왕.',
      relations: [
        { symbol: 'NVDA', name: '엔비디아', type: 'partner', label: 'AI 데이터센터 핵심 파트너' },
        { symbol: '030200.KS', name: 'KT', type: 'partner', label: '한국 AI/클라우드 협력' },
        { symbol: 'GOOGL', name: '알파벳(구글)', type: 'competitor', label: '클라우드/AI 경쟁' }
      ],
      checkpoints: [
        { category: '핵심지표', title: 'Azure 성장률 중 AI 기여도(%)', detail: '막대한 AI CAPEX가 실제 클라우드·코파일럿 수익으로 전환되는 속도.' }
      ],
      fallback: {
        price: 438.5,
        prevClose: 434.2,
        change: 4.3,
        changePercent: 0.99,
        marketCap: 3260000000000,
        per: 33.4,
        pbr: 11.8,
        roe: 36.2,
        eps: 13.12,
        dividendYield: 0.76,
        dividendPerShare: 3.32,
        high52w: 468.35,
        low52w: 385.58,
        volume: 19500000,
        avgVolume: 21000000,
        beta: 0.92,
        foreignRatio: null,
        targetPrice: 505.0
      }
    },
    {
      symbol: 'TSLA',
      code: 'TSLA',
      name: '테슬라',
      enName: 'Tesla Inc',
      aliases: ['tesla', '전기차', '자율주행', '일론머스크', '로보택시'],
      market: 'US',
      sector: '자동차/모빌리티',
      currency: 'USD',
      dividendFrequency: '무배당',
      summary: '전기차·에너지저장(ESS)·FSD 자율주행·옵티머스 로봇을 아우르는 초고변동성 혁신주.',
      relations: [
        { symbol: '005380.KS', name: '현대차', type: 'competitor', label: '글로벌 EV 경쟁' },
        { symbol: '373220.KS', name: 'LG에너지솔루션', type: 'partner', label: '배터리 공급 파트너' },
        { symbol: '277810.KQ', name: '레인보우로보틱스', type: 'peer', label: '휴머노이드 로봇 테마' }
      ],
      checkpoints: [
        { category: '촉매', title: 'FSD(완전자율주행) 규제 승인 & 로보택시 상용화', detail: '자동차 판매 마진보다 AI/자율주행/ESS 성장 스토리에 주가가 민감.' },
        { category: '리스크', title: '극심한 변동성(Beta 2.0+) 및 높은 PER', detail: '실적 발표·인도량 발표마다 ±10% 급등락 유의.' }
      ],
      fallback: {
        price: 388.2,
        prevClose: 374.5,
        change: 13.7,
        changePercent: 3.66,
        marketCap: 1245000000000,
        per: 104.5,
        pbr: 17.8,
        roe: 18.4,
        eps: 3.71,
        dividendYield: 0,
        dividendPerShare: 0,
        high52w: 488.54,
        low52w: 138.8,
        volume: 92000000,
        avgVolume: 78000000,
        beta: 2.15,
        foreignRatio: null,
        targetPrice: 360.0
      }
    },
    {
      symbol: 'GOOGL',
      code: 'GOOGL',
      name: '알파벳(구글)',
      enName: 'Alphabet Inc',
      aliases: ['구글', 'google', 'alphabet', '유튜브', 'ai'],
      market: 'US',
      sector: '플랫폼/인터넷',
      currency: 'USD',
      dividendFrequency: '분기배당 (연 4회)',
      summary: '검색·유튜브·구글클라우드·제미나이 AI·웨이모 자율주행을 보유한 합리적 밸류 빅테크.',
      relations: [
        { symbol: 'MSFT', name: '마이크로소프트', type: 'competitor', label: 'AI/클라우드 경쟁' },
        { symbol: '035420.KS', name: 'NAVER', type: 'competitor', label: '검색/플랫폼 경쟁' }
      ],
      checkpoints: [
        { category: '밸류에이션', title: '빅테크 중 가장 합리적인 PER 구간', detail: '반독점 소송 이슈와 AI 검색 수익화 추이를 병행 점검.' }
      ],
      fallback: {
        price: 191.4,
        prevClose: 189.2,
        change: 2.2,
        changePercent: 1.16,
        marketCap: 2350000000000,
        per: 23.8,
        pbr: 7.4,
        roe: 32.1,
        eps: 8.04,
        dividendYield: 0.42,
        dividendPerShare: 0.8,
        high52w: 201.42,
        low52w: 130.67,
        volume: 24500000,
        avgVolume: 26000000,
        beta: 1.04,
        foreignRatio: null,
        targetPrice: 220.0
      }
    },
    {
      symbol: 'SCHD',
      code: 'SCHD',
      name: 'SCHD (미국배당다우존스)',
      enName: 'Schwab US Dividend Equity ETF',
      aliases: ['슈드', '미국배당', '배당etf', '고배당'],
      market: 'US',
      sector: '배당/ETF',
      currency: 'USD',
      dividendFrequency: '분기배당 (연 4회)',
      summary: '10년 이상 배당을 늘려온 미국 우량 배당성장주 100종목에 분산 투자하는 국민 배당 ETF.',
      relations: [
        { symbol: '017670.KS', name: 'SK텔레콤', type: 'peer', label: '고배당 현금흐름 포트폴리오 궁합' },
        { symbol: 'O', name: '리얼티인컴', type: 'peer', label: '미국 대표 배당 자산' }
      ],
      checkpoints: [
        { category: '배당성장', title: '연평균 약 10~11% 배당성장률 + 낮은 보수(0.06%)', detail: '매년 3월 정기 리밸런싱 종목 교체 및 분기 배당금 증가 추이 확인.' }
      ],
      fallback: {
        price: 28.45,
        prevClose: 28.31,
        change: 0.14,
        changePercent: 0.49,
        marketCap: 66000000000,
        per: 15.8,
        pbr: 2.8,
        roe: 19.0,
        eps: 1.8,
        dividendYield: 3.62,
        dividendPerShare: 1.03,
        high52w: 29.72,
        low52w: 24.42,
        volume: 9800000,
        avgVolume: 10200000,
        beta: 0.62,
        foreignRatio: null,
        targetPrice: 31.5
      }
    },
    {
      symbol: 'O',
      code: 'O',
      name: '리얼티인컴',
      enName: 'Realty Income Corp',
      aliases: ['realty income', '월배당', '리츠', 'reit'],
      market: 'US',
      sector: '부동산/리츠',
      currency: 'USD',
      dividendFrequency: '월배당 (연 12회)',
      summary: '매달 배당금이 들어오는 미국 대표 상업용 리츠(Monthly Dividend Company).',
      relations: [
        { symbol: 'SCHD', name: 'SCHD (미국배당다우존스)', type: 'peer', label: '미국 배당 포트폴리오' },
        { symbol: '017670.KS', name: 'SK텔레콤', type: 'peer', label: '고배당 현금흐름 자산' }
      ],
      checkpoints: [
        { category: '금리민감도', title: '미국 10년물 국채금리 방향과 AFFO 성장', detail: '금리 인하 국면에서 리츠 밸류에이션 회복 탄력이 큼.' }
      ],
      fallback: {
        price: 54.8,
        prevClose: 54.45,
        change: 0.35,
        changePercent: 0.64,
        marketCap: 47800000000,
        per: 42.0,
        pbr: 1.24,
        roe: 3.1,
        eps: 1.3,
        dividendYield: 5.77,
        dividendPerShare: 3.16,
        high52w: 64.88,
        low52w: 50.71,
        volume: 5100000,
        avgVolume: 5400000,
        beta: 0.58,
        foreignRatio: null,
        targetPrice: 63.0
      }
    },
    {
      symbol: 'PLTR',
      code: 'PLTR',
      name: '팔란티어',
      enName: 'Palantir Technologies',
      aliases: ['palantir', '국방ai', 'ai소프트웨어'],
      market: 'US',
      sector: '로봇/AI',
      currency: 'USD',
      dividendFrequency: '무배당',
      summary: '국방·민간 엔터프라이즈 AI 플랫폼(AIP)으로 폭발적 성장을 기록 중인 AI 소프트웨어 강자.',
      relations: [
        { symbol: 'NVDA', name: '엔비디아', type: 'peer', label: 'AI 인프라-소프트웨어' },
        { symbol: 'MSFT', name: '마이크로소프트', type: 'partner', label: '국방 클라우드 협력' }
      ],
      checkpoints: [
        { category: '밸류에이션', title: '초고밸류 PER vs 미국 상업 부문(US Commercial) 성장률', detail: '고성장 유지 시 정당화되나 실적 미세 둔화 시 큰 조정 주의.' }
      ],
      fallback: {
        price: 78.4,
        prevClose: 74.9,
        change: 3.5,
        changePercent: 4.67,
        marketCap: 178000000000,
        per: 195.0,
        pbr: 38.4,
        roe: 12.8,
        eps: 0.4,
        dividendYield: 0,
        dividendPerShare: 0,
        high52w: 84.8,
        low52w: 15.66,
        volume: 88000000,
        avgVolume: 72000000,
        beta: 2.25,
        foreignRatio: null,
        targetPrice: 70.0
      }
    }
  ];

  function findCatalogStock(query) {
    if (!query) return null;
    const q = query.trim().toUpperCase();
    const qClean = q.replace(/\.(KS|KQ)$/i, '');
    return (
      STOCK_CATALOG.find(
        (s) =>
          s.symbol.toUpperCase() === q ||
          s.code.toUpperCase() === qClean ||
          s.name.toUpperCase() === q
      ) || null
    );
  }

  function searchCatalog(query) {
    if (!query || !query.trim()) {
      return STOCK_CATALOG.slice(0, 14);
    }
    const q = query.trim().toLowerCase();
    return STOCK_CATALOG.filter((s) => {
      const hay = [
        s.symbol,
        s.code,
        s.name,
        s.enName,
        s.market,
        s.sector,
        ...(s.aliases || [])
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    }).slice(0, 14);
  }

  function generateFallbackHistory(stock, days = 180) {
    const fb = stock.fallback;
    const endPrice = fb.price;
    const low = fb.low52w || endPrice * 0.78;
    const high = fb.high52w || endPrice * 1.18;
    const beta = fb.beta || 1.0;

    let seed = 0;
    for (let i = 0; i < stock.symbol.length; i++) {
      seed = (seed * 31 + stock.symbol.charCodeAt(i)) % 100000;
    }
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const points = [];
    const now = new Date();
    let price = Math.max(low * 1.03, Math.min(high * 0.97, endPrice * (0.9 + rand() * 0.2)));

    for (let i = days; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      if (d.getDay() === 0 || d.getDay() === 6) continue;

      if (i === 0) {
        price = endPrice;
      } else {
        const progress = 1 - i / days;
        const pull = (endPrice - price) * (0.04 + progress * 0.08);
        const shock = (rand() - 0.49) * endPrice * 0.018 * Math.min(beta, 1.8);
        price = Math.max(low * 0.98, Math.min(high * 1.01, price + pull + shock));
      }

      const rounded =
        stock.currency === 'KRW' ? Math.round(price / 50) * 50 : Number(price.toFixed(2));
      points.push({
        date: d.toISOString().slice(0, 10),
        close: rounded,
        volume: Math.round((fb.avgVolume || 500000) * (0.65 + rand() * 0.85))
      });
    }
    return points;
  }

  function buildOfflineSnapshot(catalogItem) {
    const fb = catalogItem.fallback;
    const defaultNews = catalogItem.fallbackNews || [
      {
        title: `${catalogItem.name}(${catalogItem.code}) 기업 실적·밸류에이션 및 투자 체크포인트 확인`,
        source: catalogItem.market === 'US' ? 'Yahoo Finance' : '네이버 금융',
        date: '바로가기',
        url:
          catalogItem.market === 'US'
            ? `https://finance.yahoo.com/quote/${encodeURIComponent(catalogItem.symbol)}`
            : `https://finance.naver.com/item/main.naver?code=${catalogItem.code}`
      }
    ];
    return {
      symbol: catalogItem.symbol,
      code: catalogItem.code,
      name: catalogItem.name,
      enName: catalogItem.enName,
      market: catalogItem.market,
      sector: catalogItem.sector,
      currency: catalogItem.currency,
      dividendFrequency: catalogItem.dividendFrequency,
      summary: catalogItem.summary,
      relations: catalogItem.relations || [],
      checkpoints: catalogItem.checkpoints || [],
      ...fb,
      history: generateFallbackHistory(catalogItem, 240),
      news: defaultNews,
      dataSource: 'snapshot',
      updatedAt: new Date().toISOString()
    };
  }

  return {
    STOCK_CATALOG,
    findCatalogStock,
    searchCatalog,
    generateFallbackHistory,
    buildOfflineSnapshot
  };
});
