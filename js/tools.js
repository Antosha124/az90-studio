(function (global) {
  'use strict';

  class CanvasToolController {
    constructor(state, engine, callbacks) {
      this.state = state;
      this.engine = engine;
      this.cb = callbacks || {};
      this.overlay = engine.overlayCanvas;

      this.isDown = false;
      this.dragMode = null; // 'pan' | 'split' | 'crop' | 'brush' | 'heal' | 'blurbrush' | 'text' | 'shape'
      this.lastNorm = null;
      this.lastClient = null;
      this.cropHandle = null;
      this.cropStart = null;
      this.activeShape = null;
      this.dragText = null;
      this.spacePressed = false;

      this._bindEvents();
    }

    _eventToNorm(e) {
      const rect = this.overlay.getBoundingClientRect();
      const s = this.state;
      const baseW = s.mode === 'video' ? s.video.width : s.baseCanvas.width;
      const baseH = s.mode === 'video' ? s.video.height : s.baseCanvas.height;
      const dim = this.engine.getPreviewDimensions(baseW, baseH);
      const borderPx = Math.round(s.adj.borderSize * dim.scale);
      const bottomExtra = s.adj.polaroidMode && borderPx > 0 ? Math.round(borderPx * 2.1) : borderPx;
      const totalW = dim.w + borderPx * 2;
      const totalH = dim.h + borderPx + bottomExtra;

      const rx = (e.clientX - rect.left) / rect.width;
      const ry = (e.clientY - rect.top) / rect.height;

      const innerX = (rx * totalW - borderPx) / Math.max(1, dim.w);
      const innerY = (ry * totalH - borderPx) / Math.max(1, dim.h);

      return {
        x: Math.max(0, Math.min(1, innerX)),
        y: Math.max(0, Math.min(1, innerY)),
        rawX: Math.max(0, Math.min(1, rx)),
        rawY: Math.max(0, Math.min(1, ry))
      };
    }

    _bindEvents() {
      window.addEventListener('keydown', (e) => {
        if (e.code === 'Space' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
          this.spacePressed = true;
          this.overlay.style.cursor = 'grab';
        }
      });
      window.addEventListener('keyup', (e) => {
        if (e.code === 'Space') {
          this.spacePressed = false;
          this._updateCursor();
        }
      });

      this.overlay.addEventListener('pointerdown', (e) => this._onDown(e));
      this.overlay.addEventListener('pointermove', (e) => this._onMove(e));
      window.addEventListener('pointerup', (e) => this._onUp(e));
      this.overlay.addEventListener('pointerleave', () => {
        this.engine.hoverNorm = null;
        this.engine.renderOverlay();
      });
    }

    _updateCursor() {
      const t = this.state.activeTool;
      if (this.spacePressed || t === 'pan') this.overlay.style.cursor = 'grab';
      else if (t === 'crop' || t === 'shape') this.overlay.style.cursor = 'crosshair';
      else if (t === 'eyedropper') this.overlay.style.cursor = 'crosshair';
      else if (t === 'text') this.overlay.style.cursor = 'text';
      else this.overlay.style.cursor = 'none';
    }

    _onDown(e) {
      const s = this.state;
      if (!s.hasMedia()) return;
      const norm = this._eventToNorm(e);

      // Check split compare handle hit first
      if (s.splitCompare && !s.holdOriginal && Math.abs(norm.rawX - s.splitPos) < 0.03) {
        this.isDown = true;
        this.dragMode = 'split';
        this.overlay.setPointerCapture(e.pointerId);
        return;
      }

      if (this.spacePressed || s.activeTool === 'pan') {
        this.isDown = true;
        this.dragMode = 'pan';
        this.lastClient = { x: e.clientX, y: e.clientY };
        this.overlay.style.cursor = 'grabbing';
        return;
      }

      if (s.activeTool === 'crop' && s.mode === 'photo') {
        this.isDown = true;
        this.dragMode = 'crop';
        this.cropHandle = this._hitTestCrop(norm);
        this.cropStart = { norm, rect: { ...s.cropRect } };
        this.overlay.setPointerCapture(e.pointerId);
        return;
      }

      if (s.activeTool === 'brush' || s.activeTool === 'eraser') {
        this.isDown = true;
        this.dragMode = s.activeTool;
        this.lastNorm = norm;
        this._paintDab(norm.x, norm.y, norm.x, norm.y, s.activeTool === 'eraser');
        this.engine.scheduleRender();
        this.overlay.setPointerCapture(e.pointerId);
        return;
      }

      if (s.activeTool === 'blurbrush' && s.mode === 'photo') {
        this.isDown = true;
        this.dragMode = 'blurbrush';
        this.lastNorm = norm;
        this._applyBlurBrushDab(norm.x, norm.y);
        this.engine.scheduleRender();
        this.overlay.setPointerCapture(e.pointerId);
        return;
      }

      if (s.activeTool === 'heal' && s.mode === 'photo') {
        this.isDown = true;
        this.dragMode = 'heal';
        this.lastNorm = norm;
        this._applySpotHealDab(norm.x, norm.y);
        this.engine.scheduleRender();
        this.overlay.setPointerCapture(e.pointerId);
        return;
      }

      if (s.activeTool === 'text') {
        // Check if hitting an existing text
        const hit = this._hitTestText(norm);
        if (hit) {
          s.selectedOverlayId = hit.id;
          this.isDown = true;
          this.dragMode = 'text';
          this.dragText = { item: hit, offX: hit.x - norm.x, offY: hit.y - norm.y };
          if (this.cb.onOverlaySelect) this.cb.onOverlaySelect();
          this.engine.renderOverlay();
        } else {
          const ts = s.toolSettings;
          const id = 'txt_' + Date.now();
          const newText = {
            id,
            text: ts.textContent || 'Текст',
            x: norm.x,
            y: norm.y,
            size: ts.textSize,
            color: ts.textColor,
            font: ts.textFont,
            bold: ts.textBold,
            shadow: ts.textShadow,
            stroke: ts.textStroke
          };
          s.texts.push(newText);
          s.selectedOverlayId = id;
          s.pushHistory('Добавлен текст', false);
          if (this.cb.onOverlaySelect) this.cb.onOverlaySelect();
          this.engine.scheduleRender();
        }
        return;
      }

      if (s.activeTool === 'shape') {
        this.isDown = true;
        this.dragMode = 'shape';
        const ts = s.toolSettings;
        const sh = {
          id: 'shp_' + Date.now(),
          type: ts.shapeType,
          color: ts.shapeColor,
          stroke: ts.shapeStroke,
          x1: norm.x,
          y1: norm.y,
          x2: norm.x,
          y2: norm.y
        };
        s.shapes.push(sh);
        this.activeShape = sh;
        this.overlay.setPointerCapture(e.pointerId);
        return;
      }

      if (s.activeTool === 'eyedropper') {
        this._samplePixelAt(norm.x, norm.y, true);
      }
    }

    _onMove(e) {
      const s = this.state;
      if (!s.hasMedia()) return;
      const norm = this._eventToNorm(e);
      this.engine.hoverNorm = norm;

      // Update live pixel readout in status HUD
      if (!this.isDown) {
        this._samplePixelAt(norm.x, norm.y, false);
        this._updateCursor();
        this.engine.renderOverlay();
        return;
      }

      if (this.dragMode === 'split') {
        s.splitPos = Math.max(0.05, Math.min(0.95, norm.rawX));
        this.engine.scheduleRender();
        return;
      }

      if (this.dragMode === 'pan') {
        const dx = e.clientX - this.lastClient.x;
        const dy = e.clientY - this.lastClient.y;
        this.lastClient = { x: e.clientX, y: e.clientY };
        s.panX += dx;
        s.panY += dy;
        if (this.cb.onPanZoom) this.cb.onPanZoom();
        return;
      }

      if (this.dragMode === 'crop') {
        this._updateCropDrag(norm);
        this.engine.renderOverlay();
        return;
      }

      if (this.dragMode === 'brush' || this.dragMode === 'eraser') {
        this._paintDab(this.lastNorm.x, this.lastNorm.y, norm.x, norm.y, this.dragMode === 'eraser');
        this.lastNorm = norm;
        this.engine.scheduleRender();
        return;
      }

      if (this.dragMode === 'blurbrush') {
        const dist = Math.hypot((norm.x - this.lastNorm.x) * s.baseCanvas.width, (norm.y - this.lastNorm.y) * s.baseCanvas.height);
        if (dist > s.toolSettings.blurBrushSize * 0.25) {
          this._applyBlurBrushDab(norm.x, norm.y);
          this.lastNorm = norm;
          this.engine.scheduleRender();
        }
        return;
      }

      if (this.dragMode === 'heal') {
        const dist = Math.hypot((norm.x - this.lastNorm.x) * s.baseCanvas.width, (norm.y - this.lastNorm.y) * s.baseCanvas.height);
        if (dist > s.toolSettings.healSize * 0.3) {
          this._applySpotHealDab(norm.x, norm.y);
          this.lastNorm = norm;
          this.engine.scheduleRender();
        }
        return;
      }

      if (this.dragMode === 'text' && this.dragText) {
        this.dragText.item.x = Math.max(0.02, Math.min(0.98, norm.x + this.dragText.offX));
        this.dragText.item.y = Math.max(0.02, Math.min(0.98, norm.y + this.dragText.offY));
        this.engine.scheduleRender();
        return;
      }

      if (this.dragMode === 'shape' && this.activeShape) {
        this.activeShape.x2 = norm.x;
        this.activeShape.y2 = norm.y;
        this.engine.scheduleRender();
      }
    }

    _onUp() {
      if (!this.isDown) return;
      const mode = this.dragMode;
      this.isDown = false;
      this.dragMode = null;
      this._updateCursor();

      if (mode === 'brush' || mode === 'eraser') {
        this.state.pushHistory(mode === 'brush' ? 'Мазок кистью' : 'Ластик', true);
        if (this.cb.onHistoryChange) this.cb.onHistoryChange();
      } else if (mode === 'blurbrush') {
        this.state.pushHistory('Цензура / размытие кистью', true);
        if (this.cb.onHistoryChange) this.cb.onHistoryChange();
      } else if (mode === 'heal') {
        this.state.pushHistory('Ретушь пятна', true);
        if (this.cb.onHistoryChange) this.cb.onHistoryChange();
      } else if (mode === 'text' && this.dragText) {
        this.dragText = null;
        this.state.pushHistory('Перемещение текста', false);
        if (this.cb.onHistoryChange) this.cb.onHistoryChange();
      } else if (mode === 'shape' && this.activeShape) {
        const moved = Math.hypot(this.activeShape.x2 - this.activeShape.x1, this.activeShape.y2 - this.activeShape.y1);
        if (moved < 0.01) {
          this.state.shapes.pop();
        } else {
          this.state.pushHistory('Добавлена фигура', false);
          if (this.cb.onHistoryChange) this.cb.onHistoryChange();
        }
        this.activeShape = null;
        this.engine.scheduleRender();
      }
    }

    _hitTestText(norm) {
      const texts = this.state.texts;
      for (let i = texts.length - 1; i >= 0; i--) {
        const t = texts[i];
        if (Math.abs(norm.x - t.x) < 0.14 && Math.abs(norm.y - t.y) < 0.06) {
          return t;
        }
      }
      return null;
    }

    _hitTestCrop(norm) {
      const r = this.state.cropRect;
      const tol = 0.035;
      const nearL = Math.abs(norm.x - r.x) < tol;
      const nearR = Math.abs(norm.x - (r.x + r.w)) < tol;
      const nearT = Math.abs(norm.y - r.y) < tol;
      const nearB = Math.abs(norm.y - (r.y + r.h)) < tol;
      if (nearL && nearT) return 'tl';
      if (nearR && nearT) return 'tr';
      if (nearL && nearB) return 'bl';
      if (nearR && nearB) return 'br';
      if (norm.x >= r.x && norm.x <= r.x + r.w && norm.y >= r.y && norm.y <= r.y + r.h) return 'move';
      return 'new';
    }

    _updateCropDrag(norm) {
      const s = this.state;
      const st = this.cropStart;
      const dx = norm.x - st.norm.x;
      const dy = norm.y - st.norm.y;
      const r = { ...st.rect };
      const minSize = 0.06;

      if (this.cropHandle === 'move') {
        r.x = Math.max(0, Math.min(1 - r.w, st.rect.x + dx));
        r.y = Math.max(0, Math.min(1 - r.h, st.rect.y + dy));
      } else if (this.cropHandle === 'new') {
        const x1 = Math.min(st.norm.x, norm.x);
        const y1 = Math.min(st.norm.y, norm.y);
        r.x = x1;
        r.y = y1;
        r.w = Math.max(minSize, Math.abs(norm.x - st.norm.x));
        r.h = Math.max(minSize, Math.abs(norm.y - st.norm.y));
      } else {
        let left = st.rect.x, top = st.rect.y, right = st.rect.x + st.rect.w, bottom = st.rect.y + st.rect.h;
        if (this.cropHandle.includes('l')) left = Math.min(right - minSize, Math.max(0, st.rect.x + dx));
        if (this.cropHandle.includes('r')) right = Math.max(left + minSize, Math.min(1, st.rect.x + st.rect.w + dx));
        if (this.cropHandle.includes('t')) top = Math.min(bottom - minSize, Math.max(0, st.rect.y + dy));
        if (this.cropHandle.includes('b')) bottom = Math.max(top + minSize, Math.min(1, st.rect.y + st.rect.h + dy));
        r.x = left; r.y = top; r.w = right - left; r.h = bottom - top;
      }

      if (s.cropAspect > 0) {
        const imgAspect = s.baseCanvas.width / Math.max(1, s.baseCanvas.height);
        const targetNormRatio = s.cropAspect / imgAspect;
        r.h = Math.min(1 - r.y, r.w / targetNormRatio);
        if (r.h < minSize) { r.h = minSize; r.w = Math.min(1 - r.x, r.h * targetNormRatio); }
      }
      s.cropRect = r;
    }

    _paintDab(x0, y0, x1, y1, isEraser) {
      const s = this.state;
      const pCtx = s.paintCanvas.getContext('2d');
      const w = s.paintCanvas.width;
      const h = s.paintCanvas.height;
      const ts = s.toolSettings;
      const radius = Math.max(1, ts.brushSize / 2);

      const px0 = x0 * w, py0 = y0 * h;
      const px1 = x1 * w, py1 = y1 * h;
      const dist = Math.hypot(px1 - px0, py1 - py0);
      const step = Math.max(1, radius * 0.25);
      const steps = Math.max(1, Math.ceil(dist / step));

      pCtx.save();
      pCtx.globalCompositeOperation = isEraser ? 'destination-out' : 'source-over';
      pCtx.globalAlpha = isEraser ? 1 : ts.brushOpacity;

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const cx = px0 + (px1 - px0) * t;
        const cy = py0 + (py1 - py0) * t;
        if (ts.brushHardness >= 0.95) {
          pCtx.fillStyle = ts.brushColor;
          pCtx.beginPath();
          pCtx.arc(cx, cy, radius, 0, Math.PI * 2);
          pCtx.fill();
        } else {
          const grad = pCtx.createRadialGradient(cx, cy, radius * ts.brushHardness * 0.8, cx, cy, radius);
          grad.addColorStop(0, isEraser ? 'rgba(0,0,0,1)' : ts.brushColor);
          grad.addColorStop(1, isEraser ? 'rgba(0,0,0,0)' : this._hexToRgba(ts.brushColor, 0));
          pCtx.fillStyle = grad;
          pCtx.beginPath();
          pCtx.arc(cx, cy, radius, 0, Math.PI * 2);
          pCtx.fill();
        }
      }
      pCtx.restore();
    }

    _applyBlurBrushDab(nx, ny) {
      const s = this.state;
      const ctx = s.baseCanvas.getContext('2d', { willReadFrequently: true });
      const w = s.baseCanvas.width;
      const h = s.baseCanvas.height;
      const r = Math.max(6, Math.round(s.toolSettings.blurBrushSize / 2));
      const cx = Math.round(nx * w);
      const cy = Math.round(ny * h);

      const x0 = Math.max(0, cx - r);
      const y0 = Math.max(0, cy - r);
      const rw = Math.min(w - x0, r * 2);
      const rh = Math.min(h - y0, r * 2);
      if (rw < 4 || rh < 4) return;

      const patch = ctx.getImageData(x0, y0, rw, rh);
      const orig = new Uint8ClampedArray(patch.data);
      let processed;

      if (s.toolSettings.blurBrushMode === 'pixelate') {
        const bs = Math.max(6, Math.round(r * 0.36));
        processed = new Uint8ClampedArray(orig);
        for (let by = 0; by < rh; by += bs) {
          for (let bx = 0; bx < rw; bx += bs) {
            const ey = Math.min(rh, by + bs), ex = Math.min(rw, bx + bs);
            let sr = 0, sg = 0, sb = 0, cnt = 0;
            for (let y = by; y < ey; y++) {
              for (let x = bx; x < ex; x++) {
                const idx = (y * rw + x) * 4;
                sr += orig[idx]; sg += orig[idx + 1]; sb += orig[idx + 2]; cnt++;
              }
            }
            sr /= cnt; sg /= cnt; sb /= cnt;
            for (let y = by; y < ey; y++) {
              for (let x = bx; x < ex; x++) {
                const idx = (y * rw + x) * 4;
                processed[idx] = sr; processed[idx + 1] = sg; processed[idx + 2] = sb;
              }
            }
          }
        }
      } else {
        processed = global.VibeFilters.fastBlurRGBA(orig, rw, rh, Math.max(3, r * 0.4));
      }

      // Feather circular mask
      for (let y = 0; y < rh; y++) {
        for (let x = 0; x < rw; x++) {
          const dist = Math.hypot((x0 + x) - cx, (y0 + y) - cy);
          if (dist > r) continue;
          const k = dist < r * 0.7 ? 1 : Math.max(0, 1 - (dist - r * 0.7) / (r * 0.3));
          const idx = (y * rw + x) * 4;
          patch.data[idx] = orig[idx] * (1 - k) + processed[idx] * k;
          patch.data[idx + 1] = orig[idx + 1] * (1 - k) + processed[idx + 1] * k;
          patch.data[idx + 2] = orig[idx + 2] * (1 - k) + processed[idx + 2] * k;
        }
      }
      ctx.putImageData(patch, x0, y0);
      s.geomDirty = true;
    }

    _applySpotHealDab(nx, ny) {
      const s = this.state;
      const ctx = s.baseCanvas.getContext('2d', { willReadFrequently: true });
      const w = s.baseCanvas.width;
      const h = s.baseCanvas.height;
      const r = Math.max(5, Math.round(s.toolSettings.healSize / 2));
      const outer = r + Math.max(4, Math.round(r * 0.65));
      const cx = Math.round(nx * w);
      const cy = Math.round(ny * h);

      const x0 = Math.max(0, cx - outer);
      const y0 = Math.max(0, cy - outer);
      const rw = Math.min(w - x0, outer * 2);
      const rh = Math.min(h - y0, outer * 2);
      if (rw < 4 || rh < 4) return;

      const patch = ctx.getImageData(x0, y0, rw, rh);
      const d = patch.data;

      // Average ring color around the spot + directional texture sampling
      let ringR = 0, ringG = 0, ringB = 0, ringCnt = 0;
      const ringSamples = [];
      for (let y = 0; y < rh; y++) {
        for (let x = 0; x < rw; x++) {
          const dist = Math.hypot((x0 + x) - cx, (y0 + y) - cy);
          if (dist >= r && dist <= outer) {
            const idx = (y * rw + x) * 4;
            ringR += d[idx]; ringG += d[idx + 1]; ringB += d[idx + 2];
            ringCnt++;
            ringSamples.push(idx);
          }
        }
      }
      if (ringCnt === 0) return;
      ringR /= ringCnt; ringG /= ringCnt; ringB /= ringCnt;

      for (let y = 0; y < rh; y++) {
        for (let x = 0; x < rw; x++) {
          const dist = Math.hypot((x0 + x) - cx, (y0 + y) - cy);
          if (dist >= r) continue;
          const t = dist / r;
          const blend = 1 - t * t;
          const idx = (y * rw + x) * 4;
          const sampleIdx = ringSamples[(x * 7 + y * 13) % ringSamples.length];
          const targetR = ringR * 0.65 + d[sampleIdx] * 0.35;
          const targetG = ringG * 0.65 + d[sampleIdx + 1] * 0.35;
          const targetB = ringB * 0.65 + d[sampleIdx + 2] * 0.35;

          d[idx] = d[idx] * (1 - blend) + targetR * blend;
          d[idx + 1] = d[idx + 1] * (1 - blend) + targetG * blend;
          d[idx + 2] = d[idx + 2] * (1 - blend) + targetB * blend;
        }
      }
      ctx.putImageData(patch, x0, y0);
      s.geomDirty = true;
    }

    _samplePixelAt(nx, ny, applyClickAction) {
      const c = this.engine.mainCanvas;
      if (c.width === 0 || c.height === 0) return;
      const px = Math.max(0, Math.min(c.width - 1, Math.round(nx * c.width)));
      const py = Math.max(0, Math.min(c.height - 1, Math.round(ny * c.height)));
      const p = c.getContext('2d', { willReadFrequently: true }).getImageData(px, py, 1, 1).data;
      const hex = '#' + [p[0], p[1], p[2]].map((v) => v.toString(16).padStart(2, '0')).join('');

      if (this.cb.onPixelHover) {
        this.cb.onPixelHover({ r: p[0], g: p[1], b: p[2], hex, x: px, y: py });
      }

      if (applyClickAction) {
        if (this.state.toolSettings.eyedropperMode === 'wb') {
          // Neutralize clicked color by adjusting temp and tint
          const avg = (p[0] + p[1] + p[2]) / 3;
          const dTemp = Math.max(-80, Math.min(80, Math.round((p[2] - p[0]) * 0.55)));
          const dTint = Math.max(-80, Math.min(80, Math.round((p[1] - (p[0] + p[2]) / 2) * 0.7)));
          this.state.adj.temp = Math.max(-100, Math.min(100, this.state.adj.temp + dTemp));
          this.state.adj.tint = Math.max(-100, Math.min(100, this.state.adj.tint + dTint));
          this.state.pushHistory('Баланс белого по пипетке', false);
          if (this.cb.onAdjustChange) this.cb.onAdjustChange();
        } else {
          this.state.toolSettings.brushColor = hex;
          this.state.toolSettings.textColor = hex;
          if (this.cb.onColorPicked) this.cb.onColorPicked(hex);
        }
      }
    }

    _hexToRgba(hex, alpha) {
      const h = hex.replace('#', '');
      const r = parseInt(h.substring(0, 2), 16) || 0;
      const g = parseInt(h.substring(2, 4), 16) || 0;
      const b = parseInt(h.substring(4, 6), 16) || 0;
      return `rgba(${r},${g},${b},${alpha})`;
    }
  }

  global.VibeTools = CanvasToolController;
})(window);
