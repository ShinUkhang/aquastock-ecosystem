// 60fps 고해상도 HTML5 Canvas 주식 해양 생태계 수족관 렌더러
(function (root) {
  class StockAquarium {
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.onSelect = options.onSelect || (() => {});
      this.onHover = options.onHover || (() => {});

      this.fishList = [];
      this.bubbles = [];
      this.ripples = [];
      this.plankton = [];
      this.seaweeds = [];

      this.selectedSymbol = null;
      this.hoveredSymbol = null;
      this.showRelations = true;
      this.marketFilter = 'ALL';

      this.width = 900;
      this.height = 520;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.time = 0;
      this.rafId = null;

      this.initEnvironment();
      this.bindEvents();
      this.resize();
      this.start();
    }

    initEnvironment() {
      // 배경 해초
      this.seaweeds = [];
      for (let i = 0; i < 16; i++) {
        this.seaweeds.push({
          xRatio: 0.04 + (i / 15) * 0.92 + (Math.random() - 0.5) * 0.03,
          height: 45 + Math.random() * 65,
          phase: Math.random() * Math.PI * 2,
          color: i % 3 === 0 ? 'rgba(16, 185, 129, 0.25)' : 'rgba(6, 182, 212, 0.2)'
        });
      }
      // 배경 기포
      this.bubbles = [];
      for (let i = 0; i < 34; i++) {
        this.bubbles.push({
          x: Math.random() * 1000,
          y: Math.random() * 600,
          r: 1.5 + Math.random() * 3.8,
          speed: 0.25 + Math.random() * 0.6,
          wobble: Math.random() * Math.PI * 2,
          gold: false
        });
      }
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.width = Math.max(320, rect.width);
      this.height = Math.max(380, rect.height);
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(this.width * this.dpr);
      this.canvas.height = Math.round(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // 기존 물고기 위치 경계 보정
      for (const f of this.fishList) {
        f.x = Math.max(60, Math.min(this.width - 60, f.x));
        f.targetY = this.depthToY(f.analysis.depth.depthY, f.seed);
        f.y = Math.max(52, Math.min(this.height - 62, f.y));
      }
    }

    depthToY(depthRatio, seed) {
      const topPad = 62;
      const bottomPad = 76;
      const usable = this.height - topPad - bottomPad;
      const jitter = ((seed % 100) / 100 - 0.5) * 0.11;
      const clamped = Math.max(0.08, Math.min(0.92, depthRatio + jitter));
      return topPad + usable * clamped;
    }

    setOptions({ showRelations, marketFilter }) {
      if (typeof showRelations === 'boolean') this.showRelations = showRelations;
      if (marketFilter) this.marketFilter = marketFilter;
    }

    setSelected(symbol) {
      this.selectedSymbol = symbol;
    }

    syncStocks(items, newlyAddedSymbol = null) {
      const existingMap = new Map(this.fishList.map((f) => [f.stock.symbol, f]));
      const next = [];

      items.forEach((entry, idx) => {
        const { stock, analysis } = entry;
        const prev = existingMap.get(stock.symbol);
        let seed = 0;
        for (let i = 0; i < stock.symbol.length; i++) {
          seed = (seed * 37 + stock.symbol.charCodeAt(i)) % 997;
        }
        const targetY = this.depthToY(analysis.depth.depthY, seed);

        if (prev) {
          prev.stock = stock;
          prev.analysis = analysis;
          prev.targetY = targetY;
          next.push(prev);
        } else {
          const isNew = stock.symbol === newlyAddedSymbol;
          const x = isNew
            ? this.width * (0.28 + Math.random() * 0.44)
            : 90 + ((idx * 173 + seed * 7) % Math.max(200, this.width - 180));
          const y = isNew ? 36 : targetY;
          const dir = (seed % 2 === 0 ? 1 : -1);
          const fish = {
            stock,
            analysis,
            seed,
            x,
            y,
            targetY,
            vx: dir * (0.45 + analysis.swimSpeed * 0.52),
            vy: isNew ? 2.4 : 0,
            facing: dir,
            phase: Math.random() * Math.PI * 2,
            scale: isNew ? 0.25 : 1,
            pearlTimer: Math.random() * 140
          };
          next.push(fish);

          if (isNew) {
            this.spawnSplash(x, 42, analysis.palette.body);
          }
        }
      });

      this.fishList = next;
    }

    spawnSplash(x, y, color = '#38bdf8') {
      this.ripples.push({ x, y, r: 8, maxR: 85, alpha: 0.9, color });
      for (let i = 0; i < 12; i++) {
        this.bubbles.push({
          x: x + (Math.random() - 0.5) * 44,
          y: y + Math.random() * 24,
          r: 2 + Math.random() * 4.5,
          speed: 0.7 + Math.random() * 1.1,
          wobble: Math.random() * Math.PI * 2,
          gold: i % 3 === 0,
          temp: true
        });
      }
    }

    getVisibleFish() {
      if (this.marketFilter === 'ALL') return this.fishList;
      return this.fishList.filter((f) => f.stock.market === this.marketFilter);
    }

    bindEvents() {
      window.addEventListener('resize', () => this.resize());

      this.canvas.addEventListener('mousemove', (e) => {
        const pos = this.getPointerPos(e);
        const hit = this.hitTest(pos.x, pos.y);
        const nextHover = hit ? hit.stock.symbol : null;
        this.canvas.style.cursor = hit ? 'pointer' : 'crosshair';

        if (nextHover !== this.hoveredSymbol) {
          this.hoveredSymbol = nextHover;
          this.onHover(hit ? { stock: hit.stock, analysis: hit.analysis, x: pos.x, y: pos.y } : null);
        } else if (hit) {
          this.onHover({ stock: hit.stock, analysis: hit.analysis, x: pos.x, y: pos.y });
        }
      });

      this.canvas.addEventListener('mouseleave', () => {
        this.hoveredSymbol = null;
        this.onHover(null);
      });

      this.canvas.addEventListener('click', (e) => {
        const pos = this.getPointerPos(e);
        const hit = this.hitTest(pos.x, pos.y);
        if (hit) {
          this.selectedSymbol = hit.stock.symbol;
          this.ripples.push({
            x: hit.x,
            y: hit.y,
            r: 12,
            maxR: 72,
            alpha: 0.85,
            color: hit.analysis.palette.body
          });
          this.onSelect(hit.stock.symbol);
        } else {
          // 빈 물 클릭 -> 먹이(플랑크톤) 떨어뜨리기!
          this.ripples.push({ x: pos.x, y: pos.y, r: 5, maxR: 46, alpha: 0.65, color: '#67e8f9' });
          for (let i = 0; i < 4; i++) {
            this.plankton.push({
              x: pos.x + (Math.random() - 0.5) * 26,
              y: pos.y + (Math.random() - 0.5) * 14,
              life: 240
            });
          }
        }
      });
    }

    getPointerPos(e) {
      const rect = this.canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    hitTest(x, y) {
      const visible = this.getVisibleFish();
      for (let i = visible.length - 1; i >= 0; i--) {
        const f = visible[i];
        const rx = 38 * f.analysis.size;
        const ry = 26 * f.analysis.size;
        const dx = (x - f.x) / rx;
        const dy = (y - f.y) / ry;
        if (dx * dx + dy * dy <= 1.25) return f;
      }
      return null;
    }

    start() {
      const tick = () => {
        this.time += 0.016;
        this.update();
        this.render();
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    update() {
      const visible = this.getVisibleFish();

      // 물고기 유영 물리
      for (const f of visible) {
        if (f.scale < 1) f.scale = Math.min(1, f.scale + 0.06);

        const isFocused = f.stock.symbol === this.hoveredSymbol;
        const speedMult = isFocused ? 0.18 : 1.0;

        // 가장 가까운 먹이(플랑크톤)가 있으면 살짝 이끌림
        let attractX = 0;
        let attractY = 0;
        for (let i = this.plankton.length - 1; i >= 0; i--) {
          const p = this.plankton[i];
          const dx = p.x - f.x;
          const dy = p.y - f.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 22) {
            this.plankton.splice(i, 1);
            this.ripples.push({ x: p.x, y: p.y, r: 4, maxR: 24, alpha: 0.7, color: '#fde047' });
          } else if (dist < 180) {
            attractX += (dx / dist) * 0.06;
            attractY += (dy / dist) * 0.04;
          }
        }

        const baseSpeed = 0.35 + f.analysis.swimSpeed * 0.55;
        f.vx += attractX;
        const maxVx = baseSpeed * 1.45;
        f.vx = Math.max(-maxVx, Math.min(maxVx, f.vx));
        if (Math.abs(f.vx) < baseSpeed * 0.45) {
          f.vx = (f.facing || 1) * baseSpeed * 0.65;
        }

        // 수심 유지 + 부드러운 파동
        const waveY = Math.sin(this.time * 1.4 + f.phase) * 9;
        const desiredY = f.targetY + waveY;
        f.vy += (desiredY - f.y) * 0.012 + attractY;
        f.vy *= 0.88;

        f.x += f.vx * speedMult;
        f.y += f.vy * speedMult;
        f.phase += (0.045 + f.analysis.swimSpeed * 0.03) * (isFocused ? 0.5 : 1);

        // 좌우 경계 부드러운 턴
        const padX = 56 * f.analysis.size;
        if (f.x < padX) {
          f.x = padX;
          f.vx = Math.abs(f.vx);
        } else if (f.x > this.width - padX) {
          f.x = this.width - padX;
          f.vx = -Math.abs(f.vx);
        }
        f.y = Math.max(46, Math.min(this.height - 64, f.y));
        if (Math.abs(f.vx) > 0.08) f.facing = f.vx >= 0 ? 1 : -1;

        // 고배당 물고기 진주 버블 생성
        if (f.analysis.hasPearl) {
          f.pearlTimer -= 1;
          if (f.pearlTimer <= 0) {
            f.pearlTimer = 95 + Math.random() * 80;
            this.bubbles.push({
              x: f.x - f.facing * 12,
              y: f.y - 8,
              r: 3.4,
              speed: 0.55,
              wobble: Math.random() * Math.PI * 2,
              gold: true,
              temp: true
            });
          }
        }
      }

      // 물고기끼리 너무 겹치지 않게 살짝 밀어내기
      for (let i = 0; i < visible.length; i++) {
        for (let j = i + 1; j < visible.length; j++) {
          const a = visible[i];
          const b = visible[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 1;
          const minDist = 66;
          if (dist < minDist) {
            const push = (minDist - dist) * 0.015;
            a.x -= (dx / dist) * push;
            b.x += (dx / dist) * push;
            a.y -= (dy / dist) * push * 0.5;
            b.y += (dy / dist) * push * 0.5;
          }
        }
      }

      // 기포 업데이트
      for (let i = this.bubbles.length - 1; i >= 0; i--) {
        const b = this.bubbles[i];
        b.y -= b.speed;
        b.x += Math.sin(this.time * 2 + b.wobble) * 0.3;
        if (b.y < -12) {
          if (b.temp) {
            this.bubbles.splice(i, 1);
          } else {
            b.y = this.height + 10;
            b.x = Math.random() * this.width;
          }
        }
      }

      // 물결 파문
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const r = this.ripples[i];
        r.r += 1.9;
        r.alpha *= 0.94;
        if (r.r >= r.maxR || r.alpha < 0.03) this.ripples.splice(i, 1);
      }

      // 먹이 플랑크톤
      for (let i = this.plankton.length - 1; i >= 0; i--) {
        const p = this.plankton[i];
        p.y += 0.18;
        p.life -= 1;
        if (p.life <= 0 || p.y > this.height - 40) this.plankton.splice(i, 1);
      }
    }

    render() {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;

      // 1. 깊은 바다 배경 그라데이션
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#072a49');
      bg.addColorStop(0.34, '#061d38');
      bg.addColorStop(0.68, '#041328');
      bg.addColorStop(1, '#020917');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 2. 수면 햇살 광선 (Caustic Light Rays)
      ctx.save();
      for (let i = 0; i < 5; i++) {
        const rayX = w * (0.14 + i * 0.19) + Math.sin(this.time * 0.5 + i) * 28;
        const grad = ctx.createLinearGradient(rayX, 0, rayX + 45, h * 0.72);
        grad.addColorStop(0, 'rgba(56, 189, 248, 0.11)');
        grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(rayX - 24, 0);
        ctx.lineTo(rayX + 32, 0);
        ctx.lineTo(rayX + 110, h * 0.78);
        ctx.lineTo(rayX - 55, h * 0.78);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 3. 수심 존 구분선 & 라벨
      this.drawDepthGuides(ctx, w, h);

      // 4. 해저 모래 & 해초
      this.drawSeabed(ctx, w, h);

      // 5. 배경 기포
      for (const b of this.bubbles) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        if (b.gold) {
          ctx.fillStyle = 'rgba(253, 224, 71, 0.65)';
          ctx.shadowColor = '#fde047';
          ctx.shadowBlur = 8;
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 6. 먹이 플랑크톤
      for (const p of this.plankton) {
        ctx.save();
        ctx.fillStyle = '#fde047';
        ctx.shadowColor = '#facc15';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 7. 생태계 관계선 (선택 또는 호버된 종목 중심!)
      const visible = this.getVisibleFish();
      if (this.showRelations) {
        this.drawRelationLines(ctx, visible);
      }

      // 8. 물결 파문
      for (const r of this.ripples) {
        ctx.save();
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = r.alpha;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 9. 물고기 렌더링 (호버/선택 물고기는 최상단에)
      const sorted = [...visible].sort((a, b) => {
        const aTop = a.stock.symbol === this.selectedSymbol || a.stock.symbol === this.hoveredSymbol ? 1 : 0;
        const bTop = b.stock.symbol === this.selectedSymbol || b.stock.symbol === this.hoveredSymbol ? 1 : 0;
        return aTop - bTop;
      });

      for (const f of sorted) {
        this.drawFish(ctx, f);
      }
    }

    drawDepthGuides(ctx, w, h) {
      const y1 = h * 0.35;
      const y2 = h * 0.66;

      ctx.save();
      ctx.setLineDash([5, 7]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;

      [y1, y2].forEach((y) => {
        ctx.beginPath();
        ctx.moveTo(14, y);
        ctx.lineTo(w - 14, y);
        ctx.stroke();
      });

      ctx.setLineDash([]);
      ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Pretendard", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(186, 230, 253, 0.48)';
      ctx.fillText('☀️ 표층 · 고성장 / 고밸류', w - 16, 24);
      ctx.fillText('🌊 중층 · 적정 가치 / 균형', w - 16, y1 + 18);
      ctx.fillText('💎 심층 · 저평가 / 고배당 보물존', w - 16, y2 + 18);
      ctx.restore();
    }

    drawSeabed(ctx, w, h) {
      ctx.save();
      // 해초
      for (const sw of this.seaweeds) {
        const baseX = sw.xRatio * w;
        const sway = Math.sin(this.time * 1.4 + sw.phase) * 12;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(baseX, h - 8);
        ctx.quadraticCurveTo(baseX + sway * 0.6, h - sw.height * 0.55, baseX + sway, h - sw.height);
        ctx.stroke();
      }

      // 해저 모래 언덕
      const sandGrad = ctx.createLinearGradient(0, h - 42, 0, h);
      sandGrad.addColorStop(0, 'rgba(15, 42, 68, 0.55)');
      sandGrad.addColorStop(1, 'rgba(7, 20, 38, 0.95)');
      ctx.fillStyle = sandGrad;
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h - 22);
      ctx.quadraticCurveTo(w * 0.25, h - 40, w * 0.52, h - 22);
      ctx.quadraticCurveTo(w * 0.78, h - 8, w, h - 28);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    drawRelationLines(ctx, visible) {
      const activeSym = this.hoveredSymbol || this.selectedSymbol;
      if (!activeSym) return;
      const activeFish = visible.find((f) => f.stock.symbol === activeSym);
      if (!activeFish) return;

      const relations = activeFish.stock.relations || [];
      const fishMap = new Map(visible.map((f) => [f.stock.symbol, f]));

      ctx.save();
      for (const rel of relations) {
        const target = fishMap.get(rel.symbol);
        if (!target) continue;

        const color =
          rel.type === 'competitor'
            ? 'rgba(251, 113, 133, 0.65)'
            : rel.type === 'partner'
              ? 'rgba(56, 189, 248, 0.7)'
              : 'rgba(250, 204, 21, 0.65)';

        ctx.strokeStyle = color;
        ctx.lineWidth = 1.8;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(activeFish.x, activeFish.y);
        const mx = (activeFish.x + target.x) / 2;
        const my = (activeFish.y + target.y) / 2 - 22;
        ctx.quadraticCurveTo(mx, my, target.x, target.y);
        ctx.stroke();

        // 관계 라벨 배지
        ctx.setLineDash([]);
        ctx.font = '600 10px -apple-system, BlinkMacSystemFont, sans-serif';
        const label = rel.label || rel.type;
        const tw = ctx.measureText(label).width + 12;
        ctx.fillStyle = 'rgba(2, 12, 27, 0.84)';
        ctx.beginPath();
        ctx.roundRect(mx - tw / 2, my - 10, tw, 18, 9);
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#e2e8f0';
        ctx.textAlign = 'center';
        ctx.fillText(label, mx, my + 2.5);
      }
      ctx.restore();
    }

    drawFish(ctx, f) {
      const { stock, analysis, x, y, facing, phase, scale } = f;
      const s = analysis.size * scale;
      const pal = analysis.palette;
      const isSelected = stock.symbol === this.selectedSymbol;
      const isHovered = stock.symbol === this.hoveredSymbol;
      const tailWag = Math.sin(phase * 2.2) * 0.28;

      ctx.save();
      ctx.translate(x, y);

      // 선택 / 호버 링
      if (isSelected || isHovered) {
        ctx.save();
        ctx.strokeStyle = isSelected ? '#fde047' : '#67e8f9';
        ctx.lineWidth = isSelected ? 2.2 : 1.5;
        ctx.setLineDash(isSelected ? [] : [4, 4]);
        ctx.beginPath();
        ctx.ellipse(0, 0, 40 * s, 27 * s, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 고배당 황금 오라
      if (analysis.hasPearl) {
        const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, 38 * s);
        aura.addColorStop(0, 'rgba(253, 224, 71, 0.25)');
        aura.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, 38 * s, 0, Math.PI * 2);
        ctx.fill();
      }

      // 물고기 본체 그리기 (좌우 방향 반영)
      ctx.save();
      ctx.scale(facing * s, s);
      ctx.shadowColor = pal.glow;
      ctx.shadowBlur = isHovered || isSelected ? 20 : 11;

      const sp = analysis.species.id;
      if (sp === 'turtle') {
        this.drawTurtleShape(ctx, pal, tailWag);
      } else if (sp === 'whale') {
        this.drawWhaleShape(ctx, pal, tailWag);
      } else if (sp === 'shark') {
        this.drawSharkShape(ctx, pal, tailWag);
      } else if (sp === 'puffer') {
        this.drawPufferShape(ctx, pal, tailWag);
      } else {
        this.drawTropicalShape(ctx, pal, tailWag);
      }
      ctx.restore();

      // 종목명 + 등락률 라벨 (항상 정방향 읽기 쉽게)
      const labelY = 26 * s + 12;
      const chg = stock.changePercent || 0;
      const sign = chg > 0 ? '+' : '';
      const marketDot =
        stock.market === 'US' ? '🇺🇸' : stock.market === 'KOSDAQ' ? '🟢' : '🔵';

      ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Pretendard", sans-serif';
      const titleText = `${stock.name}`;
      const subText = `${sign}${chg.toFixed(2)}%`;
      const pillW = Math.max(ctx.measureText(titleText).width, 54) + 22;

      ctx.fillStyle = isSelected
        ? 'rgba(15, 23, 42, 0.94)'
        : 'rgba(2, 12, 27, 0.72)';
      ctx.beginPath();
      ctx.roundRect(-pillW / 2, labelY - 12, pillW, 31, 9);
      ctx.fill();
      ctx.strokeStyle = isSelected
        ? 'rgba(253, 224, 71, 0.75)'
        : 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(titleText, 0, labelY);

      ctx.font = '700 10.5px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillStyle = pal.trendText;
      ctx.fillText(`${marketDot} ${subText}`, 0, labelY + 13);

      // 배당 진주 아이콘 / 경고 아이콘 뱃지
      if (analysis.hasPearl) {
        ctx.font = '12px sans-serif';
        ctx.fillText('🦪', 24 * s, -15 * s);
      } else if (analysis.hasAlert && analysis.species.id === 'puffer') {
        ctx.font = '12px sans-serif';
        ctx.fillText('⚠️', 22 * s, -16 * s);
      }

      ctx.restore();
    }

    drawTurtleShape(ctx, pal, wag) {
      // 앞/뒤 지느러미 발
      ctx.fillStyle = pal.fin;
      ctx.beginPath();
      ctx.ellipse(6, 12 + wag * 10, 9, 4.5, 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(-12, 10 - wag * 8, 7, 3.5, -0.35, 0, Math.PI * 2);
      ctx.fill();

      // 머리
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.ellipse(23, -1, 8, 6.2, -0.1, 0, Math.PI * 2);
      ctx.fill();

      // 등껍질
      ctx.fillStyle = pal.body;
      ctx.beginPath();
      ctx.ellipse(0, 1, 20, 13.5, 0, Math.PI, 0);
      ctx.lineTo(20, 5);
      ctx.quadraticCurveTo(0, 10, -20, 5);
      ctx.closePath();
      ctx.fill();

      // 등껍질 육각 하이라이트
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(0, -2, 11, 6.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 눈
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(26, -3, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(26.7, -3.6, 0.7, 0, Math.PI * 2);
      ctx.fill();
    }

    drawWhaleShape(ctx, pal, wag) {
      // 꼬리 지느러미
      ctx.save();
      ctx.translate(-26, 2);
      ctx.rotate(wag * 0.8);
      ctx.fillStyle = pal.fin;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-12, -13, -16, -9);
      ctx.quadraticCurveTo(-8, 0, -16, 10);
      ctx.quadraticCurveTo(-11, 13, 0, 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 거대 몸통
      ctx.fillStyle = pal.body;
      ctx.beginPath();
      ctx.moveTo(-27, 2);
      ctx.quadraticCurveTo(-14, -17, 14, -14);
      ctx.quadraticCurveTo(30, -11, 29, 3);
      ctx.quadraticCurveTo(28, 14, 6, 13);
      ctx.quadraticCurveTo(-12, 12, -27, 2);
      ctx.closePath();
      ctx.fill();

      // 밝은 배
      ctx.fillStyle = pal.accent;
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.moveTo(-8, 10);
      ctx.quadraticCurveTo(10, 14, 26, 6);
      ctx.quadraticCurveTo(10, 6, -8, 10);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      // 가슴 지느러미
      ctx.fillStyle = pal.fin;
      ctx.beginPath();
      ctx.ellipse(4, 11, 9, 4, 0.4, 0, Math.PI * 2);
      ctx.fill();

      // 눈
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(19, -1, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(19.7, -1.7, 0.8, 0, Math.PI * 2);
      ctx.fill();
    }

    drawSharkShape(ctx, pal, wag) {
      // 날카로운 꼬리
      ctx.save();
      ctx.translate(-22, 0);
      ctx.rotate(wag * 1.15);
      ctx.fillStyle = pal.fin;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-14, -13);
      ctx.lineTo(-8, 0);
      ctx.lineTo(-12, 10);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 등지느러미
      ctx.fillStyle = pal.fin;
      ctx.beginPath();
      ctx.moveTo(-2, -9);
      ctx.lineTo(-9, -21);
      ctx.lineTo(8, -8);
      ctx.closePath();
      ctx.fill();

      // 유선형 몸통
      ctx.fillStyle = pal.body;
      ctx.beginPath();
      ctx.moveTo(-24, 0);
      ctx.quadraticCurveTo(-4, -13, 28, 0);
      ctx.quadraticCurveTo(12, 11, -24, 0);
      ctx.closePath();
      ctx.fill();

      // 아가미선
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(6 - i * 3, -3);
        ctx.lineTo(5 - i * 3, 4);
        ctx.stroke();
      }

      // 눈
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(16, -2.2, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(16.6, -2.8, 0.7, 0, Math.PI * 2);
      ctx.fill();
    }

    drawPufferShape(ctx, pal, wag) {
      // 작은 꼬리
      ctx.save();
      ctx.translate(-16, 0);
      ctx.rotate(wag * 1.3);
      ctx.fillStyle = pal.fin;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-10, -7);
      ctx.lineTo(-10, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 가시들
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 1.8;
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 5) {
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
        ctx.lineTo(Math.cos(a) * 20, Math.sin(a) * 20);
        ctx.stroke();
      }

      // 둥근 몸통
      ctx.fillStyle = pal.body;
      ctx.beginPath();
      ctx.arc(0, 0, 15.5, 0, Math.PI * 2);
      ctx.fill();

      // 밝은 배
      ctx.fillStyle = pal.accent;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(2, 6, 9, 0, Math.PI);
      ctx.fill();
      ctx.globalAlpha = 1;

      // 큰 눈
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(8, -4, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(9.2, -4, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    drawTropicalShape(ctx, pal, wag) {
      // 부채 꼬리
      ctx.save();
      ctx.translate(-17, 0);
      ctx.rotate(wag * 1.1);
      ctx.fillStyle = pal.fin;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-13, -12, -13, 0);
      ctx.quadraticCurveTo(-13, 12, 0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 등/배 지느러미
      ctx.fillStyle = pal.fin;
      ctx.beginPath();
      ctx.moveTo(-6, -10);
      ctx.quadraticCurveTo(3, -20, 11, -8);
      ctx.closePath();
      ctx.fill();

      // 타원형 몸통
      ctx.fillStyle = pal.body;
      ctx.beginPath();
      ctx.ellipse(1, 0, 19, 12.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 열대어 줄무늬
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.moveTo(3, -11);
      ctx.quadraticCurveTo(0, 0, 3, 11);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-6, -10);
      ctx.quadraticCurveTo(-9, 0, -6, 10);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // 눈
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(12, -3, 3.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(13, -3, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  root.StockAquarium = StockAquarium;
})(window);
