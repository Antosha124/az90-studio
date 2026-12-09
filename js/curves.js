(function (global) {
  'use strict';

  class CurveEditorWidget {
    constructor(canvas, state, onChange, onCommit) {
      this.canvas = canvas;
      this.state = state;
      this.onChange = onChange;
      this.onCommit = onCommit;
      this.dragIdx = -1;
      this._bindEvents();
    }

    _getPoints() {
      return this.state.adj.curves[this.state.activeCurveChannel];
    }

    _toCanvas(pt, w, h) {
      return [(pt[0] / 255) * w, h - (pt[1] / 255) * h];
    }

    _fromEvent(e) {
      const rect = this.canvas.getBoundingClientRect();
      const nx = Math.max(0, Math.min(255, Math.round(((e.clientX - rect.left) / rect.width) * 255)));
      const ny = Math.max(0, Math.min(255, Math.round((1 - (e.clientY - rect.top) / rect.height) * 255)));
      return [nx, ny];
    }

    _bindEvents() {
      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.button === 2) return;
        const pts = this._getPoints();
        const [x, y] = this._fromEvent(e);
        // Find nearest point within 14 units
        let best = -1, bestD = 18;
        for (let i = 0; i < pts.length; i++) {
          const d = Math.hypot(pts[i][0] - x, pts[i][1] - y);
          if (d < bestD) { bestD = d; best = i; }
        }
        if (best >= 0) {
          this.dragIdx = best;
        } else {
          pts.push([x, y]);
          pts.sort((a, b) => a[0] - b[0]);
          this.dragIdx = pts.findIndex((p) => p[0] === x && p[1] === y);
          this.draw();
          this.onChange();
        }
        this.canvas.setPointerCapture(e.pointerId);
      });

      this.canvas.addEventListener('pointermove', (e) => {
        if (this.dragIdx < 0) return;
        const pts = this._getPoints();
        const [x, y] = this._fromEvent(e);
        const isFirst = this.dragIdx === 0;
        const isLast = this.dragIdx === pts.length - 1;
        let clampedX = x;
        if (isFirst) clampedX = Math.min(250, x);
        else if (isLast) clampedX = Math.max(5, x);
        else clampedX = Math.max(pts[this.dragIdx - 1][0] + 2, Math.min(pts[this.dragIdx + 1][0] - 2, x));

        if (isFirst) clampedX = 0;
        if (isLast) clampedX = 255;

        pts[this.dragIdx] = [clampedX, y];
        this.draw();
        this.onChange();
      });

      const finish = () => {
        if (this.dragIdx >= 0) {
          this.dragIdx = -1;
          this.onCommit();
        }
      };
      this.canvas.addEventListener('pointerup', finish);
      this.canvas.addEventListener('pointercancel', finish);

      this.canvas.addEventListener('dblclick', (e) => {
        const pts = this._getPoints();
        if (pts.length <= 2) return;
        const [x, y] = this._fromEvent(e);
        let best = -1, bestD = 18;
        for (let i = 1; i < pts.length - 1; i++) {
          const d = Math.hypot(pts[i][0] - x, pts[i][1] - y);
          if (d < bestD) { bestD = d; best = i; }
        }
        if (best > 0) {
          pts.splice(best, 1);
          this.draw();
          this.onChange();
          this.onCommit();
        }
      });
    }

    draw() {
      const c = this.canvas;
      const ctx = c.getContext('2d');
      const w = c.width;
      const h = c.height;
      ctx.clearRect(0, 0, w, h);

      // Grid
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo((w * i) / 4, 0); ctx.lineTo((w * i) / 4, h);
        ctx.moveTo(0, (h * i) / 4); ctx.lineTo(w, (h * i) / 4);
        ctx.stroke();
      }

      // Diagonal baseline
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(w, 0);
      ctx.stroke();
      ctx.setLineDash([]);

      const ch = this.state.activeCurveChannel;
      const colors = { rgb: '#eef1f7', r: '#ef4444', g: '#22c55e', b: '#3b82f6' };
      const pts = this._getPoints();
      const lut = global.VibeFilters.buildCurveLUT(pts);

      // Curve line
      ctx.strokeStyle = colors[ch] || '#eef1f7';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let x = 0; x < 256; x++) {
        const px = (x / 255) * w;
        const py = h - (lut[x] / 255) * h;
        if (x === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Control points
      for (let i = 0; i < pts.length; i++) {
        const [px, py] = this._toCanvas(pts[i], w, h);
        ctx.fillStyle = '#0c0e13';
        ctx.strokeStyle = colors[ch];
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  global.VibeCurveWidget = CurveEditorWidget;
})(window);
