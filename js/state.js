(function (global) {
  'use strict';

  function createDefaultAdjustments() {
    return {
      // Light
      exposure: 0,
      brightness: 0,
      contrast: 0,
      highlights: 0,
      shadows: 0,
      whites: 0,
      blacks: 0,

      // Color
      temp: 0,
      tint: 0,
      vibrance: 0,
      saturation: 0,
      hue: 0,

      // B&W Channel Mixer
      bwMode: false,
      bwRed: 30,
      bwGreen: 59,
      bwBlue: 11,

      // Duotone Gradient Map
      duotoneAmt: 0,
      duotoneDark: '#1e1b4b',
      duotoneLight: '#f97316',

      // Split Toning
      splitShadowHue: 210,
      splitShadowAmt: 0,
      splitHighlightHue: 40,
      splitHighlightAmt: 0,
      splitBalance: 0,

      // Curves
      curves: {
        rgb: [[0, 0], [255, 255]],
        r: [[0, 0], [255, 255]],
        g: [[0, 0], [255, 255]],
        b: [[0, 0], [255, 255]]
      },

      // HSL 6 bands
      hsl: {
        red: { h: 0, s: 0, l: 0 },
        orange: { h: 0, s: 0, l: 0 },
        yellow: { h: 0, s: 0, l: 0 },
        green: { h: 0, s: 0, l: 0 },
        blue: { h: 0, s: 0, l: 0 },
        purple: { h: 0, s: 0, l: 0 }
      },

      // Detail
      sharpen: 0,
      clarity: 0,
      dehaze: 0,
      denoise: 0,
      grain: 0,

      // Effects
      activePreset: 'none',
      blur: 0,
      tiltShift: 0,
      tiltShiftRadius: 42,
      vignette: 0,
      glow: 0,
      lightLeak: 0,
      scanlines: 0,
      halftone: 0,
      mirrorMode: 'none', // 'none' | 'h' | 'v' | 'quad'
      sepia: 0,
      invert: 0,
      posterize: 0,
      threshold: 0,
      solarize: 0,
      pixelate: 1,
      oilPaint: 0,
      chromatic: 0,
      edgeDetect: 0,
      emboss: 0,

      // Frame / Border & Watermark
      borderSize: 0,
      borderColor: '#ffffff',
      polaroidMode: false,
      watermarkText: '',
      watermarkOpacity: 24,

      // Live Geometry
      straighten: 0,
      perspectiveH: 0,
      perspectiveV: 0
    };
  }

  function createDefaultVideoState() {
    return {
      hasVideo: false,
      isProcedural: false,
      sourceType: '',
      fileName: 'az90-video',
      width: 1280,
      height: 720,
      duration: 8,
      currentTime: 0,
      isPlaying: false,

      // Trim & Cut
      trimIn: 0,
      trimOut: 8,
      skipEnabled: false,
      skipStart: 2.5,
      skipEnd: 4.5,

      // Playback & Motion
      speed: 1,
      loop: true,
      boomerang: false,
      reverse: false,
      fadeIn: 0,
      fadeOut: 0,
      kenBurns: 0,
      shake: 0,
      stabilizeCrop: 0,

      // Cinema & Video FX
      cinemaBars: 0,
      vhsEffect: 0,
      pulseEffect: 0,

      // Audio
      volume: 100,
      muted: false,
      bass: 0,
      treble: 0,
      muffle: 0,
      audioFadeIn: 0,
      audioFadeOut: 0,
      customAudioName: '',
      customAudioVolume: 75,

      // Social & Timed Overlays
      socialAspect: 'original', // 'original' | '16:9' | '9:16' | '1:1' | '4:5'
      bgFillMode: 'blur', // 'blur' | 'cover' | 'black'
      timecode: false,
      progressBar: false,
      progressBarColor: '#38bdf8',
      rotateSteps: 0, // 0, 1, 2, 3
      flipH: false,
      flipV: false
    };
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  class EditorState {
    constructor() {
      this.mode = 'photo'; // 'photo' | 'video'
      this.hasImage = false;
      this.fileName = 'az90-edited';

      this.baseCanvas = document.createElement('canvas');
      this.paintCanvas = document.createElement('canvas');
      this.geomCanvas = document.createElement('canvas');
      this.geomDirty = true;

      this.adj = createDefaultAdjustments();
      this.video = createDefaultVideoState();
      this.dominantPalette = [];

      this.texts = [];
      this.shapes = [];
      this.selectedOverlayId = null;

      this.activeTab = 'light';
      this.activeTool = 'pan';
      this.activeCurveChannel = 'rgb';
      this.activeHslBand = 'red';

      this.toolSettings = {
        brushColor: '#38bdf8',
        brushSize: 24,
        brushOpacity: 0.9,
        brushHardness: 0.7,
        blurBrushSize: 36,
        blurBrushMode: 'pixelate',
        healSize: 26,
        textContent: 'AZ90 studio',
        textSize: 42,
        textColor: '#ffffff',
        textFont: 'Inter, Segoe UI, sans-serif',
        textBold: true,
        textShadow: true,
        textStroke: false,
        shapeType: 'arrow',
        shapeColor: '#f59e0b',
        shapeStroke: 5,
        eyedropperMode: 'pick'
      };

      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.splitCompare = false;
      this.splitPos = 0.5;
      this.holdOriginal = false;

      this.cropRect = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
      this.cropAspect = 0;

      this.history = [];
      this.historyIndex = -1;
      this.maxHistory = 30;
    }

    hasMedia() {
      return this.mode === 'video' ? this.video.hasVideo : this.hasImage;
    }

    resetAdjustments(keepGeometry) {
      const prevStraighten = this.adj.straighten;
      const prevPH = this.adj.perspectiveH;
      const prevPV = this.adj.perspectiveV;
      this.adj = createDefaultAdjustments();
      if (keepGeometry) {
        this.adj.straighten = prevStraighten;
        this.adj.perspectiveH = prevPH;
        this.adj.perspectiveV = prevPV;
      } else {
        this.geomDirty = true;
      }
    }

    resetVideoSettings() {
      const preserved = {
        hasVideo: this.video.hasVideo,
        isProcedural: this.video.isProcedural,
        sourceType: this.video.sourceType,
        fileName: this.video.fileName,
        width: this.video.width,
        height: this.video.height,
        duration: this.video.duration
      };
      this.video = Object.assign(createDefaultVideoState(), preserved);
      this.video.trimIn = 0;
      this.video.trimOut = preserved.duration;
    }

    cloneCanvas(src) {
      const c = document.createElement('canvas');
      c.width = src.width;
      c.height = src.height;
      if (c.width > 0 && c.height > 0) {
        c.getContext('2d').drawImage(src, 0, 0);
      }
      return c;
    }

    pushHistory(label, includeBitmaps) {
      if (!this.hasMedia()) return;
      if (this.historyIndex < this.history.length - 1) {
        this.history = this.history.slice(0, this.historyIndex + 1);
      }
      const entry = {
        label: label || 'Изменение',
        adj: deepClone(this.adj),
        video: deepClone(this.video),
        texts: deepClone(this.texts),
        shapes: deepClone(this.shapes),
        baseSnap: includeBitmaps && this.hasImage ? this.cloneCanvas(this.baseCanvas) : null,
        paintSnap: includeBitmaps && this.paintCanvas.width > 0 ? this.cloneCanvas(this.paintCanvas) : null
      };
      this.history.push(entry);
      if (this.history.length > this.maxHistory) {
        const removed = this.history.shift();
        if (removed.baseSnap && !this.history[0].baseSnap) {
          this.history[0].baseSnap = removed.baseSnap;
          this.history[0].paintSnap = removed.paintSnap;
        }
      }
      this.historyIndex = this.history.length - 1;
    }

    canUndo() {
      return this.historyIndex > 0;
    }

    canRedo() {
      return this.historyIndex >= 0 && this.historyIndex < this.history.length - 1;
    }

    _findNearestBitmaps(targetIdx) {
      for (let i = targetIdx; i >= 0; i--) {
        if (this.history[i].baseSnap) {
          return { baseSnap: this.history[i].baseSnap, paintSnap: this.history[i].paintSnap };
        }
      }
      return null;
    }

    undo() {
      if (!this.canUndo()) return false;
      this.historyIndex--;
      this._restoreHistoryEntry(this.historyIndex);
      return true;
    }

    redo() {
      if (!this.canRedo()) return false;
      this.historyIndex++;
      this._restoreHistoryEntry(this.historyIndex);
      return true;
    }

    _restoreHistoryEntry(idx) {
      const entry = this.history[idx];
      this.adj = deepClone(entry.adj);
      if (entry.video) {
        const playing = this.video.isPlaying;
        const curT = this.video.currentTime;
        this.video = deepClone(entry.video);
        this.video.isPlaying = playing;
        this.video.currentTime = curT;
      }
      this.texts = deepClone(entry.texts);
      this.shapes = deepClone(entry.shapes);
      const snaps = this._findNearestBitmaps(idx);
      if (snaps && this.mode === 'photo') {
        this.baseCanvas.width = snaps.baseSnap.width;
        this.baseCanvas.height = snaps.baseSnap.height;
        this.baseCanvas.getContext('2d').drawImage(snaps.baseSnap, 0, 0);
      }
      if (snaps && snaps.paintSnap) {
        this.paintCanvas.width = snaps.paintSnap.width;
        this.paintCanvas.height = snaps.paintSnap.height;
        this.paintCanvas.getContext('2d').drawImage(snaps.paintSnap, 0, 0);
      }
      this.geomDirty = true;
    }
  }

  global.VibeState = {
    EditorState,
    createDefaultAdjustments,
    createDefaultVideoState,
    deepClone
  };
})(window);
