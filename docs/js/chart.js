// 인터랙티브 주가 + 20일 이동평균선 Canvas 차트
(function (root) {
  function drawStockChart(canvas, history, options = {}) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const currency = options.currency || 'KRW';
    const lineColor = options.color || '#38bdf8';
    const rangeDays = options.rangeDays || 90;

    const fullData = Array.isArray(history) ? history : [];
    const sliceCount = Math.min(fullData.length, rangeDays);
    const data = fullData.slice(-sliceCount);

    const rect = canvas.parentElement.getBoundingClientRect();
    const w = Math.max(260, rect.width || 460);
    const h = 195;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    if (data.length < 2) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';
      ctx.font = '13px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('차트 데이터를 불러오는 중입니다...', w / 2, h / 2);
      return;
    }

    // 20일 이동평균선 계산
    const ma20 = data.map((_, idx) => {
      const start = Math.max(0, idx - 19);
      const sub = data.slice(start, idx + 1);
      return sub.reduce((acc, p) => acc + p.close, 0) / sub.length;
    });

    const prices = data.map((d) => d.close);
    const minP = Math.min(...prices) * 0.985;
    const maxP = Math.max(...prices) * 1.015;
    const span = maxP - minP || 1;

    const pad = { top: 18, right: 14, bottom: 26, left: 64 };
    const cw = w - pad.left - pad.right;
    const ch = h - pad.top - pad.bottom;

    const getX = (i) => pad.left + (i / (data.length - 1)) * cw;
    const getY = (p) => pad.top + ch - ((p - minP) / span) * ch;

    const fmt = (val) =>
      currency === 'KRW'
        ? Math.round(val).toLocaleString('ko-KR')
        : `$${Number(val).toFixed(2)}`;

    function render(hoverIndex = -1) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // 수평 그리드 + Y축 라벨
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      ctx.font = '11px -apple-system, sans-serif';
      ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
      ctx.textAlign = 'right';

      for (let i = 0; i <= 3; i++) {
        const y = pad.top + (ch / 3) * i;
        const val = maxP - (span / 3) * i;
        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(w - pad.right, y);
        ctx.stroke();
        ctx.fillText(fmt(val), pad.left - 8, y + 4);
      }

      // 영역 그라데이션
      const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + ch);
      grad.addColorStop(0, lineColor + '55');
      grad.addColorStop(1, lineColor + '00');

      ctx.beginPath();
      data.forEach((p, i) => {
        const x = getX(i);
        const y = getY(p.close);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.lineTo(getX(data.length - 1), pad.top + ch);
      ctx.lineTo(getX(0), pad.top + ch);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // 주가 선
      ctx.beginPath();
      data.forEach((p, i) => {
        const x = getX(i);
        const y = getY(p.close);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // 20일 이동평균선 (금색 점선)
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ma20.forEach((val, i) => {
        const x = getX(i);
        const y = getY(val);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.8)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();

      // X축 시작/끝 날짜
      ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
      ctx.font = '10.5px -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(data[0].date, pad.left, h - 7);
      ctx.textAlign = 'right';
      ctx.fillText(data[data.length - 1].date, w - pad.right, h - 7);

      // 호버 크로스헤어
      if (hoverIndex >= 0 && hoverIndex < data.length) {
        const pt = data[hoverIndex];
        const hx = getX(hoverIndex);
        const hy = getY(pt.close);

        ctx.save();
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(hx, pad.top);
        ctx.lineTo(hx, pad.top + ch);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(hx, hy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = lineColor;
        ctx.lineWidth = 2;
        ctx.stroke();

        const tip = `${pt.date} · ${fmt(pt.close)}`;
        ctx.font = '600 11px -apple-system, sans-serif';
        const tw = ctx.measureText(tip).width + 16;
        const tx = Math.min(w - tw - 8, Math.max(pad.left, hx - tw / 2));
        const ty = Math.max(4, hy - 28);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.beginPath();
        ctx.roundRect(tx, ty, tw, 22, 6);
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.fillText(tip, tx + tw / 2, ty + 14.5);
        ctx.restore();
      }
    }

    render(-1);

    canvas.onmousemove = (e) => {
      const r = canvas.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const ratio = (mx - pad.left) / cw;
      const idx = Math.round(ratio * (data.length - 1));
      if (idx >= 0 && idx < data.length) render(idx);
    };
    canvas.onmouseleave = () => render(-1);
  }

  root.StockChart = { drawStockChart };
})(window);
