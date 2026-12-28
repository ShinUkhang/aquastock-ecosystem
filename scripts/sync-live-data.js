#!/usr/bin/env node
// 네이버 금융 실시간 시세 · 증권사 리포트 · 수급 · 유튜브 · 뉴스 · DART 공시를
// GitHub Pages 정적 사이트(docs/data/live-snapshot.json)에 자동 동기화하는 스크립트

const fs = require('fs');
const path = require('path');
const { STOCK_CATALOG } = require('../docs/js/catalog-data.js');
const { getMarketSummary, getStockData, getStockIntel } = require('../server.js');

const OUT_PATH = path.join(__dirname, '..', 'docs', 'data', 'live-snapshot.json');

async function run() {
  console.log('🔄 네이버 금융 오늘 실시간 데이터 전체 동기화 시작...');
  const marketSummary = await getMarketSummary(true);
  console.log(
    '📊 시장지수:',
    (marketSummary.items || []).map((i) => `${i.label} ${i.price} (${i.changePercent}%)`).join(' | ')
  );

  const stocks = {};
  const intel = {};
  const batchSize = 4;

  for (let i = 0; i < STOCK_CATALOG.length; i += batchSize) {
    const batch = STOCK_CATALOG.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (item) => {
        try {
          const [sData, iData] = await Promise.all([
            getStockData(item.symbol, true),
            getStockIntel(item.symbol, item.name, item.market, true)
          ]);
          if (sData) {
            stocks[item.symbol] = sData;
            console.log(
              `  ✓ ${item.name.padEnd(10)} (${item.symbol}): ${sData.price} (${sData.changePercent}%) [${sData.dataSource}]`
            );
          }
          if (iData) {
            intel[item.symbol] = iData;
          }
        } catch (err) {
          console.error(`  ✗ ${item.symbol} 실패:`, err.message);
        }
      })
    );
  }

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  const payload = {
    syncedAt: new Date().toISOString(),
    syncedAtKst: new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }),
    source: '네이버 금융 · 증권사 리포트 · DART · 유튜브 실시간 동기화',
    marketSummary,
    stocks,
    intel
  };

  fs.writeFileSync(OUT_PATH, JSON.stringify(payload), 'utf8');
  console.log(
    `\n✅ 동기화 완료! ${Object.keys(stocks).length}개 종목 저장 -> ${OUT_PATH} (${(
      fs.statSync(OUT_PATH).size / 1024
    ).toFixed(1)} KB)`
  );
}

run().catch((err) => {
  console.error('❌ 동기화 오류:', err);
  process.exit(1);
});
