(function (global) {
  'use strict';

  class VideoEngine {
    constructor(state, canvasEngine, videoEl, customAudioEl) {
      this.state = state;
      this.engine = canvasEngine;
      this.videoEl = videoEl;
      this.customAudioEl = customAudioEl;

      this.rawCanvas = document.createElement('canvas');
      this.stageCanvas = document.createElement('canvas');
      this.origStageCanvas = document.createElement('canvas');
      this.blurBgCanvas = document.createElement('canvas');

      this.procType = 'synthwave';
      this._rafId = null;
      this._lastTickMs = 0;
      this._boomerangDir = 1;
      this._renderCount = 0;

      // Web Audio API
      this.audioCtx = null;
      this._videoAudioBound = false;
      this._customAudioBound = false;
      this.hasCustomAudio = false;
      this.exporting = false;
      this._cancelExportFlag = false;

      this.onTimeUpdate = null;
      this.onPlayStateChange = null;
    }

    _ensureAudioGraph() {
      if (this.audioCtx) {
        if (this.audioCtx.state === 'suspended') this.audioCtx.resume().catch(() => {});
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.audioCtx = new AC();

      this.masterGain = this.audioCtx.createGain();
      this.videoGain = this.audioCtx.createGain();
      this.customGain = this.audioCtx.createGain();

      this.bassFilter = this.audioCtx.createBiquadFilter();
      this.bassFilter.type = 'lowshelf';
      this.bassFilter.frequency.value = 110;

      this.trebleFilter = this.audioCtx.createBiquadFilter();
      this.trebleFilter.type = 'highshelf';
      this.trebleFilter.frequency.value = 3600;

      this.lowpassFilter = this.audioCtx.createBiquadFilter();
      this.lowpassFilter.type = 'lowpass';
      this.lowpassFilter.frequency.value = 20000;

      this.videoGain.connect(this.bassFilter);
      this.bassFilter.connect(this.trebleFilter);
      this.trebleFilter.connect(this.lowpassFilter);
      this.lowpassFilter.connect(this.masterGain);
      this.customGain.connect(this.masterGain);
      this.masterGain.connect(this.audioCtx.destination);

      this.exportAudioDest = this.audioCtx.createMediaStreamDestination();
      this.masterGain.connect(this.exportAudioDest);

      if (!this._videoAudioBound) {
        try {
          const src = this.audioCtx.createMediaElementSource(this.videoEl);
          src.connect(this.videoGain);
          this._videoAudioBound = true;
        } catch (_) {}
      }
      if (!this._customAudioBound) {
        try {
          const cSrc = this.audioCtx.createMediaElementSource(this.customAudioEl);
          cSrc.connect(this.customGain);
          this._customAudioBound = true;
        } catch (_) {}
      }
    }

    syncAudioParams() {
      const v = this.state.video;
      if (!this.audioCtx) {
        this.videoEl.muted = v.muted;
        this.videoEl.volume = Math.min(1, v.volume / 100);
        return;
      }
      // Keep element unmuted when routed via Web Audio; mute handled by gain
      this.videoEl.muted = false;
      this.videoEl.volume = 1;

      const muteMul = v.muted ? 0 : 1;
      this.videoGain.gain.value = (v.volume / 100) * muteMul;
      this.customGain.gain.value = this.hasCustomAudio ? (v.customAudioVolume / 100) * muteMul : 0;
      this.bassFilter.gain.value = v.bass;
      this.trebleFilter.gain.value = v.treble;

      // Muffle (0..100 -> 20000Hz..380Hz)
      const mf = v.muffle / 100;
      this.lowpassFilter.frequency.value = mf <= 0.01 ? 20000 : Math.round(20000 * Math.pow(0.02, mf));

      // Audio Fade In / Fade Out envelope
      let env = 1;
      const rel = v.currentTime - v.trimIn;
      const rem = v.trimOut - v.currentTime;
      if (v.audioFadeIn > 0 && rel < v.audioFadeIn) {
        env *= Math.max(0, rel / v.audioFadeIn);
      }
      if (v.audioFadeOut > 0 && rem < v.audioFadeOut) {
        env *= Math.max(0, rem / v.audioFadeOut);
      }
      this.masterGain.gain.value = env;
    }

    loadProceduralDemo(type) {
      this.pause();
      this.procType = type;
      const v = this.state.video;
      v.hasVideo = true;
      v.isProcedural = true;
      v.sourceType = type;
      v.fileName = `az90-demo-${type}`;
      v.width = 1280;
      v.height = 720;
      v.duration = 8.0;
      v.currentTime = 0;
      v.trimIn = 0;
      v.trimOut = 8.0;
      v.skipEnabled = false;
      v.skipStart = 2.5;
      v.skipEnd = 4.5;
      this._boomerangDir = v.reverse ? -1 : 1;

      this.state.paintCanvas.width = v.width;
      this.state.paintCanvas.height = v.height;
      this.state.paintCanvas.getContext('2d').clearRect(0, 0, v.width, v.height);

      this.renderCurrentFrame(false);
      this.generateFilmstrip();
    }

    loadVideoFile(file, onReady) {
      this.pause();
      const url = URL.createObjectURL(file);
      this.videoEl.src = url;
      this.videoEl.preload = 'auto';

      const onMeta = () => {
        this.videoEl.removeEventListener('loadedmetadata', onMeta);
        const v = this.state.video;
        v.hasVideo = true;
        v.isProcedural = false;
        v.sourceType = 'file';
        v.fileName = (file.name || 'az90-video').replace(/\.[^.]+$/, '');
        v.width = this.videoEl.videoWidth || 1280;
        v.height = this.videoEl.videoHeight || 720;
        v.duration = Math.max(0.2, this.videoEl.duration || 5);
        v.currentTime = 0;
        v.trimIn = 0;
        v.trimOut = v.duration;
        v.skipEnabled = false;
        v.skipStart = Math.min(v.duration * 0.3, v.duration - 0.5);
        v.skipEnd = Math.min(v.duration * 0.6, v.duration - 0.1);
        this._boomerangDir = v.reverse ? -1 : 1;

        this.state.paintCanvas.width = v.width;
        this.state.paintCanvas.height = v.height;
        this.state.paintCanvas.getContext('2d').clearRect(0, 0, v.width, v.height);

        this.videoEl.currentTime = 0;
        this.videoEl.addEventListener('seeked', () => {
          this.renderCurrentFrame(false);
          this.generateFilmstrip();
          if (onReady) onReady();
        }, { once: true });
      };
      this.videoEl.addEventListener('loadedmetadata', onMeta);
    }

    loadCustomAudioFile(file) {
      if (!file) return;
      const url = URL.createObjectURL(file);
      this.customAudioEl.src = url;
      this.hasCustomAudio = true;
      this.state.video.customAudioName = file.name;
      this._ensureAudioGraph();
    }

    clearCustomAudio() {
      this.customAudioEl.pause();
      this.customAudioEl.removeAttribute('src');
      this.hasCustomAudio = false;
      this.state.video.customAudioName = '';
    }

    seek(timeSec) {
      const v = this.state.video;
      if (!v.hasVideo) return;
      const clamped = Math.max(0, Math.min(v.duration, timeSec));
      v.currentTime = clamped;
      if (this.hasCustomAudio && isFinite(this.customAudioEl.duration) && this.customAudioEl.duration > 0) {
        this.customAudioEl.currentTime = clamped % this.customAudioEl.duration;
      }
      if (v.isProcedural) {
        this.renderCurrentFrame(false);
        if (this.onTimeUpdate) this.onTimeUpdate(v.currentTime);
      } else {
        this.videoEl.currentTime = clamped;
        this.videoEl.addEventListener('seeked', () => {
          this.renderCurrentFrame(false);
          if (this.onTimeUpdate) this.onTimeUpdate(v.currentTime);
        }, { once: true });
      }
    }

    togglePlay() {
      if (this.state.video.isPlaying) this.pause();
      else this.play();
    }

    play() {
      const v = this.state.video;
      if (!v.hasVideo || v.isPlaying) return;
      this._ensureAudioGraph();
      v.isPlaying = true;
      this._boomerangDir = v.reverse ? -1 : 1;

      if (v.currentTime < v.trimIn || v.currentTime >= v.trimOut) {
        v.currentTime = v.reverse ? v.trimOut : v.trimIn;
      }

      if (!v.isProcedural) {
        this.videoEl.currentTime = v.currentTime;
        this.videoEl.playbackRate = Math.max(0.25, Math.min(4, v.speed));
        if (!v.reverse && !v.boomerang) {
          this.videoEl.play().catch(() => {});
        }
      }
      if (this.hasCustomAudio) {
        this.customAudioEl.playbackRate = Math.max(0.25, Math.min(4, v.speed));
        this.customAudioEl.play().catch(() => {});
      }

      this._lastTickMs = performance.now();
      this._loopTick();
      if (this.onPlayStateChange) this.onPlayStateChange(true);
    }

    pause() {
      const v = this.state.video;
      v.isPlaying = false;
      if (this._rafId) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
      if (!v.isProcedural) this.videoEl.pause();
      if (this.hasCustomAudio) this.customAudioEl.pause();
      if (v.hasVideo) this.renderCurrentFrame(false);
      if (this.onPlayStateChange) this.onPlayStateChange(false);
    }

    _loopTick() {
      const v = this.state.video;
      if (!v.isPlaying) return;

      const now = performance.now();
      const dt = Math.min(0.1, (now - this._lastTickMs) / 1000);
      this._lastTickMs = now;

      const useNativeForward = !v.isProcedural && !v.reverse && !v.boomerang;
      if (useNativeForward) {
        v.currentTime = this.videoEl.currentTime;
        this.videoEl.playbackRate = Math.max(0.25, Math.min(4, v.speed));
      } else {
        const dir = v.boomerang ? this._boomerangDir : (v.reverse ? -1 : 1);
        v.currentTime += dt * v.speed * dir;
        if (!v.isProcedural) {
          // Step native video frame cleanly when running reverse or boomerang
          if (Math.abs(this.videoEl.currentTime - v.currentTime) > 0.03) {
            this.videoEl.currentTime = Math.max(0, Math.min(v.duration, v.currentTime));
          }
        }
      }

      // Skip middle cut segment if enabled
      if (v.skipEnabled && v.skipEnd > v.skipStart && v.currentTime >= v.skipStart && v.currentTime <= v.skipEnd) {
        const dir = v.boomerang ? this._boomerangDir : (v.reverse ? -1 : 1);
        v.currentTime = dir >= 0 ? v.skipEnd + 0.02 : v.skipStart - 0.02;
        if (!v.isProcedural) this.videoEl.currentTime = Math.max(0, Math.min(v.duration, v.currentTime));
      }

      // Handle Trim bounds & Loop / Boomerang
      if (v.boomerang) {
        if (v.currentTime >= v.trimOut) {
          v.currentTime = v.trimOut;
          this._boomerangDir = -1;
        } else if (v.currentTime <= v.trimIn) {
          v.currentTime = v.trimIn;
          this._boomerangDir = 1;
        }
      } else if (v.reverse) {
        if (v.currentTime <= v.trimIn) {
          if (v.loop) {
            v.currentTime = v.trimOut;
          } else {
            v.currentTime = v.trimIn;
            this.pause();
            if (this.onTimeUpdate) this.onTimeUpdate(v.currentTime);
            return;
          }
        }
      } else {
        if (v.currentTime >= v.trimOut) {
          if (v.loop) {
            v.currentTime = v.trimIn;
            if (!v.isProcedural) this.videoEl.currentTime = v.trimIn;
          } else {
            v.currentTime = v.trimOut;
            this.pause();
            if (this.onTimeUpdate) this.onTimeUpdate(v.currentTime);
            return;
          }
        }
      }

      this.syncAudioParams();
      this.renderCurrentFrame(false);
      if (this.onTimeUpdate) this.onTimeUpdate(v.currentTime);

      this._rafId = requestAnimationFrame(() => this._loopTick());
    }

    _getOutputBaseSize() {
      const v = this.state.video;
      const rotSwap = (v.rotateSteps % 2) === 1;
      const srcW = rotSwap ? v.height : v.width;
      const srcH = rotSwap ? v.width : v.height;

      if (v.socialAspect === 'original') return { w: srcW, h: srcH };
      const ratios = { '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1, '4:5': 4 / 5 };
      const r = ratios[v.socialAspect] || (srcW / Math.max(1, srcH));
      const baseLong = Math.max(srcW, srcH, 720);
      if (r >= 1) return { w: Math.round(baseLong), h: Math.round(baseLong / r) };
      return { w: Math.round(baseLong * r), h: Math.round(baseLong) };
    }

    _drawRawSourceTo(ctx, w, h, t) {
      const v = this.state.video;
      if (v.isProcedural) {
        global.VibeDemos.drawProceduralVideoFrame(ctx, w, h, this.procType, t, v.duration);
      } else if (this.videoEl.readyState >= 2) {
        ctx.drawImage(this.videoEl, 0, 0, w, h);
      }
    }

    renderFrameToTarget(targetCanvas, t, fullRes, maxPreviewOverride) {
      const v = this.state.video;
      if (!v.hasVideo) return null;

      // 1. Capture raw source frame
      this.rawCanvas.width = v.width;
      this.rawCanvas.height = v.height;
      const rCtx = this.rawCanvas.getContext('2d');
      this._drawRawSourceTo(rCtx, v.width, v.height, t);

      // 2. Compute Stage Canvas with Social Aspect, Blurred BG, Rotate/Flip, Ken Burns, Stabilize, Shake, Pulse
      const outBase = this._getOutputBaseSize();
      const maxLim = fullRes ? Math.max(outBase.w, outBase.h) : (maxPreviewOverride || (v.isPlaying ? 760 : 1080));
      const dim = this.engine.getPreviewDimensions(outBase.w, outBase.h, maxLim);

      this.stageCanvas.width = dim.w;
      this.stageCanvas.height = dim.h;
      const sCtx = this.stageCanvas.getContext('2d');

      this.origStageCanvas.width = dim.w;
      this.origStageCanvas.height = dim.h;
      const oCtx = this.origStageCanvas.getContext('2d');

      // Background fill when social aspect != original
      sCtx.fillStyle = '#07090d';
      sCtx.fillRect(0, 0, dim.w, dim.h);
      oCtx.fillStyle = '#07090d';
      oCtx.fillRect(0, 0, dim.w, dim.h);

      const rotSwap = (v.rotateSteps % 2) === 1;
      const effSrcW = rotSwap ? v.height : v.width;
      const effSrcH = rotSwap ? v.width : v.height;

      const scaleCover = Math.max(dim.w / effSrcW, dim.h / effSrcH);
      const scaleFit = Math.min(dim.w / effSrcW, dim.h / effSrcH);
      const baseScale = v.bgFillMode === 'cover' ? scaleCover : scaleFit;

      if (v.socialAspect !== 'original' && v.bgFillMode === 'blur') {
        sCtx.save();
        sCtx.filter = 'blur(18px) brightness(0.65)';
        const bgW = effSrcW * scaleCover * 1.08;
        const bgH = effSrcH * scaleCover * 1.08;
        sCtx.translate(dim.w / 2, dim.h / 2);
        sCtx.rotate((v.rotateSteps * Math.PI) / 2);
        sCtx.scale(v.flipH ? -1 : 1, v.flipV ? -1 : 1);
        const drawW = rotSwap ? bgH : bgW;
        const drawH = rotSwap ? bgW : bgH;
        sCtx.drawImage(this.rawCanvas, -drawW / 2, -drawH / 2, drawW, drawH);
        sCtx.restore();
      }

      // Motion transforms (Ken Burns, Stabilize Crop, Action Shake, Pulse)
      const clipSpan = Math.max(0.1, v.trimOut - v.trimIn);
      const normProg = Math.max(0, Math.min(1, (t - v.trimIn) / clipSpan));
      let motionScale = 1 + (v.stabilizeCrop / 100) * 1.2;
      if (v.kenBurns !== 0) {
        const kb = v.kenBurns / 100;
        motionScale *= kb > 0 ? (1 + kb * normProg) : (1 + Math.abs(kb) * (1 - normProg));
      }
      if (v.pulseEffect > 0) {
        const beat = Math.pow(Math.abs(Math.sin(t * Math.PI * 2.2)), 4);
        motionScale *= 1 + (v.pulseEffect / 100) * 0.08 * beat;
      }

      let shakeX = 0, shakeY = 0;
      if (v.shake > 0) {
        const amp = (v.shake / 100) * 18 * dim.scale;
        shakeX = Math.sin(t * 47.3) * amp;
        shakeY = Math.cos(t * 59.1) * amp;
        motionScale *= 1 + (v.shake / 100) * 0.06;
      }

      const drawMainTransform = (ctx) => {
        ctx.save();
        ctx.translate(dim.w / 2 + shakeX, dim.h / 2 + shakeY);
        ctx.scale(motionScale, motionScale);
        ctx.rotate((v.rotateSteps * Math.PI) / 2);
        ctx.scale(v.flipH ? -1 : 1, v.flipV ? -1 : 1);
        const fw = v.width * baseScale;
        const fh = v.height * baseScale;
        ctx.drawImage(this.rawCanvas, -fw / 2, -fh / 2, fw, fh);
        ctx.restore();
      };

      drawMainTransform(sCtx);
      drawMainTransform(oCtx);

      // 3. Run shared Color/Effects/Overlays pipeline
      const res = this.engine.compositeSourceToTarget(
        this.stageCanvas,
        this.origStageCanvas,
        targetCanvas,
        dim,
        fullRes,
        t
      );

      // 4. Post-pipeline Cinema & Video Overlays (Cinema Bars, VHS, Pulse flash, Fade In/Out, Timecode, Progress Bar)
      if (!this.state.holdOriginal) {
        const outCtx = targetCanvas.getContext('2d');
        const ow = targetCanvas.width;
        const oh = targetCanvas.height;

        // Pulse bright flash
        if (v.pulseEffect > 0) {
          const beat = Math.pow(Math.abs(Math.sin(t * Math.PI * 2.2)), 6);
          outCtx.fillStyle = `rgba(255,255,255,${(beat * (v.pulseEffect / 100) * 0.28).toFixed(3)})`;
          outCtx.fillRect(0, 0, ow, oh);
        }

        // VHS Tape tear & noise lines
        if (v.vhsEffect > 0) {
          const vs = v.vhsEffect / 100;
          const tearY = ((t * 140) % oh);
          outCtx.fillStyle = `rgba(255,255,255,${(0.18 * vs).toFixed(2)})`;
          outCtx.fillRect(0, tearY, ow, Math.max(2, 6 * dim.scale));
          for (let k = 0; k < 6; k++) {
            const ry = ((Math.sin(t * 31 + k * 7) * 0.5 + 0.5) * oh);
            outCtx.fillStyle = k % 2 === 0 ? `rgba(34,211,238,${0.15 * vs})` : `rgba(244,63,94,${0.15 * vs})`;
            outCtx.fillRect(0, ry, ow, 2);
          }
        }

        // Cinema Letterbox Bars (2.39:1)
        if (v.cinemaBars > 0) {
          const barH = Math.round((v.cinemaBars / 100) * oh);
          outCtx.fillStyle = '#050608';
          outCtx.fillRect(0, 0, ow, barH);
          outCtx.fillRect(0, oh - barH, ow, barH);
        }

        // Video Fade In / Fade Out
        let fadeBlack = 0;
        const rel = t - v.trimIn;
        const rem = v.trimOut - t;
        if (v.fadeIn > 0 && rel < v.fadeIn) fadeBlack = Math.max(fadeBlack, 1 - Math.max(0, rel) / v.fadeIn);
        if (v.fadeOut > 0 && rem < v.fadeOut) fadeBlack = Math.max(fadeBlack, 1 - Math.max(0, rem) / v.fadeOut);
        if (fadeBlack > 0) {
          outCtx.fillStyle = `rgba(0,0,0,${Math.min(1, fadeBlack).toFixed(3)})`;
          outCtx.fillRect(0, 0, ow, oh);
        }

        // REC Timecode Burn-in
        if (v.timecode) {
          outCtx.save();
          const fs = Math.max(12, Math.round(20 * dim.scale));
          outCtx.font = `700 ${fs}px "JetBrains Mono", Consolas, monospace`;
          const tc = this.formatTime(t);
          outCtx.fillStyle = 'rgba(0,0,0,0.48)';
          outCtx.fillRect(16 * dim.scale, 16 * dim.scale, fs * 8.6, fs * 1.65);
          outCtx.fillStyle = '#ef4444';
          outCtx.beginPath();
          outCtx.arc(28 * dim.scale, 16 * dim.scale + fs * 0.82, fs * 0.28, 0, Math.PI * 2);
          outCtx.fill();
          outCtx.fillStyle = '#f8fafc';
          outCtx.textBaseline = 'middle';
          outCtx.fillText(`REC ${tc}`, 40 * dim.scale, 16 * dim.scale + fs * 0.84);
          outCtx.restore();
        }

        // Progress Bar Overlay
        if (v.progressBar) {
          const barH = Math.max(4, Math.round(7 * dim.scale));
          outCtx.fillStyle = 'rgba(255,255,255,0.2)';
          outCtx.fillRect(0, oh - barH, ow, barH);
          outCtx.fillStyle = v.progressBarColor || '#38bdf8';
          outCtx.fillRect(0, oh - barH, Math.round(ow * normProg), barH);
        }
      }

      return res;
    }

    renderCurrentFrame(fullRes) {
      const v = this.state.video;
      if (!v.hasVideo) return;
      const t0 = performance.now();
      const res = this.renderFrameToTarget(this.engine.mainCanvas, v.currentTime, Boolean(fullRes));
      const ms = Math.round(performance.now() - t0);

      this.engine.overlayCanvas.width = this.engine.mainCanvas.width;
      this.engine.overlayCanvas.height = this.engine.mainCanvas.height;
      this.engine.renderOverlay();

      this._renderCount++;
      if (res && res.data && (!v.isPlaying || this._renderCount % 6 === 0)) {
        this.engine.drawHistogram(res.data);
      }
      if (this.engine.onAfterRender) {
        this.engine.onAfterRender(ms);
      }
    }

    generateFilmstrip() {
      const c = document.getElementById('filmstripCanvas');
      if (!c) return;
      const ctx = c.getContext('2d');
      const v = this.state.video;
      const count = 10;
      const tw = c.width / count;
      const th = c.height;
      ctx.clearRect(0, 0, c.width, c.height);

      if (v.isProcedural) {
        const tmp = document.createElement('canvas');
        tmp.width = 160; tmp.height = 90;
        const tCtx = tmp.getContext('2d');
        for (let i = 0; i < count; i++) {
          const st = (i / Math.max(1, count - 1)) * v.duration;
          global.VibeDemos.drawProceduralVideoFrame(tCtx, 160, 90, this.procType, st, v.duration);
          ctx.drawImage(tmp, i * tw, 0, tw, th);
        }
      } else {
        // Draw styled gradient timeline strip with subtle time ticks for uploaded video (avoids slow seek storm)
        const grad = ctx.createLinearGradient(0, 0, c.width, 0);
        grad.addColorStop(0, '#1e293b');
        grad.addColorStop(0.5, '#0f172a');
        grad.addColorStop(1, '#1e293b');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, c.width, th);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        for (let i = 0; i < 40; i++) {
          const x = (i / 40) * c.width;
          ctx.beginPath();
          ctx.moveTo(x, th);
          ctx.lineTo(x, i % 4 === 0 ? th * 0.45 : th * 0.72);
          ctx.stroke();
        }
      }
    }

    captureSnapshotCanvas() {
      const out = document.createElement('canvas');
      this.renderFrameToTarget(out, this.state.video.currentTime, true);
      return out;
    }

    cancelExport() {
      this._cancelExportFlag = true;
    }

    async exportVideoWebM(targetHeightLimit, bitrate, onProgress) {
      const v = this.state.video;
      if (!v.hasVideo || typeof MediaRecorder === 'undefined') {
        throw new Error('MediaRecorder не поддерживается вашим браузером.');
      }

      this.pause();
      this.exporting = true;
      this._cancelExportFlag = false;
      this._ensureAudioGraph();

      const expCanvas = document.createElement('canvas');
      const outBase = this._getOutputBaseSize();
      const maxDim = targetHeightLimit ? Math.round(targetHeightLimit * Math.max(1, outBase.w / outBase.h)) : Math.max(outBase.w, outBase.h);

      // Render 1st frame to lock canvas stream dimensions
      const startTime = v.reverse ? v.trimOut : v.trimIn;
      this.renderFrameToTarget(expCanvas, startTime, false, maxDim);

      const stream = expCanvas.captureStream(30);
      if (this.exportAudioDest && (!v.muted && (this.hasCustomAudio || !v.isProcedural))) {
        this.exportAudioDest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
      }

      const mimeCandidates = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm'
      ];
      const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: bitrate } : { videoBitsPerSecond: bitrate });

      const chunks = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const donePromise = new Promise((resolve, reject) => {
        recorder.onstop = () => {
          this.exporting = false;
          if (this._cancelExportFlag) {
            reject(new Error('Экспорт отменён'));
            return;
          }
          resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
        };
      });

      recorder.start(250);

      // Play through edited segment in timed steps
      const fps = 30;
      const frameMs = 1000 / fps;
      const trimLen = Math.max(0.1, v.trimOut - v.trimIn);
      const skipLen = (v.skipEnabled && v.skipEnd > v.skipStart) ? Math.min(trimLen * 0.8, v.skipEnd - v.skipStart) : 0;
      const effectiveSourceDur = Math.max(0.1, trimLen - skipLen) * (v.boomerang ? 2 : 1);
      const totalExportSec = effectiveSourceDur / Math.max(0.25, v.speed);
      const totalFrames = Math.max(2, Math.round(totalExportSec * fps));

      if (this.hasCustomAudio) {
        this.customAudioEl.currentTime = 0;
        this.customAudioEl.playbackRate = Math.max(0.25, Math.min(4, v.speed));
        this.customAudioEl.play().catch(() => {});
      }

      for (let f = 0; f <= totalFrames; f++) {
        if (this._cancelExportFlag) break;
        const frac = f / totalFrames;
        let simT;
        if (v.boomerang) {
          const ping = frac <= 0.5 ? frac * 2 : (1 - frac) * 2;
          simT = v.trimIn + ping * trimLen;
        } else if (v.reverse) {
          simT = v.trimOut - frac * trimLen;
        } else {
          simT = v.trimIn + frac * trimLen;
        }

        if (v.skipEnabled && v.skipEnd > v.skipStart && simT >= v.skipStart && simT <= v.skipEnd) {
          simT = v.reverse ? v.skipStart : v.skipEnd;
        }

        if (!v.isProcedural) {
          await this._seekNativeForExport(simT);
        }

        v.currentTime = simT;
        this.syncAudioParams();
        this.renderFrameToTarget(expCanvas, simT, false, maxDim);
        if (onProgress) onProgress(Math.round((f / totalFrames) * 100));
        await new Promise((r) => setTimeout(r, v.isProcedural ? frameMs : 12));
      }

      if (this.hasCustomAudio) this.customAudioEl.pause();
      recorder.stop();
      return donePromise;
    }

    _seekNativeForExport(t) {
      return new Promise((resolve) => {
        if (Math.abs(this.videoEl.currentTime - t) < 0.015) {
          resolve();
          return;
        }
        const timer = setTimeout(resolve, 180);
        this.videoEl.addEventListener('seeked', () => {
          clearTimeout(timer);
          resolve();
        }, { once: true });
        this.videoEl.currentTime = Math.max(0, Math.min(this.state.video.duration, t));
      });
    }

    formatTime(sec) {
      const s = Math.max(0, sec || 0);
      const mins = Math.floor(s / 60);
      const secs = Math.floor(s % 60);
      const cs = Math.floor((s - Math.floor(s)) * 100);
      return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
    }
  }

  global.VibeVideoEngine = VideoEngine;
})(window);
