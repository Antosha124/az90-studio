(function (global) {
  'use strict';

  class CanvasEngine {
    constructor(state, mainCanvas, overlayCanvas, histCanvas) {
      this.state = state;
      this.mainCanvas = mainCanvas;
      this.overlayCanvas = overlayCanvas;
      this.histCanvas = histCanvas;

      this.previewMaxDim = 1150;
      this.workCanvas = document.createElement('canvas');
      this.innerCanvas = document.createElement('canvas');
      this.origPreviewCanvas = document.createElement('canvas');
      this.hoverNorm = null;

      this._rafPending = false;
      this._lastRenderMs = 0;
      this.onAfterRender = null;
      this.videoRenderHook = null;
    }

    scheduleRender() {
      if (this._rafPending) return;
      this._rafPending = true;
      requestAnimationFrame(() => {
        this._rafPending = false;
        if (this.state.mode === 'video' && this.videoRenderHook) {
          this.videoRenderHook();
        } else {
          this.renderNow(false);
        }
      });
    }

    getPreviewDimensions(fullW, fullH, customMax) {
      const limit = customMax || this.previewMaxDim;
      const maxD = Math.max(fullW, fullH);
      if (maxD <= limit) {
        return { w: fullW, h: fullH, scale: 1 };
      }
      const scale = limit / maxD;
      return {
        w: Math.max(2, Math.round(fullW * scale)),
        h: Math.max(2, Math.round(fullH * scale)),
        scale
      };
    }

    ensureGeometryCache() {
      const s = this.state;
      if (!s.hasImage) return;
      if (!s.geomDirty && s.geomCanvas.width > 0) return;
      global.VibeGeometry.renderGeometryStage(
        s.baseCanvas,
        s.geomCanvas,
        s.adj.straighten,
        s.adj.perspectiveH,
        s.adj.perspectiveV
      );
      s.geomDirty = false;
    }

    renderPipelineTo(targetCanvas, fullRes) {
      const s = this.state;
      if (!s.hasImage) return { w: 0, h: 0 };
      this.ensureGeometryCache();

      const fullW = s.geomCanvas.width;
      const fullH = s.geomCanvas.height;
      const dim = fullRes ? { w: fullW, h: fullH, scale: 1 } : this.getPreviewDimensions(fullW, fullH);

      return this.compositeSourceToTarget(s.geomCanvas, s.baseCanvas, targetCanvas, dim, fullRes, null);
    }

    // Shared Photo & Video compositing pipeline
    compositeSourceToTarget(srcCanvas, origCanvas, targetCanvas, dim, fullRes, videoTimeOrNull) {
      const s = this.state;
      const borderPx = Math.round(s.adj.borderSize * dim.scale);
      const bottomExtra = s.adj.polaroidMode && borderPx > 0 ? Math.round(borderPx * 2.1) : borderPx;
      const outW = dim.w + borderPx * 2;
      const outH = dim.h + borderPx + bottomExtra;

      this.workCanvas.width = dim.w;
      this.workCanvas.height = dim.h;
      const wCtx = this.workCanvas.getContext('2d', { willReadFrequently: true });
      wCtx.imageSmoothingEnabled = true;
      wCtx.imageSmoothingQuality = 'high';
      wCtx.clearRect(0, 0, dim.w, dim.h);
      wCtx.drawImage(srcCanvas, 0, 0, dim.w, dim.h);

      let processedImg;
      if (s.holdOriginal) {
        processedImg = wCtx.getImageData(0, 0, dim.w, dim.h);
      } else {
        const rawImg = wCtx.getImageData(0, 0, dim.w, dim.h);
        processedImg = global.VibeFilters.processImageData(rawImg, s.adj, dim.scale);
      }

      this.innerCanvas.width = dim.w;
      this.innerCanvas.height = dim.h;
      const iCtx = this.innerCanvas.getContext('2d');
      iCtx.putImageData(processedImg, 0, 0);

      if (!s.holdOriginal) {
        if (s.paintCanvas.width > 0) {
          iCtx.drawImage(s.paintCanvas, 0, 0, dim.w, dim.h);
        }
        this.drawShapes(iCtx, dim.w, dim.h, dim.scale);
        this.drawTexts(iCtx, dim.w, dim.h, dim.scale, videoTimeOrNull);
        this.drawWatermarkTile(iCtx, dim.w, dim.h, dim.scale);
      }

      targetCanvas.width = outW;
      targetCanvas.height = outH;
      const tCtx = targetCanvas.getContext('2d');
      tCtx.clearRect(0, 0, outW, outH);

      if (borderPx > 0) {
        tCtx.fillStyle = s.adj.borderColor || '#ffffff';
        tCtx.fillRect(0, 0, outW, outH);
      }
      tCtx.drawImage(this.innerCanvas, borderPx, borderPx);

      // Split Compare mode
      if (!fullRes && s.splitCompare && !s.holdOriginal && origCanvas) {
        this.origPreviewCanvas.width = outW;
        this.origPreviewCanvas.height = outH;
        const oCtx = this.origPreviewCanvas.getContext('2d');
        oCtx.clearRect(0, 0, outW, outH);
        if (borderPx > 0) {
          oCtx.fillStyle = '#14171f';
          oCtx.fillRect(0, 0, outW, outH);
        }
        oCtx.drawImage(origCanvas, borderPx, borderPx, dim.w, dim.h);

        const splitX = Math.round(outW * s.splitPos);
        tCtx.save();
        tCtx.beginPath();
        tCtx.rect(0, 0, splitX, outH);
        tCtx.clip();
        tCtx.drawImage(this.origPreviewCanvas, 0, 0);
        tCtx.restore();
      }

      return { w: outW, h: outH, data: processedImg };
    }

    drawWatermarkTile(ctx, w, h, scale) {
      const txt = (this.state.adj.watermarkText || '').trim();
      if (!txt) return;
      const opacity = Math.max(0.04, Math.min(0.85, (this.state.adj.watermarkOpacity || 24) / 100));
      const fontSize = Math.max(12, Math.round(28 * scale));
      ctx.save();
      ctx.globalAlpha = opacity;
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${fontSize}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.translate(w / 2, h / 2);
      ctx.rotate(-Math.PI / 6);
      const stepX = Math.max(150, txt.length * fontSize * 0.85 + 70 * scale);
      const stepY = Math.max(110, fontSize * 3.8);
      const span = Math.hypot(w, h);
      for (let y = -span; y <= span; y += stepY) {
        for (let x = -span; x <= span; x += stepX) {
          ctx.fillText(txt, x, y);
        }
      }
      ctx.restore();
    }

    drawShapes(ctx, w, h, scale) {
      const shapes = this.state.shapes;
      for (let i = 0; i < shapes.length; i++) {
        const sh = shapes[i];
        const x1 = sh.x1 * w;
        const y1 = sh.y1 * h;
        const x2 = sh.x2 * w;
        const y2 = sh.y2 * h;
        ctx.save();
        ctx.strokeStyle = sh.color;
        ctx.fillStyle = sh.color;
        ctx.lineWidth = Math.max(1.5, sh.stroke * scale);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (sh.type === 'rect') {
          ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
        } else if (sh.type === 'circle') {
          const cx = (x1 + x2) / 2;
          const cy = (y1 + y2) / 2;
          const rx = Math.abs(x2 - x1) / 2;
          const ry = Math.abs(y2 - y1) / 2;
          ctx.beginPath();
          ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
          ctx.stroke();
        } else if (sh.type === 'arrow') {
          const headLen = Math.max(10, sh.stroke * 3.4 * scale);
          const angle = Math.atan2(y2 - y1, x2 - x1);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(x2, y2);
          ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
          ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }

    drawTexts(ctx, w, h, scale, currentTime) {
      const texts = this.state.texts;
      for (let i = 0; i < texts.length; i++) {
        const t = texts[i];
        if (currentTime !== null && currentTime !== undefined) {
          if (t.startTime !== undefined && t.startTime !== null && currentTime < t.startTime) continue;
          if (t.endTime !== undefined && t.endTime !== null && currentTime > t.endTime) continue;
        }
        const px = t.x * w;
        const py = t.y * h;
        const fontSize = Math.max(10, Math.round(t.size * scale));
        ctx.save();
        ctx.font = `${t.bold ? '700' : '400'} ${fontSize}px ${t.font}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (t.shadow) {
          ctx.shadowColor = 'rgba(0,0,0,0.65)';
          ctx.shadowBlur = Math.max(2, fontSize * 0.18);
          ctx.shadowOffsetY = Math.max(1, fontSize * 0.06);
        }
        if (t.stroke) {
          ctx.lineWidth = Math.max(2, fontSize * 0.12);
          ctx.strokeStyle = '#0a0c10';
          ctx.strokeText(t.text, px, py);
        }
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, px, py);
        ctx.restore();
      }
    }

    renderNow(fullRes) {
      const s = this.state;
      if (!s.hasImage) return;
      const t0 = performance.now();
      const res = this.renderPipelineTo(this.mainCanvas, Boolean(fullRes));
      this._lastRenderMs = Math.round(performance.now() - t0);

      this.overlayCanvas.width = this.mainCanvas.width;
      this.overlayCanvas.height = this.mainCanvas.height;
      this.renderOverlay();

      if (res && res.data) {
        this.drawHistogram(res.data);
        s.dominantPalette = global.VibeFilters.extractDominantPalette(res.data, 5);
      }

      if (this.onAfterRender) {
        this.onAfterRender(this._lastRenderMs);
      }
    }

    renderOverlay() {
      const s = this.state;
      const c = this.overlayCanvas;
      const ctx = c.getContext('2d');
      const w = c.width;
      const h = c.height;
      ctx.clearRect(0, 0, w, h);
      if (!s.hasMedia() || w === 0 || h === 0) return;

      if (s.splitCompare && !s.holdOriginal) {
        const sx = Math.round(w * s.splitPos);
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.shadowColor = 'rgba(0,0,0,0.6)';
        ctx.shadowBlur = 4;
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, h);
        ctx.stroke();

        ctx.fillStyle = '#0f1115';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, h / 2, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('◀▶', sx, h / 2);

        this.drawPill(ctx, 12, 12, 'ДО');
        this.drawPill(ctx, w - 68, 12, 'ПОСЛЕ');
        ctx.restore();
      }

      if (s.activeTool === 'crop' && s.mode === 'photo') {
        const r = s.cropRect;
        const cx = r.x * w;
        const cy = r.y * h;
        const cw = r.w * w;
        const ch = r.h * h;

        ctx.save();
        ctx.fillStyle = 'rgba(6, 8, 12, 0.62)';
        ctx.beginPath();
        ctx.rect(0, 0, w, h);
        ctx.rect(cx, cy, cw, ch);
        ctx.fill('evenodd');

        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.strokeRect(cx, cy, cw, ch);

        ctx.strokeStyle = 'rgba(255,255,255,0.32)';
        ctx.lineWidth = 1;
        for (let k = 1; k <= 2; k++) {
          ctx.beginPath();
          ctx.moveTo(cx + (cw * k) / 3, cy);
          ctx.lineTo(cx + (cw * k) / 3, cy + ch);
          ctx.moveTo(cx, cy + (ch * k) / 3);
          ctx.lineTo(cx + cw, cy + (ch * k) / 3);
          ctx.stroke();
        }

        const hs = 9;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0ea5e9';
        const corners = [[cx, cy], [cx + cw, cy], [cx, cy + ch], [cx + cw, cy + ch]];
        for (const [hx, hy] of corners) {
          ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
          ctx.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs);
        }
        ctx.restore();
      }

      if (s.activeTab === 'geometry' && (s.adj.straighten !== 0 || s.adj.perspectiveH !== 0 || s.adj.perspectiveV !== 0)) {
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
        ctx.lineWidth = 1;
        for (let k = 1; k < 6; k++) {
          ctx.beginPath();
          ctx.moveTo((w * k) / 6, 0);
          ctx.lineTo((w * k) / 6, h);
          ctx.moveTo(0, (h * k) / 6);
          ctx.lineTo(w, (h * k) / 6);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (s.activeTool === 'text' && s.selectedOverlayId) {
        const t = s.texts.find((item) => item.id === s.selectedOverlayId);
        if (t) {
          const px = t.x * w;
          const py = t.y * h;
          ctx.save();
          ctx.strokeStyle = '#38bdf8';
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1.5;
          ctx.strokeRect(px - 80, py - 24, 160, 48);
          ctx.restore();
        }
      }

      if (this.hoverNorm && ['brush', 'eraser', 'blurbrush', 'heal'].includes(s.activeTool)) {
        const baseW = s.mode === 'video' ? s.video.width : s.baseCanvas.width;
        const baseH = s.mode === 'video' ? s.video.height : s.baseCanvas.height;
        const dim = this.getPreviewDimensions(baseW, baseH);
        let size = s.toolSettings.brushSize;
        if (s.activeTool === 'blurbrush') size = s.toolSettings.blurBrushSize;
        if (s.activeTool === 'heal') size = s.toolSettings.healSize;
        const r = Math.max(3, (size * dim.scale) / 2);
        const hx = this.hoverNorm.x * w;
        const hy = this.hoverNorm.y * h;

        ctx.save();
        ctx.strokeStyle = s.activeTool === 'heal' ? '#34d399' : (s.activeTool === 'blurbrush' ? '#f59e0b' : '#ffffff');
        ctx.lineWidth = 1.5;
        ctx.shadowColor = 'rgba(0,0,0,0.8)';
        ctx.shadowBlur = 3;
        ctx.beginPath();
        ctx.arc(hx, hy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawPill(ctx, x, y, label) {
      ctx.fillStyle = 'rgba(15, 17, 21, 0.78)';
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(x, y, 56, 22, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#eef1f7';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + 28, y + 11);
    }

    drawHistogram(imageData) {
      const c = this.histCanvas;
      const ctx = c.getContext('2d');
      const w = c.width;
      const h = c.height;
      ctx.clearRect(0, 0, w, h);

      const d = imageData.data;
      const rB = new Uint32Array(256);
      const gB = new Uint32Array(256);
      const bB = new Uint32Array(256);
      const lB = new Uint32Array(256);

      const step = d.length > 400000 ? 16 : 4;
      for (let i = 0; i < d.length; i += step) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        rB[r]++; gB[g]++; bB[b]++;
        const l = Math.min(255, (0.299 * r + 0.587 * g + 0.114 * b) | 0);
        lB[l]++;
      }

      let maxVal = 1;
      for (let i = 4; i < 252; i++) {
        if (rB[i] > maxVal) maxVal = rB[i];
        if (gB[i] > maxVal) maxVal = gB[i];
        if (bB[i] > maxVal) maxVal = bB[i];
        if (lB[i] > maxVal) maxVal = lB[i];
      }

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      this._drawHistChannel(ctx, rB, maxVal, w, h, 'rgba(239, 68, 68, 0.55)');
      this._drawHistChannel(ctx, gB, maxVal, w, h, 'rgba(34, 197, 94, 0.55)');
      this._drawHistChannel(ctx, bB, maxVal, w, h, 'rgba(59, 130, 246, 0.55)');
      this._drawHistChannel(ctx, lB, maxVal, w, h, 'rgba(226, 232, 240, 0.35)');
      ctx.restore();
    }

    _drawHistChannel(ctx, bins, maxVal, w, h, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i < 256; i++) {
        const x = (i / 255) * w;
        const barH = Math.min(1, bins[i] / maxVal) * (h - 4);
        ctx.lineTo(x, h - barH);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    }
  }

  global.VibeCanvasEngine = CanvasEngine;
})(window);
