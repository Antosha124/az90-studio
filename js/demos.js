(function (global) {
  'use strict';

  function generateDemoCanvas(type) {
    const w = 1280;
    const h = 860;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    if (type === 'landscape') {
      drawLandscape(ctx, w, h);
    } else if (type === 'portrait') {
      drawPortrait(ctx, w, h);
    } else {
      drawNeon(ctx, w, h);
    }
    return canvas;
  }

  function drawLandscape(ctx, w, h) {
    // Sunset Sky
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
    sky.addColorStop(0, '#102143');
    sky.addColorStop(0.35, '#3b4f7c');
    sky.addColorStop(0.68, '#c66b5c');
    sky.addColorStop(1, '#f7c587');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.65);

    // Sun & atmospheric glow
    const sunX = w * 0.62;
    const sunY = h * 0.43;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 340);
    sunGlow.addColorStop(0, 'rgba(255, 248, 220, 1)');
    sunGlow.addColorStop(0.18, 'rgba(255, 205, 115, 0.85)');
    sunGlow.addColorStop(0.5, 'rgba(244, 130, 86, 0.28)');
    sunGlow.addColorStop(1, 'rgba(244, 130, 86, 0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, w, h);

    // Soft clouds
    ctx.fillStyle = 'rgba(255, 232, 205, 0.22)';
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.ellipse(140 + i * 165, 110 + (i % 3) * 48, 120 + (i % 2) * 50, 22, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant hazy mountains
    drawRidge(ctx, w, h, h * 0.48, 95, '#596387', 11);
    // Mist layer
    const mist = ctx.createLinearGradient(0, h * 0.42, 0, h * 0.64);
    mist.addColorStop(0, 'rgba(255, 218, 185, 0.05)');
    mist.addColorStop(1, 'rgba(255, 224, 198, 0.45)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, h * 0.42, w, h * 0.24);

    // Mid mountains
    drawRidge(ctx, w, h, h * 0.54, 120, '#363f5b', 27);
    // Near dark ridge
    drawRidge(ctx, w, h, h * 0.61, 80, '#1f2536', 43);

    // Reflective Lake
    const lakeY = h * 0.64;
    const lake = ctx.createLinearGradient(0, lakeY, 0, h);
    lake.addColorStop(0, '#c88369');
    lake.addColorStop(0.25, '#4c5876');
    lake.addColorStop(0.75, '#1d273b');
    lake.addColorStop(1, '#0e1421');
    ctx.fillStyle = lake;
    ctx.fillRect(0, lakeY, w, h - lakeY);

    // Sun reflection ripples
    for (let y = lakeY + 8; y < h; y += 6) {
      const spread = 24 + (y - lakeY) * 0.36;
      const alpha = Math.max(0.05, 0.55 - (y - lakeY) / (h - lakeY) * 0.5);
      ctx.fillStyle = `rgba(255, 220, 145, ${alpha.toFixed(2)})`;
      const shift = Math.sin(y * 0.35) * 16;
      ctx.fillRect(sunX - spread / 2 + shift, y, spread, 3);
    }

    // Foreground shore + pine silhouettes
    ctx.fillStyle = '#0d111a';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.72);
    ctx.quadraticCurveTo(w * 0.24, h * 0.79, w * 0.42, h);
    ctx.closePath();
    ctx.fill();

    for (let i = 0; i < 14; i++) {
      const tx = 24 + i * 30;
      const ty = h * 0.75 + (i % 3) * 12;
      const th = 70 + (i % 4) * 28;
      drawPine(ctx, tx, ty, th, '#0b0e16');
    }
  }

  function drawRidge(ctx, w, h, baseY, amp, color, seed) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.66);
    for (let x = 0; x <= w; x += 18) {
      const n =
        Math.sin(x * 0.006 + seed) * amp * 0.6 +
        Math.sin(x * 0.017 + seed * 2) * amp * 0.28 +
        Math.cos(x * 0.041 + seed) * amp * 0.12;
      ctx.lineTo(x, baseY - Math.abs(n));
    }
    ctx.lineTo(w, h * 0.66);
    ctx.closePath();
    ctx.fill();
  }

  function drawPine(ctx, x, y, height, color) {
    ctx.fillStyle = color;
    for (let layer = 0; layer < 4; layer++) {
      const top = y - height + layer * (height * 0.2);
      const width = 12 + layer * 8;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x - width, top + height * 0.34);
      ctx.lineTo(x + width, top + height * 0.34);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawPortrait(ctx, w, h) {
    // Warm studio backdrop
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 40, w * 0.5, h * 0.48, 720);
    bg.addColorStop(0, '#3e4c63');
    bg.addColorStop(0.55, '#202634');
    bg.addColorStop(1, '#0f1218');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Bokeh lights
    const bokehs = [
      [210, 190, 58, 'rgba(255, 196, 118, 0.22)'],
      [980, 160, 74, 'rgba(110, 205, 255, 0.18)'],
      [1080, 390, 48, 'rgba(255, 142, 168, 0.2)'],
      [160, 520, 66, 'rgba(255, 215, 150, 0.16)'],
      [880, 620, 52, 'rgba(130, 220, 255, 0.16)']
    ];
    for (const [bx, by, br, col] of bokehs) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }

    const cx = w * 0.5;
    // Shoulders / jacket
    const coat = ctx.createLinearGradient(cx - 220, h * 0.65, cx + 220, h);
    coat.addColorStop(0, '#2a5a6e');
    coat.addColorStop(1, '#162c3a');
    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.moveTo(cx - 280, h);
    ctx.quadraticCurveTo(cx - 250, h * 0.67, cx - 80, h * 0.64);
    ctx.lineTo(cx + 80, h * 0.64);
    ctx.quadraticCurveTo(cx + 250, h * 0.67, cx + 280, h);
    ctx.closePath();
    ctx.fill();

    // Neck
    ctx.fillStyle = '#cf9776';
    ctx.fillRect(cx - 48, h * 0.51, 96, 130);

    // Back hair
    ctx.fillStyle = '#2c1d18';
    ctx.beginPath();
    ctx.ellipse(cx, h * 0.37, 154, 188, 0, 0, Math.PI * 2);
    ctx.fill();

    // Face with studio key-light gradient
    const skin = ctx.createRadialGradient(cx - 34, h * 0.36, 20, cx, h * 0.4, 170);
    skin.addColorStop(0, '#f3c6a7');
    skin.addColorStop(0.65, '#dfab89');
    skin.addColorStop(1, '#ba8161');
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(cx, h * 0.39, 122, 152, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle cheek warmth
    ctx.fillStyle = 'rgba(226, 114, 102, 0.22)';
    ctx.beginPath();
    ctx.ellipse(cx - 64, h * 0.43, 30, 18, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 64, h * 0.43, 30, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    drawEye(ctx, cx - 48, h * 0.37);
    drawEye(ctx, cx + 48, h * 0.37);

    // Eyebrows
    ctx.strokeStyle = '#31201a';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 76, h * 0.325);
    ctx.quadraticCurveTo(cx - 48, h * 0.31, cx - 22, h * 0.325);
    ctx.moveTo(cx + 22, h * 0.325);
    ctx.quadraticCurveTo(cx + 48, h * 0.31, cx + 76, h * 0.325);
    ctx.stroke();

    // Nose bridge shadow
    ctx.strokeStyle = 'rgba(155, 95, 70, 0.45)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx - 4, h * 0.38);
    ctx.quadraticCurveTo(cx - 10, h * 0.43, cx + 2, h * 0.445);
    ctx.stroke();

    // Lips
    ctx.fillStyle = '#c45e5e';
    ctx.beginPath();
    ctx.ellipse(cx, h * 0.495, 36, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Hair bangs / volume
    ctx.fillStyle = '#36231d';
    ctx.beginPath();
    ctx.moveTo(cx - 132, h * 0.34);
    ctx.quadraticCurveTo(cx - 60, h * 0.21, cx + 20, h * 0.25);
    ctx.quadraticCurveTo(cx + 100, h * 0.22, cx + 132, h * 0.34);
    ctx.quadraticCurveTo(cx + 105, h * 0.17, cx, h * 0.17);
    ctx.quadraticCurveTo(cx - 110, h * 0.17, cx - 132, h * 0.34);
    ctx.closePath();
    ctx.fill();

    // Rim light on hair
    ctx.strokeStyle = 'rgba(130, 215, 255, 0.35)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, h * 0.36, 148, -2.5, -0.6);
    ctx.stroke();
  }

  function drawEye(ctx, x, y) {
    ctx.fillStyle = '#f8f9fb';
    ctx.beginPath();
    ctx.ellipse(x, y, 22, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3e6e7a';
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#11151d';
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x - 3, y - 3, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawNeon(ctx, w, h) {
    // Deep night sky
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
    sky.addColorStop(0, '#070913');
    sky.addColorStop(0.6, '#14172b');
    sky.addColorStop(1, '#261737');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.72);

    // Buildings in perspective
    const buildings = [
      [40, 120, 220, 500, '#101424'],
      [280, 70, 250, 550, '#14192e'],
      [560, 150, 190, 470, '#0e1322'],
      [780, 60, 230, 560, '#161b32'],
      [1030, 130, 210, 490, '#111528']
    ];
    for (const [bx, by, bw, bh, col] of buildings) {
      ctx.fillStyle = col;
      ctx.fillRect(bx, by, bw, bh);
      // Lit windows
      for (let wy = by + 26; wy < by + bh - 40; wy += 32) {
        for (let wx = bx + 20; wx < bx + bw - 28; wx += 34) {
          const lit = ((wx * 13 + wy * 7) % 11) > 4;
          if (!lit) continue;
          ctx.fillStyle = ((wx + wy) % 3 === 0) ? 'rgba(56, 189, 248, 0.55)' : 'rgba(244, 114, 182, 0.48)';
          ctx.fillRect(wx, wy, 16, 18);
        }
      }
    }

    // Glowing Neon Signs
    drawNeonRect(ctx, 180, 250, 240, 82, '#22d3ee', 'CYBER');
    drawNeonRect(ctx, 760, 220, 280, 90, '#f43f5e', 'STUDIO');
    drawNeonCircle(ctx, 640, 320, 62, '#a855f7');

    // Wet street reflections
    const roadY = h * 0.7;
    const road = ctx.createLinearGradient(0, roadY, 0, h);
    road.addColorStop(0, '#151526');
    road.addColorStop(1, '#07080e');
    ctx.fillStyle = road;
    ctx.fillRect(0, roadY, w, h - roadY);

    // Street reflections
    const streaks = [
      [300, roadY + 14, 180, 170, 'rgba(34, 211, 238, 0.28)'],
      [900, roadY + 12, 220, 180, 'rgba(244, 63, 94, 0.28)'],
      [640, roadY + 20, 140, 160, 'rgba(168, 85, 247, 0.25)']
    ];
    for (const [sx, sy, sw, sh, scol] of streaks) {
      const g = ctx.createRadialGradient(sx, sy + sh * 0.4, 8, sx, sy + sh * 0.4, sw * 0.7);
      g.addColorStop(0, scol);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - sw, sy, sw * 2, sh);
    }

    // Subtle film-like dark noise for denoise testing
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    let seed = 1337;
    for (let i = 0; i < d.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const n = ((seed >>> 24) - 128) * 0.06;
      d[i] = Math.max(0, Math.min(255, d[i] + n));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
    }
    ctx.putImageData(img, 0, 0);
  }

  function drawNeonRect(ctx, x, y, w, h, color, label) {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 28;
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2);
    ctx.restore();
  }

  function drawNeonCircle(ctx, x, y, r, color) {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 30;
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawProceduralVideoFrame(ctx, w, h, type, t, duration) {
    const p = (t % Math.max(0.1, duration)) / Math.max(0.1, duration);
    const tau = Math.PI * 2;

    if (type === 'synthwave') {
      // Sky
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.56);
      sky.addColorStop(0, '#090319');
      sky.addColorStop(0.6, '#2e1065');
      sky.addColorStop(1, '#be185d');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h * 0.56);

      // Twinkling stars
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 45; i++) {
        const sx = ((i * 197) % w);
        const sy = ((i * 89) % (h * 0.4));
        const a = 0.35 + 0.65 * Math.abs(Math.sin(p * tau * 2 + i));
        ctx.globalAlpha = a;
        ctx.fillRect(sx, sy, 2.5, 2.5);
      }
      ctx.globalAlpha = 1;

      // Retro Sun pulsing
      const sunR = 115 + Math.sin(p * tau) * 8;
      const sunY = h * 0.42;
      const sunGrad = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
      sunGrad.addColorStop(0, '#fde047');
      sunGrad.addColorStop(0.55, '#fb923c');
      sunGrad.addColorStop(1, '#ec4899');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(w / 2, sunY, sunR, 0, tau);
      ctx.fill();

      // Sun scan-cuts
      ctx.fillStyle = '#2e1065';
      for (let cut = 0; cut < 5; cut++) {
        const cy = sunY + 18 + cut * 20;
        ctx.fillRect(w / 2 - sunR - 4, cy, sunR * 2 + 8, 4 + cut * 1.4);
      }

      // Ground plane
      const horizon = h * 0.56;
      const ground = ctx.createLinearGradient(0, horizon, 0, h);
      ground.addColorStop(0, '#1e0b36');
      ground.addColorStop(1, '#05020d');
      ctx.fillStyle = ground;
      ctx.fillRect(0, horizon, w, h - horizon);

      // Moving perspective grid
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2;
      const vpX = w / 2;
      for (let i = -12; i <= 12; i++) {
        ctx.beginPath();
        ctx.moveTo(vpX + i * 26, horizon);
        ctx.lineTo(vpX + i * 165, h);
        ctx.stroke();
      }
      const gridScroll = (p * 8) % 1;
      for (let r = 0; r < 14; r++) {
        const z = (r + gridScroll) / 14;
        const y = horizon + Math.pow(z, 2.2) * (h - horizon);
        ctx.globalAlpha = 0.25 + z * 0.75;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Floating AZ90 neon badge
      ctx.save();
      ctx.font = 'bold 34px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 18;
      ctx.fillText('AZ90 SYNTHWAVE', w / 2, h * 0.14 + Math.sin(p * tau) * 8);
      ctx.restore();
    } else if (type === 'cosmos') {
      ctx.fillStyle = '#050711';
      ctx.fillRect(0, 0, w, h);

      // Nebula clouds rotating
      const cx = w / 2 + Math.cos(p * tau) * 60;
      const cy = h / 2 + Math.sin(p * tau) * 40;
      const g1 = ctx.createRadialGradient(cx, cy, 20, cx, cy, 420);
      g1.addColorStop(0, 'rgba(56, 189, 248, 0.5)');
      g1.addColorStop(0.45, 'rgba(139, 92, 246, 0.28)');
      g1.addColorStop(1, 'rgba(5, 7, 17, 0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, w, h);

      // Glowing planet + orbiting moons
      const px = w * 0.5;
      const py = h * 0.5;
      const planet = ctx.createRadialGradient(px - 35, py - 35, 15, px, py, 120);
      planet.addColorStop(0, '#93c5fd');
      planet.addColorStop(0.55, '#2563eb');
      planet.addColorStop(1, '#0f172a');
      ctx.fillStyle = planet;
      ctx.beginPath();
      ctx.arc(px, py, 105, 0, tau);
      ctx.fill();

      // Orbit rings & satellites
      for (let o = 0; o < 3; o++) {
        const rx = 180 + o * 85;
        const ry = 55 + o * 26;
        const angle = p * tau * (o % 2 === 0 ? 1 : -1) + o * 1.4;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(px, py, rx, ry, 0.25 * o, 0, tau);
        ctx.stroke();

        const mx = px + Math.cos(angle) * rx * Math.cos(0.25 * o) - Math.sin(angle) * ry * Math.sin(0.25 * o);
        const my = py + Math.cos(angle) * rx * Math.sin(0.25 * o) + Math.sin(angle) * ry * Math.cos(0.25 * o);
        ctx.fillStyle = o === 0 ? '#f59e0b' : (o === 1 ? '#38bdf8' : '#f472b6');
        ctx.beginPath();
        ctx.arc(mx, my, 10 - o * 2, 0, tau);
        ctx.fill();
      }

      // Starfield parallax
      for (let i = 0; i < 90; i++) {
        const sx = ((i * 173 + p * 260 * ((i % 3) + 1)) % w);
        const sy = (i * 97) % h;
        ctx.fillStyle = `rgba(255,255,255,${0.3 + (i % 5) * 0.14})`;
        ctx.fillRect(sx, sy, 2, 2);
      }
    } else {
      // Dynamic sunset waves
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#0f172a');
      sky.addColorStop(0.42, '#ea580c');
      sky.addColorStop(0.68, '#fbbf24');
      sky.addColorStop(1, '#0c4a6e');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      const sunX = w * 0.5 + Math.sin(p * tau) * 140;
      const sunY = h * 0.36;
      const sunG = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 170);
      sunG.addColorStop(0, '#fffbeb');
      sunG.addColorStop(0.35, 'rgba(253, 224, 71, 0.85)');
      sunG.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = sunG;
      ctx.fillRect(0, 0, w, h);

      // Animated ocean waves
      const colors = ['rgba(14, 116, 144, 0.72)', 'rgba(8, 145, 178, 0.78)', 'rgba(12, 74, 110, 0.88)', '#082f49'];
      for (let layer = 0; layer < 4; layer++) {
        ctx.fillStyle = colors[layer];
        ctx.beginPath();
        const baseY = h * 0.56 + layer * 68;
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 24) {
          const waveY = baseY + Math.sin(x * 0.012 + p * tau * (layer + 1) + layer) * (20 + layer * 4);
          ctx.lineTo(x, waveY);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  global.VibeDemos = {
    generateDemoCanvas,
    drawProceduralVideoFrame
  };
})(window);
