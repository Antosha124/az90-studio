(function (global) {
  'use strict';

  function rotate90(srcCanvas, dir) {
    const out = document.createElement('canvas');
    out.width = srcCanvas.height;
    out.height = srcCanvas.width;
    const ctx = out.getContext('2d');
    ctx.translate(out.width / 2, out.height / 2);
    ctx.rotate(dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    ctx.drawImage(srcCanvas, -srcCanvas.width / 2, -srcCanvas.height / 2);
    return out;
  }

  function flipCanvas(srcCanvas, axis) {
    const out = document.createElement('canvas');
    out.width = srcCanvas.width;
    out.height = srcCanvas.height;
    const ctx = out.getContext('2d');
    ctx.translate(axis === 'h' ? out.width : 0, axis === 'v' ? out.height : 0);
    ctx.scale(axis === 'h' ? -1 : 1, axis === 'v' ? -1 : 1);
    ctx.drawImage(srcCanvas, 0, 0);
    return out;
  }

  function cropCanvas(srcCanvas, rect) {
    const sx = Math.max(0, Math.round(rect.x * srcCanvas.width));
    const sy = Math.max(0, Math.round(rect.y * srcCanvas.height));
    const sw = Math.max(4, Math.min(srcCanvas.width - sx, Math.round(rect.w * srcCanvas.width)));
    const sh = Math.max(4, Math.min(srcCanvas.height - sy, Math.round(rect.h * srcCanvas.height)));
    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    out.getContext('2d').drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
    return out;
  }

  function resizeCanvas(srcCanvas, newW, newH) {
    const out = document.createElement('canvas');
    out.width = Math.max(2, Math.round(newW));
    out.height = Math.max(2, Math.round(newH));
    const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(srcCanvas, 0, 0, out.width, out.height);
    return out;
  }

  // Computes projective transform from unit square [0,1]^2 -> quad [(x0,y0),(x1,y1),(x2,y2),(x3,y3)]
  function buildSquareToQuadHomography(x0, y0, x1, y1, x2, y2, x3, y3) {
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
    const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    const det = dx1 * dy2 - dx2 * dy1;
    let a, b, c, d, e, f, g, h;
    if (Math.abs(det) < 1e-10) {
      return [1, 0, 0, 0, 1, 0, 0, 0, 1];
    }
    g = (dx3 * dy2 - dx2 * dy3) / det;
    h = (dx1 * dy3 - dx3 * dy1) / det;
    a = x1 - x0 + g * x1;
    b = x3 - x0 + h * x3;
    c = x0;
    d = y1 - y0 + g * y1;
    e = y3 - y0 + h * y3;
    f = y0;
    return [a, b, c, d, e, f, g, h, 1];
  }

  // Renders srcCanvas into dstCanvas applying live straighten + perspective
  function renderGeometryStage(srcCanvas, dstCanvas, straightenDeg, perspH, perspV) {
    const w = srcCanvas.width;
    const h = srcCanvas.height;
    if (w === 0 || h === 0) return;

    dstCanvas.width = w;
    dstCanvas.height = h;
    const ctx = dstCanvas.getContext('2d');

    if (straightenDeg === 0 && perspH === 0 && perspV === 0) {
      ctx.drawImage(srcCanvas, 0, 0);
      return;
    }

    // First apply straighten with auto-scale so corners remain filled
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = w;
    tempCanvas.height = h;
    const tctx = tempCanvas.getContext('2d');

    if (straightenDeg !== 0) {
      const rad = (straightenDeg * Math.PI) / 180;
      const absSin = Math.abs(Math.sin(rad));
      const absCos = Math.abs(Math.cos(rad));
      // Scale up enough to cover original rectangle inside rotated frame
      const scale = Math.max(
        (w * absCos + h * absSin) / w,
        (w * absSin + h * absCos) / h
      );
      tctx.save();
      tctx.translate(w / 2, h / 2);
      tctx.rotate(rad);
      tctx.scale(scale, scale);
      tctx.drawImage(srcCanvas, -w / 2, -h / 2);
      tctx.restore();
    } else {
      tctx.drawImage(srcCanvas, 0, 0);
    }

    if (perspH === 0 && perspV === 0) {
      ctx.drawImage(tempCanvas, 0, 0);
      return;
    }

    // Projective warp (dst normalized [0,1]^2 -> src normalized quad)
    const kh = perspH / 100; // -0.4 .. 0.4
    const kv = perspV / 100; // -0.4 .. 0.4

    const topInset = kv > 0 ? kv : 0;
    const botInset = kv < 0 ? -kv : 0;
    const leftInset = kh > 0 ? kh : 0;
    const rightInset = kh < 0 ? -kh : 0;

    // 4 corners in source [0,1]^2: TL, TR, BR, BL
    const x0 = topInset,       y0 = leftInset;
    const x1 = 1 - topInset,   y1 = rightInset;
    const x2 = 1 - botInset,   y2 = 1 - rightInset;
    const x3 = botInset,       y3 = 1 - leftInset;

    const H = buildSquareToQuadHomography(x0, y0, x1, y1, x2, y2, x3, y3);
    const srcImg = tctx.getImageData(0, 0, w, h);
    const src = srcImg.data;
    const dstImg = ctx.createImageData(w, h);
    const dst = dstImg.data;

    const invW = 1 / Math.max(1, w - 1);
    const invH = 1 / Math.max(1, h - 1);

    for (let y = 0; y < h; y++) {
      const v = y * invH;
      for (let x = 0; x < w; x++) {
        const u = x * invW;
        const denom = H[6] * u + H[7] * v + H[8];
        const su = ((H[0] * u + H[1] * v + H[2]) / denom) * (w - 1);
        const sv = ((H[3] * u + H[4] * v + H[5]) / denom) * (h - 1);

        const ix = su | 0;
        const iy = sv | 0;
        const dIdx = (y * w + x) * 4;

        if (ix < 0 || ix >= w - 1 || iy < 0 || iy >= h - 1) {
          const cx = Math.max(0, Math.min(w - 1, Math.round(su)));
          const cy = Math.max(0, Math.min(h - 1, Math.round(sv)));
          const sIdx = (cy * w + cx) * 4;
          dst[dIdx] = src[sIdx];
          dst[dIdx + 1] = src[sIdx + 1];
          dst[dIdx + 2] = src[sIdx + 2];
          dst[dIdx + 3] = src[sIdx + 3];
          continue;
        }

        const fx = su - ix;
        const fy = sv - iy;
        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;

        const i00 = (iy * w + ix) * 4;
        const i10 = i00 + 4;
        const i01 = i00 + w * 4;
        const i11 = i01 + 4;

        dst[dIdx] = src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11;
        dst[dIdx + 1] = src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11;
        dst[dIdx + 2] = src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11;
        dst[dIdx + 3] = src[i00 + 3] * w00 + src[i10 + 3] * w10 + src[i01 + 3] * w01 + src[i11 + 3] * w11;
      }
    }

    ctx.putImageData(dstImg, 0, 0);
  }

  global.VibeGeometry = {
    rotate90,
    flipCanvas,
    cropCanvas,
    resizeCanvas,
    renderGeometryStage
  };
})(window);
