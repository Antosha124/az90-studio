(function (global) {
  'use strict';

  function clamp255(v) {
    return v < 0 ? 0 : (v > 255 ? 255 : v);
  }

  // Monotone Cubic Hermite (Fritsch-Carlson) LUT generator from control points [[x,y], ...]
  function buildCurveLUT(points) {
    const lut = new Uint8Array(256);
    if (!points || points.length < 2) {
      for (let i = 0; i < 256; i++) lut[i] = i;
      return lut;
    }
    const pts = points.slice().sort((a, b) => a[0] - b[0]);
    const n = pts.length;

    if (n === 2 && pts[0][0] === 0 && pts[0][1] === 0 && pts[1][0] === 255 && pts[1][1] === 255) {
      for (let i = 0; i < 256; i++) lut[i] = i;
      return lut;
    }

    const dx = new Float32Array(n - 1);
    const dy = new Float32Array(n - 1);
    const m = new Float32Array(n);

    for (let i = 0; i < n - 1; i++) {
      dx[i] = Math.max(1e-5, pts[i + 1][0] - pts[i][0]);
      dy[i] = pts[i + 1][1] - pts[i][1];
    }

    const slopes = new Float32Array(n - 1);
    for (let i = 0; i < n - 1; i++) slopes[i] = dy[i] / dx[i];

    m[0] = slopes[0];
    m[n - 1] = slopes[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (slopes[i - 1] * slopes[i] <= 0) {
        m[i] = 0;
      } else {
        m[i] = (slopes[i - 1] + slopes[i]) * 0.5;
      }
    }

    for (let i = 0; i < n - 1; i++) {
      if (Math.abs(slopes[i]) < 1e-6) {
        m[i] = 0;
        m[i + 1] = 0;
      } else {
        const a = m[i] / slopes[i];
        const b = m[i + 1] / slopes[i];
        const s = a * a + b * b;
        if (s > 9) {
          const t = 3 / Math.sqrt(s);
          m[i] = t * a * slopes[i];
          m[i + 1] = t * b * slopes[i];
        }
      }
    }

    let seg = 0;
    for (let x = 0; x < 256; x++) {
      if (x <= pts[0][0]) {
        lut[x] = clamp255(Math.round(pts[0][1]));
        continue;
      }
      if (x >= pts[n - 1][0]) {
        lut[x] = clamp255(Math.round(pts[n - 1][1]));
        continue;
      }
      while (seg < n - 2 && x > pts[seg + 1][0]) seg++;
      const h = dx[seg];
      const t = (x - pts[seg][0]) / h;
      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      const y = h00 * pts[seg][1] + h10 * h * m[seg] + h01 * pts[seg + 1][1] + h11 * h * m[seg + 1];
      lut[x] = clamp255(Math.round(y));
    }
    return lut;
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const min = r < g ? (r < b ? r : b) : (g < b ? g : b);
    let h = 0, s = 0;
    const l = (max + min) * 0.5;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return [h, s, l];
  }

  function hue2rgb(p, q, t) {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 0.5) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  }

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360 / 360;
    if (s <= 0) {
      const v = Math.round(l * 255);
      return [v, v, v];
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return [
      Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
      Math.round(hue2rgb(p, q, h) * 255),
      Math.round(hue2rgb(p, q, h - 1 / 3) * 255)
    ];
  }

  // O(W*H) 3-pass sliding-window box blur approximating Gaussian blur
  function fastBlurRGBA(src, w, h, sigma) {
    const out = new Uint8ClampedArray(src);
    if (sigma < 0.4 || w < 2 || h < 2) return out;
    const boxes = boxesForGauss(sigma, 3);
    const tmp = new Uint8ClampedArray(src.length);
    for (let i = 0; i < 3; i++) {
      const r = Math.max(0, (boxes[i] - 1) >> 1);
      if (r <= 0) continue;
      boxBlurH(out, tmp, w, h, r);
      boxBlurV(tmp, out, w, h, r);
    }
    return out;
  }

  function boxesForGauss(sigma, n) {
    const wIdeal = Math.sqrt((12 * sigma * sigma / n) + 1);
    let wl = Math.floor(wIdeal);
    if (wl % 2 === 0) wl--;
    const wu = wl + 2;
    const mIdeal = (12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4);
    const m = Math.round(mIdeal);
    const sizes = [];
    for (let i = 0; i < n; i++) sizes.push(i < m ? wl : wu);
    return sizes;
  }

  function boxBlurH(src, dst, w, h, r) {
    const iarr = 1 / (r + r + 1);
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let ti = row * 4;
      let li = ti;
      let ri = (row + Math.min(w - 1, r)) * 4;
      const fvR = src[ti], fvG = src[ti + 1], fvB = src[ti + 2], fvA = src[ti + 3];
      const lvIdx = (row + w - 1) * 4;
      const lvR = src[lvIdx], lvG = src[lvIdx + 1], lvB = src[lvIdx + 2], lvA = src[lvIdx + 3];
      let valR = (r + 1) * fvR, valG = (r + 1) * fvG, valB = (r + 1) * fvB, valA = (r + 1) * fvA;
      for (let j = 0; j < r; j++) {
        const idx = (row + Math.min(w - 1, j)) * 4;
        valR += src[idx]; valG += src[idx + 1]; valB += src[idx + 2]; valA += src[idx + 3];
      }
      for (let j = 0; j <= r; j++) {
        const rIdx = (row + Math.min(w - 1, j + r)) * 4;
        valR += src[rIdx] - fvR; valG += src[rIdx + 1] - fvG; valB += src[rIdx + 2] - fvB; valA += src[rIdx + 3] - fvA;
        if (j < w) {
          dst[ti] = valR * iarr; dst[ti + 1] = valG * iarr; dst[ti + 2] = valB * iarr; dst[ti + 3] = valA * iarr;
          ti += 4;
        }
      }
      for (let j = r + 1; j < w - r; j++) {
        valR += src[ri] - src[li]; valG += src[ri + 1] - src[li + 1]; valB += src[ri + 2] - src[li + 2]; valA += src[ri + 3] - src[li + 3];
        dst[ti] = valR * iarr; dst[ti + 1] = valG * iarr; dst[ti + 2] = valB * iarr; dst[ti + 3] = valA * iarr;
        li += 4; ri += 4; ti += 4;
      }
      for (let j = Math.max(r + 1, w - r); j < w; j++) {
        const lIdx = (row + Math.max(0, j - r - 1)) * 4;
        valR += lvR - src[lIdx]; valG += lvG - src[lIdx + 1]; valB += lvB - src[lIdx + 2]; valA += lvA - src[lIdx + 3];
        dst[ti] = valR * iarr; dst[ti + 1] = valG * iarr; dst[ti + 2] = valB * iarr; dst[ti + 3] = valA * iarr;
        ti += 4;
      }
    }
  }

  function boxBlurV(src, dst, w, h, r) {
    const iarr = 1 / (r + r + 1);
    const stride = w * 4;
    for (let x = 0; x < w; x++) {
      let ti = x * 4;
      let li = ti;
      let ri = ti + Math.min(h - 1, r) * stride;
      const fvR = src[ti], fvG = src[ti + 1], fvB = src[ti + 2], fvA = src[ti + 3];
      const lvIdx = ti + (h - 1) * stride;
      const lvR = src[lvIdx], lvG = src[lvIdx + 1], lvB = src[lvIdx + 2], lvA = src[lvIdx + 3];
      let valR = (r + 1) * fvR, valG = (r + 1) * fvG, valB = (r + 1) * fvB, valA = (r + 1) * fvA;
      for (let j = 0; j < r; j++) {
        const idx = ti + Math.min(h - 1, j) * stride;
        valR += src[idx]; valG += src[idx + 1]; valB += src[idx + 2]; valA += src[idx + 3];
      }
      for (let j = 0; j <= r; j++) {
        const rIdx = ti + Math.min(h - 1, j + r) * stride;
        valR += src[rIdx] - fvR; valG += src[rIdx + 1] - fvG; valB += src[rIdx + 2] - fvB; valA += src[rIdx + 3] - fvA;
        if (j < h) {
          dst[ti] = valR * iarr; dst[ti + 1] = valG * iarr; dst[ti + 2] = valB * iarr; dst[ti + 3] = valA * iarr;
          ti += stride;
        }
      }
      for (let j = r + 1; j < h - r; j++) {
        valR += src[ri] - src[li]; valG += src[ri + 1] - src[li + 1]; valB += src[ri + 2] - src[li + 2]; valA += src[ri + 3] - src[li + 3];
        dst[ti] = valR * iarr; dst[ti + 1] = valG * iarr; dst[ti + 2] = valB * iarr; dst[ti + 3] = valA * iarr;
        li += stride; ri += stride; ti += stride;
      }
      for (let j = Math.max(r + 1, h - r); j < h; j++) {
        const lIdx = x * 4 + Math.max(0, j - r - 1) * stride;
        valR += lvR - src[lIdx]; valG += lvG - src[lIdx + 1]; valB += lvB - src[lIdx + 2]; valA += lvA - src[lIdx + 3];
        dst[ti] = valR * iarr; dst[ti + 1] = valG * iarr; dst[ti + 2] = valB * iarr; dst[ti + 3] = valA * iarr;
        ti += stride;
      }
    }
  }

  // Edge-preserving bilateral approximation for Denoise
  function applyDenoise(data, w, h, amount) {
    const strength = amount / 100;
    const sigmaRange = 12 + strength * 48;
    const invTwoSigma2 = 1 / (2 * sigmaRange * sigmaRange);
    const src = new Uint8ClampedArray(data);
    const radius = amount > 55 ? 2 : 1;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const cR = src[idx], cG = src[idx + 1], cB = src[idx + 2];
        let sumR = cR, sumG = cG, sumB = cB, wSum = 1;

        for (let dy = -radius; dy <= radius; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -radius; dx <= radius; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            const nIdx = (ny * w + nx) * 4;
            const dR = src[nIdx] - cR;
            const dG = src[nIdx + 1] - cG;
            const dB = src[nIdx + 2] - cB;
            const dist2 = (dR * dR + dG * dG + dB * dB) * 0.3333;
            const weight = Math.exp(-dist2 * invTwoSigma2);
            sumR += src[nIdx] * weight;
            sumG += src[nIdx + 1] * weight;
            sumB += src[nIdx + 2] * weight;
            wSum += weight;
          }
        }
        const inv = 1 / wSum;
        data[idx] = cR + (sumR * inv - cR) * strength;
        data[idx + 1] = cG + (sumG * inv - cG) * strength;
        data[idx + 2] = cB + (sumB * inv - cB) * strength;
      }
    }
  }

  // Oil paint quantization mode filter
  function applyOilPaint(data, w, h, radius) {
    const src = new Uint8ClampedArray(data);
    const levels = 20;
    const intensityCount = new Int32Array(levels);
    const avgR = new Int32Array(levels);
    const avgG = new Int32Array(levels);
    const avgB = new Int32Array(levels);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        intensityCount.fill(0);
        avgR.fill(0); avgG.fill(0); avgB.fill(0);

        for (let dy = -radius; dy <= radius; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -radius; dx <= radius; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            const nIdx = (ny * w + nx) * 4;
            const r = src[nIdx], g = src[nIdx + 1], b = src[nIdx + 2];
            const cur = Math.min(levels - 1, (((r + g + b) / 3) * levels / 256) | 0);
            intensityCount[cur]++;
            avgR[cur] += r;
            avgG[cur] += g;
            avgB[cur] += b;
          }
        }
        let maxCount = 0, maxIdx = 0;
        for (let i = 0; i < levels; i++) {
          if (intensityCount[i] > maxCount) {
            maxCount = intensityCount[i];
            maxIdx = i;
          }
        }
        const idx = (y * w + x) * 4;
        if (maxCount > 0) {
          data[idx] = avgR[maxIdx] / maxCount;
          data[idx + 1] = avgG[maxIdx] / maxCount;
          data[idx + 2] = avgB[maxIdx] / maxCount;
        }
      }
    }
  }

  // Sobel edge detection & Emboss convolution filters
  function applyEdgeDetect(data, w, h, amount) {
    const src = new Uint8ClampedArray(data);
    const mix = amount / 100;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        let gx = 0, gy = 0;
        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            const idx = ((y + ky) * w + (x + kx)) * 4;
            const lum = 0.299 * src[idx] + 0.587 * src[idx + 1] + 0.114 * src[idx + 2];
            const wx = kx * (ky === 0 ? 2 : 1);
            const wy = ky * (kx === 0 ? 2 : 1);
            gx += lum * wx;
            gy += lum * wy;
          }
        }
        const mag = Math.min(255, Math.sqrt(gx * gx + gy * gy));
        const idx = (y * w + x) * 4;
        data[idx] = src[idx] * (1 - mix) + mag * mix;
        data[idx + 1] = src[idx + 1] * (1 - mix) + mag * mix;
        data[idx + 2] = src[idx + 2] * (1 - mix) + mag * mix;
      }
    }
  }

  function applyEmboss(data, w, h, amount) {
    const src = new Uint8ClampedArray(data);
    const mix = amount / 100;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const tl = ((y - 1) * w + (x - 1)) * 4;
        const br = ((y + 1) * w + (x + 1)) * 4;
        const idx = (y * w + x) * 4;
        const er = clamp255(128 + (src[br] - src[tl]) * 1.6);
        const eg = clamp255(128 + (src[br + 1] - src[tl + 1]) * 1.6);
        const eb = clamp255(128 + (src[br + 2] - src[tl + 2]) * 1.6);
        data[idx] = src[idx] * (1 - mix) + er * mix;
        data[idx + 1] = src[idx + 1] * (1 - mix) + eg * mix;
        data[idx + 2] = src[idx + 2] * (1 - mix) + eb * mix;
      }
    }
  }

  function applyPixelate(data, w, h, blockSize) {
    const bs = Math.max(2, Math.round(blockSize));
    for (let by = 0; by < h; by += bs) {
      for (let bx = 0; bx < w; bx += bs) {
        const ey = Math.min(h, by + bs);
        const ex = Math.min(w, bx + bs);
        let r = 0, g = 0, b = 0, count = 0;
        for (let y = by; y < ey; y++) {
          for (let x = bx; x < ex; x++) {
            const idx = (y * w + x) * 4;
            r += data[idx]; g += data[idx + 1]; b += data[idx + 2];
            count++;
          }
        }
        r = (r / count) | 0;
        g = (g / count) | 0;
        b = (b / count) | 0;
        for (let y = by; y < ey; y++) {
          for (let x = bx; x < ex; x++) {
            const idx = (y * w + x) * 4;
            data[idx] = r; data[idx + 1] = g; data[idx + 2] = b;
          }
        }
      }
    }
  }

  function applyChromaticAberration(data, w, h, shiftPx) {
    const s = Math.round(shiftPx);
    if (s <= 0) return;
    const src = new Uint8ClampedArray(data);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const rx = Math.max(0, Math.min(w - 1, x - s));
        const bx = Math.max(0, Math.min(w - 1, x + s));
        data[idx] = src[(y * w + rx) * 4];
        data[idx + 2] = src[(y * w + bx) * 4 + 2];
      }
    }
  }

  function hasHslEdits(hsl) {
    for (const key in hsl) {
      const b = hsl[key];
      if (b.h !== 0 || b.s !== 0 || b.l !== 0) return true;
    }
    return false;
  }

  // Auto-enhance computes optimal contrast, exposure, shadows, highlights from image quantiles
  function computeAutoEnhance(imageData) {
    const d = imageData.data;
    const hist = new Uint32Array(256);
    const total = d.length / 4;
    let sumLum = 0;
    for (let i = 0; i < d.length; i += 4) {
      const lum = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
      hist[lum]++;
      sumLum += lum;
    }
    let acc = 0, p1 = 0, p99 = 255;
    for (let i = 0; i < 256; i++) {
      acc += hist[i];
      if (acc >= total * 0.015) { p1 = i; break; }
    }
    acc = 0;
    for (let i = 255; i >= 0; i--) {
      acc += hist[i];
      if (acc >= total * 0.015) { p99 = i; break; }
    }
    const mean = sumLum / Math.max(1, total);
    const spread = Math.max(30, p99 - p1);
    const contrastBoost = Math.round(Math.max(-10, Math.min(38, (215 - spread) * 0.35)));
    const expBoost = Number(Math.max(-0.6, Math.min(0.7, (124 - mean) / 140)).toFixed(2));
    const shadowsBoost = p1 < 18 ? 18 : 0;
    const highlightsBoost = p99 > 242 ? -18 : 0;
    return {
      exposure: expBoost,
      contrast: contrastBoost,
      shadows: shadowsBoost,
      highlights: highlightsBoost,
      vibrance: 16,
      clarity: 10
    };
  }

  // Main Non-Destructive Pixel Pipeline
  function processImageData(srcImageData, adj, scaleFactor) {
    const w = srcImageData.width;
    const h = srcImageData.height;
    const data = new Uint8ClampedArray(srcImageData.data);
    const len = data.length;
    const sf = scaleFactor || 1;

    // 1. Denoise first (clean sensor noise before sharpening/contrast)
    if (adj.denoise > 0) {
      applyDenoise(data, w, h, adj.denoise);
    }

    // 2. Build Curve LUTs
    const lutRGB = buildCurveLUT(adj.curves.rgb);
    const lutR = buildCurveLUT(adj.curves.r);
    const lutG = buildCurveLUT(adj.curves.g);
    const lutB = buildCurveLUT(adj.curves.b);

    // Precompute scalar parameters
    const expMult = Math.pow(2, adj.exposure);
    const brightOffset = adj.brightness * 1.15;
    const contrastFactor = (259 * (adj.contrast * 1.8 + 255)) / (255 * (259 - adj.contrast * 1.8));
    const hasContrast = adj.contrast !== 0;

    const dehazeAmt = adj.dehaze / 100;
    const tempShift = adj.temp * 0.65;
    const tintShift = adj.tint * 0.55;
    const satMult = 1 + adj.saturation / 100;
    const vibAmt = adj.vibrance / 100;
    const hueShift = adj.hue;

    const useHsl = hasHslEdits(adj.hsl) || hueShift !== 0;
    const bands = global.VibeCatalog.HSL_BANDS;

    const splitShAmt = adj.splitShadowAmt / 100;
    const splitHiAmt = adj.splitHighlightAmt / 100;
    const splitShRgb = splitShAmt > 0 ? hslToRgb(adj.splitShadowHue, 0.75, 0.5) : null;
    const splitHiRgb = splitHiAmt > 0 ? hslToRgb(adj.splitHighlightHue, 0.75, 0.5) : null;

    const sepiaAmt = adj.sepia / 100;
    const invertAmt = adj.invert / 100;
    const posterizeLevels = adj.posterize > 0 ? Math.max(2, Math.round(24 - (adj.posterize / 100) * 22)) : 0;
    const solarizeThresh = adj.solarize > 0 ? Math.round(255 - (adj.solarize / 100) * 190) : 256;

    const bwActive = Boolean(adj.bwMode);
    const bwSum = Math.max(1, Math.abs(adj.bwRed) + Math.abs(adj.bwGreen) + Math.abs(adj.bwBlue));
    const bwWR = adj.bwRed / bwSum, bwWG = adj.bwGreen / bwSum, bwWB = adj.bwBlue / bwSum;

    const duoAmt = (adj.duotoneAmt || 0) / 100;
    const duoDark = duoAmt > 0 ? hexToRgb(adj.duotoneDark || '#1e1b4b') : null;
    const duoLight = duoAmt > 0 ? hexToRgb(adj.duotoneLight || '#f97316') : null;

    // 3. Per-pixel Tone + Color + Style Pass
    for (let i = 0; i < len; i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];

      // Temperature & Tint
      if (tempShift !== 0 || tintShift !== 0) {
        r += tempShift + tintShift * 0.4;
        g += tempShift * 0.12 - tintShift * 0.7;
        b -= tempShift - tintShift * 0.4;
      }

      // Exposure & Brightness
      if (adj.exposure !== 0) {
        r *= expMult;
        g *= expMult;
        b *= expMult;
      }
      if (brightOffset !== 0) {
        r += brightOffset;
        g += brightOffset;
        b += brightOffset;
      }

      // Highlights / Shadows / Whites / Blacks
      if (adj.highlights !== 0 || adj.shadows !== 0 || adj.whites !== 0 || adj.blacks !== 0) {
        const lum = Math.max(0, Math.min(1, (0.299 * r + 0.587 * g + 0.114 * b) / 255));
        let delta = 0;
        if (adj.shadows !== 0) {
          delta += Math.pow(1 - lum, 2.2) * (adj.shadows * 1.1);
        }
        if (adj.highlights !== 0) {
          delta += Math.pow(lum, 2.2) * (adj.highlights * 1.1);
        }
        if (adj.whites !== 0) {
          delta += Math.max(0, (lum - 0.65) / 0.35) * (adj.whites * 0.85);
        }
        if (adj.blacks !== 0) {
          delta += Math.max(0, (0.35 - lum) / 0.35) * (adj.blacks * 0.85);
        }
        r += delta; g += delta; b += delta;
      }

      // Dehaze (black-point veil removal + contrast + subtle color boost)
      if (dehazeAmt !== 0) {
        if (dehazeAmt > 0) {
          const lift = dehazeAmt * 26;
          const scale = 1 + dehazeAmt * 0.25;
          r = (r - lift) * scale;
          g = (g - lift) * scale;
          b = (b - lift) * scale;
        } else {
          const haze = -dehazeAmt * 65;
          r = r * (1 + dehazeAmt * 0.35) + haze;
          g = g * (1 + dehazeAmt * 0.35) + haze;
          b = b * (1 + dehazeAmt * 0.35) + haze;
        }
      }

      // Contrast
      if (hasContrast) {
        r = (r - 128) * contrastFactor + 128;
        g = (g - 128) * contrastFactor + 128;
        b = (b - 128) * contrastFactor + 128;
      }

      r = clamp255(r);
      g = clamp255(g);
      b = clamp255(b);

      // Tone Curves LUT
      r = lutRGB[lutR[r | 0]];
      g = lutRGB[lutG[g | 0]];
      b = lutRGB[lutB[b | 0]];

      // Vibrance (smart saturation preserving skin tones)
      if (vibAmt !== 0) {
        const mx = Math.max(r, g, b);
        const mn = Math.min(r, g, b);
        const sat = (mx - mn) / 255;
        const avg = (r + g + b) / 3;
        // Protect skin orange hues slightly when boosting vibrance
        const skinProtect = (r > g && g > b && (r - b) > 20) ? 0.55 : 1;
        const amt = vibAmt * (1 - sat) * skinProtect;
        r = clamp255(r + (r - avg) * amt);
        g = clamp255(g + (g - avg) * amt);
        b = clamp255(b + (b - avg) * amt);
      }

      // Saturation
      if (adj.saturation !== 0) {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        r = clamp255(lum + (r - lum) * satMult);
        g = clamp255(lum + (g - lum) * satMult);
        b = clamp255(lum + (b - lum) * satMult);
      }

      // HSL Mixer & Hue Rotate
      if (useHsl) {
        let [hVal, sVal, lVal] = rgbToHsl(r, g, b);
        if (sVal > 0.02) {
          let dh = hueShift;
          let ds = 0;
          let dl = 0;
          for (let bi = 0; bi < bands.length; bi++) {
            const band = bands[bi];
            const bAdj = adj.hsl[band.id];
            if (bAdj.h === 0 && bAdj.s === 0 && bAdj.l === 0) continue;
            let diff = Math.abs(hVal - band.center);
            if (diff > 180) diff = 360 - diff;
            if (diff < band.width) {
              const weight = 0.5 * (1 + Math.cos(Math.PI * diff / band.width));
              dh += bAdj.h * weight;
              ds += (bAdj.s / 100) * weight;
              dl += (bAdj.l / 200) * weight;
            }
          }
          hVal = ((hVal + dh) % 360 + 360) % 360;
          sVal = Math.max(0, Math.min(1, sVal * (1 + ds)));
          lVal = Math.max(0, Math.min(1, lVal + dl));
          [r, g, b] = hslToRgb(hVal, sVal, lVal);
        }
      }

      // Split Toning
      if (splitShRgb || splitHiRgb) {
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const bal = 0.5 + adj.splitBalance / 250;
        if (splitShRgb && lum < bal) {
          const wSh = Math.pow(1 - lum / Math.max(0.05, bal), 1.4) * splitShAmt * 0.45;
          r = r * (1 - wSh) + splitShRgb[0] * wSh;
          g = g * (1 - wSh) + splitShRgb[1] * wSh;
          b = b * (1 - wSh) + splitShRgb[2] * wSh;
        }
        if (splitHiRgb && lum >= bal) {
          const wHi = Math.pow((lum - bal) / Math.max(0.05, 1 - bal), 1.4) * splitHiAmt * 0.45;
          r = r * (1 - wHi) + splitHiRgb[0] * wHi;
          g = g * (1 - wHi) + splitHiRgb[1] * wHi;
          b = b * (1 - wHi) + splitHiRgb[2] * wHi;
        }
      }

      // B&W Channel Mixer
      if (bwActive) {
        const gray = clamp255(r * bwWR + g * bwWG + b * bwWB);
        r = g = b = gray;
      }

      // Duotone Gradient Map
      if (duoAmt > 0 && duoDark && duoLight) {
        const lum = Math.max(0, Math.min(1, (0.299 * r + 0.587 * g + 0.114 * b) / 255));
        const dr = duoDark[0] + (duoLight[0] - duoDark[0]) * lum;
        const dg = duoDark[1] + (duoLight[1] - duoDark[1]) * lum;
        const db = duoDark[2] + (duoLight[2] - duoDark[2]) * lum;
        r = r * (1 - duoAmt) + dr * duoAmt;
        g = g * (1 - duoAmt) + dg * duoAmt;
        b = b * (1 - duoAmt) + db * duoAmt;
      }

      // Sepia
      if (sepiaAmt > 0) {
        const sr = Math.min(255, r * 0.393 + g * 0.769 + b * 0.189);
        const sg = Math.min(255, r * 0.349 + g * 0.686 + b * 0.168);
        const sb = Math.min(255, r * 0.272 + g * 0.534 + b * 0.131);
        r = r * (1 - sepiaAmt) + sr * sepiaAmt;
        g = g * (1 - sepiaAmt) + sg * sepiaAmt;
        b = b * (1 - sepiaAmt) + sb * sepiaAmt;
      }

      // Solarize
      if (adj.solarize > 0) {
        if (r > solarizeThresh) r = 255 - r;
        if (g > solarizeThresh) g = 255 - g;
        if (b > solarizeThresh) b = 255 - b;
      }

      // Posterize
      if (posterizeLevels > 0) {
        const step = 255 / (posterizeLevels - 1);
        r = Math.round(r / step) * step;
        g = Math.round(g / step) * step;
        b = Math.round(b / step) * step;
      }

      // Threshold (Binary B&W)
      if (adj.threshold > 0) {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const bw = lum >= adj.threshold ? 255 : 0;
        r = g = b = bw;
      }

      // Invert
      if (invertAmt > 0) {
        r = r * (1 - invertAmt) + (255 - r) * invertAmt;
        g = g * (1 - invertAmt) + (255 - g) * invertAmt;
        b = b * (1 - invertAmt) + (255 - b) * invertAmt;
      }

      data[i] = clamp255(r);
      data[i + 1] = clamp255(g);
      data[i + 2] = clamp255(b);
    }

    // 4. Spatial Detail Filters: Sharpen & Clarity
    if (adj.clarity !== 0) {
      const blurClarity = fastBlurRGBA(data, w, h, Math.max(2, 10 * sf));
      const amt = (adj.clarity / 100) * 1.15;
      for (let i = 0; i < len; i += 4) {
        const lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
        const midMask = 1 - Math.abs(2 * lum - 1);
        const factor = amt * (0.4 + 0.6 * midMask);
        data[i] = clamp255(data[i] + (data[i] - blurClarity[i]) * factor);
        data[i + 1] = clamp255(data[i + 1] + (data[i + 1] - blurClarity[i + 1]) * factor);
        data[i + 2] = clamp255(data[i + 2] + (data[i + 2] - blurClarity[i + 2]) * factor);
      }
    }

    if (adj.sharpen > 0) {
      const blurSharp = fastBlurRGBA(data, w, h, Math.max(0.8, 1.3 * sf));
      const amt = (adj.sharpen / 100) * 1.9;
      for (let i = 0; i < len; i += 4) {
        data[i] = clamp255(data[i] + (data[i] - blurSharp[i]) * amt);
        data[i + 1] = clamp255(data[i + 1] + (data[i + 1] - blurSharp[i + 1]) * amt);
        data[i + 2] = clamp255(data[i + 2] + (data[i + 2] - blurSharp[i + 2]) * amt);
      }
    }

    // 5. Artistic Spatial Filters
    if (adj.oilPaint > 0) {
      applyOilPaint(data, w, h, Math.min(4, Math.max(1, Math.round(adj.oilPaint * sf))));
    }

    if (adj.pixelate > 1) {
      applyPixelate(data, w, h, Math.max(2, adj.pixelate * sf));
    }

    if (adj.edgeDetect > 0) {
      applyEdgeDetect(data, w, h, adj.edgeDetect);
    }

    if (adj.emboss > 0) {
      applyEmboss(data, w, h, adj.emboss);
    }

    if (adj.chromatic > 0) {
      applyChromaticAberration(data, w, h, Math.max(1, adj.chromatic * sf));
    }

    // 6. Gaussian Blur / Tilt-Shift / Glow
    if (adj.blur > 0) {
      const blurred = fastBlurRGBA(data, w, h, adj.blur * sf);
      data.set(blurred);
    }

    if (adj.tiltShift > 0) {
      const blurTS = fastBlurRGBA(data, w, h, Math.max(2, (adj.tiltShift / 100) * 14 * sf));
      const cx = w * 0.5;
      const cy = h * 0.5;
      const maxR = Math.sqrt(cx * cx + cy * cy);
      const sharpR = (adj.tiltShiftRadius / 100) * maxR * 0.7;
      const feather = maxR * 0.38;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const dx = x - cx;
          const dy = y - cy;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist <= sharpR) continue;
          const t = Math.min(1, (dist - sharpR) / feather);
          const smooth = t * t * (3 - 2 * t);
          const idx = (y * w + x) * 4;
          data[idx] = data[idx] * (1 - smooth) + blurTS[idx] * smooth;
          data[idx + 1] = data[idx + 1] * (1 - smooth) + blurTS[idx + 1] * smooth;
          data[idx + 2] = data[idx + 2] * (1 - smooth) + blurTS[idx + 2] * smooth;
        }
      }
    }

    if (adj.glow > 0) {
      const brightOnly = new Uint8ClampedArray(len);
      for (let i = 0; i < len; i += 4) {
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        if (lum > 140) {
          const k = (lum - 140) / 115;
          brightOnly[i] = data[i] * k;
          brightOnly[i + 1] = data[i + 1] * k;
          brightOnly[i + 2] = data[i + 2] * k;
          brightOnly[i + 3] = 255;
        }
      }
      const glowMap = fastBlurRGBA(brightOnly, w, h, Math.max(3, 14 * sf));
      const gAmt = (adj.glow / 100) * 1.1;
      for (let i = 0; i < len; i += 4) {
        // Screen-like blend
        data[i] = clamp255(data[i] + glowMap[i] * gAmt * (1 - data[i] / 255));
        data[i + 1] = clamp255(data[i + 1] + glowMap[i + 1] * gAmt * (1 - data[i + 1] / 255));
        data[i + 2] = clamp255(data[i + 2] + glowMap[i + 2] * gAmt * (1 - data[i + 2] / 255));
      }
    }

    // 7. Vignette & Film Grain
    if (adj.vignette !== 0) {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const invMax = 1 / Math.sqrt(cx * cx + cy * cy);
      const strength = adj.vignette / 100;
      for (let y = 0; y < h; y++) {
        const dy = (y - cy) * invMax;
        for (let x = 0; x < w; x++) {
          const dx = (x - cx) * invMax;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const falloff = Math.max(0, (dist - 0.32) / 0.68);
          const v = falloff * falloff;
          if (v <= 0) continue;
          const idx = (y * w + x) * 4;
          if (strength > 0) {
            const mult = 1 - v * strength * 0.85;
            data[idx] *= mult; data[idx + 1] *= mult; data[idx + 2] *= mult;
          } else {
            const add = v * (-strength) * 140;
            data[idx] = clamp255(data[idx] + add);
            data[idx + 1] = clamp255(data[idx + 1] + add);
            data[idx + 2] = clamp255(data[idx + 2] + add);
          }
        }
      }
    }

    if (adj.grain > 0) {
      const gStrength = adj.grain * 0.65;
      let seed = 2463534242;
      for (let i = 0; i < len; i += 4) {
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        const rand = ((seed >>> 0) / 4294967295) - 0.5;
        const n = rand * gStrength;
        data[i] = clamp255(data[i] + n);
        data[i + 1] = clamp255(data[i + 1] + n);
        data[i + 2] = clamp255(data[i + 2] + n);
      }
    }

    // 8. Mirror Symmetry, Scanlines, Halftone & Light Leak
    if (adj.mirrorMode && adj.mirrorMode !== 'none') {
      applyMirrorSymmetry(data, w, h, adj.mirrorMode);
    }

    if (adj.scanlines > 0) {
      const strength = (adj.scanlines / 100) * 0.58;
      const pitch = Math.max(2, Math.round(3 * sf));
      for (let y = 0; y < h; y++) {
        if (y % pitch === 0) {
          const mult = 1 - strength;
          const rowStart = y * w * 4;
          for (let x = 0; x < w; x++) {
            const idx = rowStart + x * 4;
            data[idx] *= mult;
            data[idx + 1] *= mult;
            data[idx + 2] *= mult;
          }
        }
      }
    }

    if (adj.halftone > 0) {
      applyHalftone(data, w, h, adj.halftone, sf);
    }

    if (adj.lightLeak > 0) {
      const leakAmt = (adj.lightLeak / 100) * 0.85;
      for (let y = 0; y < h; y++) {
        const ny = y / Math.max(1, h - 1);
        for (let x = 0; x < w; x++) {
          const nx = x / Math.max(1, w - 1);
          // Warm diagonal flare from top-left and warm magenta corner from bottom-right
          const d1 = Math.max(0, 1 - Math.hypot(nx - 0.12, ny - 0.18) * 1.45);
          const d2 = Math.max(0, 1 - Math.hypot(nx - 0.92, ny - 0.85) * 1.7);
          if (d1 <= 0 && d2 <= 0) continue;
          const idx = (y * w + x) * 4;
          const addR = (d1 * 255 + d2 * 235) * leakAmt;
          const addG = (d1 * 135 + d2 * 55) * leakAmt;
          const addB = (d1 * 35 + d2 * 145) * leakAmt;
          data[idx] = clamp255(data[idx] + addR * (1 - data[idx] / 255));
          data[idx + 1] = clamp255(data[idx + 1] + addG * (1 - data[idx + 1] / 255));
          data[idx + 2] = clamp255(data[idx + 2] + addB * (1 - data[idx + 2] / 255));
        }
      }
    }

    return new ImageData(data, w, h);
  }

  function hexToRgb(hex) {
    const h = (hex || '#000000').replace('#', '');
    return [
      parseInt(h.substring(0, 2), 16) || 0,
      parseInt(h.substring(2, 4), 16) || 0,
      parseInt(h.substring(4, 6), 16) || 0
    ];
  }

  function applyMirrorSymmetry(data, w, h, mode) {
    const halfW = w >> 1;
    const halfH = h >> 1;
    if (mode === 'h' || mode === 'quad') {
      for (let y = 0; y < h; y++) {
        for (let x = halfW; x < w; x++) {
          const sx = Math.max(0, w - 1 - x);
          const dIdx = (y * w + x) * 4;
          const sIdx = (y * w + sx) * 4;
          data[dIdx] = data[sIdx];
          data[dIdx + 1] = data[sIdx + 1];
          data[dIdx + 2] = data[sIdx + 2];
        }
      }
    }
    if (mode === 'v' || mode === 'quad') {
      for (let y = halfH; y < h; y++) {
        const sy = Math.max(0, h - 1 - y);
        for (let x = 0; x < w; x++) {
          const dIdx = (y * w + x) * 4;
          const sIdx = (sy * w + x) * 4;
          data[dIdx] = data[sIdx];
          data[dIdx + 1] = data[sIdx + 1];
          data[dIdx + 2] = data[sIdx + 2];
        }
      }
    }
  }

  function applyHalftone(data, w, h, amount, sf) {
    const mix = amount / 100;
    const cell = Math.max(4, Math.round(7 * sf));
    const half = cell * 0.5;
    for (let cy = 0; cy < h; cy += cell) {
      for (let cx = 0; cx < w; cx += cell) {
        const sy = Math.min(h - 1, cy + (cell >> 1));
        const sx = Math.min(w - 1, cx + (cell >> 1));
        const cIdx = (sy * w + sx) * 4;
        const lum = (0.299 * data[cIdx] + 0.587 * data[cIdx + 1] + 0.114 * data[cIdx + 2]) / 255;
        const dotR = (1 - lum) * half * 1.15;
        const ey = Math.min(h, cy + cell);
        const ex = Math.min(w, cx + cell);
        for (let y = cy; y < ey; y++) {
          const dy = y - (cy + half);
          for (let x = cx; x < ex; x++) {
            const dx = x - (cx + half);
            const dist = Math.sqrt(dx * dx + dy * dy);
            const target = dist <= dotR ? 18 : 244;
            const idx = (y * w + x) * 4;
            data[idx] = data[idx] * (1 - mix) + target * mix;
            data[idx + 1] = data[idx + 1] * (1 - mix) + target * mix;
            data[idx + 2] = data[idx + 2] * (1 - mix) + target * mix;
          }
        }
      }
    }
  }

  function extractDominantPalette(imageData, count) {
    const d = imageData.data;
    const buckets = new Map();
    const step = Math.max(4, Math.floor(d.length / 8000) * 4);
    for (let i = 0; i < d.length; i += step) {
      // Quantize to 24-level steps
      const r = Math.min(240, (d[i] >> 4) << 4);
      const g = Math.min(240, (d[i + 1] >> 4) << 4);
      const b = Math.min(240, (d[i + 2] >> 4) << 4);
      const key = (r << 16) | (g << 8) | b;
      buckets.set(key, (buckets.get(key) || 0) + 1);
    }
    const sorted = Array.from(buckets.entries()).sort((a, b) => b[1] - a[1]);
    const picked = [];
    for (const [key] of sorted) {
      const r = (key >> 16) & 255;
      const g = (key >> 8) & 255;
      const b = key & 255;
      // Avoid near-duplicate swatches
      const tooClose = picked.some((p) => Math.hypot(p[0] - r, p[1] - g, p[2] - b) < 48);
      if (!tooClose) {
        picked.push([r, g, b]);
        if (picked.length >= (count || 5)) break;
      }
    }
    return picked.map(([r, g, b]) => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''));
  }

  global.VibeFilters = {
    buildCurveLUT,
    fastBlurRGBA,
    computeAutoEnhance,
    processImageData,
    extractDominantPalette
  };
})(window);
