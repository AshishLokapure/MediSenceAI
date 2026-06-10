/**
 * MediSense AI — Canvas Heatmap Renderer
 * 
 * Renders AI diagnostic findings as Gaussian blob overlays on medical images.
 * Features:
 *   - 3-layer canvas stack (image / heatmap / annotation)
 *   - Gaussian radial gradient blobs per finding
 *   - Animated scan-line reveal (requestAnimationFrame)
 *   - Hover tooltips with finding details
 *   - Opacity slider, clean/heatmap toggle
 *   - Click-to-zoom (2×) on any flagged region
 *   - Export annotated image as PNG
 * 
 * Usage:
 *   import { HeatmapRenderer } from './heatmapRenderer.js';
 * 
 *   const renderer = new HeatmapRenderer({
 *     container:   document.getElementById('canvas-container'),
 *     width:       760,
 *     height:      580,
 *     onRegionHover: (region) => updateTooltipUI(region),
 *     onScanComplete: (result) => showResultPanel(result),
 *   });
 * 
 *   await renderer.loadImage(base64ImageDataURL);
 *   renderer.setRegions(toHeatmapRegions(analysisResult));
 *   renderer.startScan();
 */

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 1: Configuration
// ─────────────────────────────────────────────────────────────────────────────

const DEFAULT_CONFIG = {
  SCAN_DURATION_MS:      4500,    // Total scan animation duration
  SCAN_LINE_COLOR:       'rgba(29, 158, 117, 0.85)',
  SCAN_GLOW_COLOR:       'rgba(29, 158, 117, 0.25)',
  BLOB_ALPHA:            0.52,    // Max opacity of heatmap blobs
  BLOB_EDGE_SHARPNESS:   0.35,    // 0 = very soft edge, 1 = hard edge
  LABEL_FONT:            '500 11px -apple-system, sans-serif',
  LABEL_PADDING:         5,
  ZOOM_FACTOR:           2.2,
  ZOOM_ANIMATION_MS:     220,
  CORNER_SIZE:           14,
  CORNER_COLOR:          'rgba(29, 158, 117, 0.7)',
  GRID_COLOR:            'rgba(255, 255, 255, 0.04)',
  GRID_SPACING:          24,
  ANNOTATION_LINE_DASH:  [5, 4],
  SUB_BLOB_ALPHA_FACTOR: 0.65,    // Sub-findings are more transparent
  CONFIDENCE_GLOW:       true,    // High-confidence regions glow
};

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 2: HeatmapRenderer Class
// ─────────────────────────────────────────────────────────────────────────────

export class HeatmapRenderer {
  /**
   * @param {object} opts
   * @param {HTMLElement} opts.container   - Must be position:relative
   * @param {number}      opts.width       - Canvas width in px
   * @param {number}      opts.height      - Canvas height in px
   * @param {function}    opts.onRegionHover   - Called with region or null on hover
   * @param {function}    opts.onRegionClick   - Called with region on click
   * @param {function}    opts.onScanProgress  - Called with { pct } during animation
   * @param {function}    opts.onScanComplete  - Called when animation finishes
   * @param {object}      opts.config          - Override DEFAULT_CONFIG values
   */
  constructor(opts = {}) {
    this.opts    = opts;
    this.cfg     = { ...DEFAULT_CONFIG, ...(opts.config ?? {}) };
    this.W       = opts.width  ?? 760;
    this.H       = opts.height ?? 580;

    // State
    this._image          = null;    // HTMLImageElement
    this._regions        = [];      // toHeatmapRegions() output
    this._regionProgress = [];      // 0–1 reveal progress per region
    this._heatmapAlpha   = 1.0;    // Controlled by opacity slider
    this._showHeatmap    = true;
    this._showAnnotations= true;
    this._animFrame      = null;
    this._scanning       = false;
    this._scanComplete   = false;
    this._hoveredIdx     = -1;
    this._zoom           = { active: false, cx: 0.5, cy: 0.5, factor: 1, progress: 0 };
    this._paddingMeta    = null;    // From preprocessImage() for coord remapping

    this._buildDOM();
    this._bindEvents();
  }

  // ─── DOM Setup ─────────────────────────────────────────────────────────────

  _buildDOM() {
    const container = this.opts.container;
    container.style.position = 'relative';
    container.style.width    = this.W + 'px';
    container.style.height   = this.H + 'px';
    container.style.overflow = 'hidden';
    container.style.borderRadius = '12px';
    container.style.background   = '#0a0d13';

    // Layer 1: base image
    this._canvasBase = this._makeCanvas('layer-base', 0);
    // Layer 2: heatmap blobs
    this._canvasHeat = this._makeCanvas('layer-heat', 1);
    // Layer 3: annotations, labels, scan line
    this._canvasAnno = this._makeCanvas('layer-anno', 2);

    container.appendChild(this._canvasBase);
    container.appendChild(this._canvasHeat);
    container.appendChild(this._canvasAnno);

    this._ctxBase = this._canvasBase.getContext('2d');
    this._ctxHeat = this._canvasHeat.getContext('2d');
    this._ctxAnno = this._canvasAnno.getContext('2d');

    // Scan line element (CSS-animated)
    this._scanLine = document.createElement('div');
    Object.assign(this._scanLine.style, {
      position:   'absolute',
      left:       '0',
      right:      '0',
      height:     '2px',
      background: this.cfg.SCAN_LINE_COLOR,
      boxShadow:  `0 0 12px 3px ${this.cfg.SCAN_GLOW_COLOR}`,
      display:    'none',
      zIndex:     '10',
      pointerEvents: 'none',
    });
    container.appendChild(this._scanLine);
  }

  _makeCanvas(id, zIndex) {
    const c = document.createElement('canvas');
    c.id     = id;
    c.width  = this.W;
    c.height = this.H;
    Object.assign(c.style, {
      position: 'absolute',
      top: '0', left: '0',
      width:  this.W + 'px',
      height: this.H + 'px',
      zIndex: String(zIndex),
    });
    return c;
  }

  // ─── Public API ────────────────────────────────────────────────────────────

  /**
   * Load a medical image onto the base canvas.
   * @param {string} src - data URL or object URL
   * @param {object} paddingMeta - optional _paddingMeta from preprocessImage()
   */
  loadImage(src, paddingMeta = null) {
    this._paddingMeta = paddingMeta;
    return new Promise((resolve, reject) => {
      const img  = new Image();
      img.onload = () => {
        this._image = img;
        this._drawBase();
        resolve();
      };
      img.onerror = reject;
      img.src = src;
    });
  }

  /**
   * Set the regions from toHeatmapRegions().
   * @param {Array} regions
   */
  setRegions(regions) {
    this._regions        = regions ?? [];
    this._regionProgress = new Array(this._regions.length).fill(0);
    this._scanComplete   = false;
    this._hoveredIdx     = -1;
  }

  /**
   * Set padding metadata from preprocessor (used for coordinate remapping).
   */
  setPaddingMeta(meta) { this._paddingMeta = meta; }

  /**
   * Start the animated scan-line reveal.
   */
  startScan() {
    if (this._scanning || !this._image) return;
    this._scanning     = true;
    this._scanComplete = false;
    this._regionProgress.fill(0);
    this._clearHeatmap();
    this._clearAnnotations();
    this._scanLine.style.display = 'block';

    const startTime = performance.now();

    const frame = (now) => {
      const elapsed  = now - startTime;
      const globalP  = Math.min(elapsed / this.cfg.SCAN_DURATION_MS, 1);
      const scanY    = Math.round(globalP * this.H);

      // Move scan line
      this._scanLine.style.top = scanY + 'px';
      if (globalP >= 1) this._scanLine.style.display = 'none';

      // Update each region's reveal progress based on its Y center
      this._regions.forEach((r, i) => {
        // Region starts revealing when scan line crosses its top edge
        const regionTopY  = (r.region.y / 100) * this.H;
        const regionMidY  = ((r.region.y + r.region.h / 2) / 100) * this.H;
        const revealStart = regionTopY  / this.H;
        const revealFull  = Math.min(1, (regionMidY + 40) / this.H);
        const rp = revealStart >= 1 ? 0
                 : Math.max(0, Math.min(1, (globalP - revealStart) / (revealFull - revealStart + 0.001)));
        this._regionProgress[i] = rp;
      });

      // Redraw heatmap and annotations
      this._drawHeatmap();
      this._drawAnnotations(false);

      // Report progress
      if (this.opts.onScanProgress) this.opts.onScanProgress({ pct: Math.round(globalP * 100) });

      if (globalP < 1) {
        this._animFrame = requestAnimationFrame(frame);
      } else {
        this._scanning    = false;
        this._scanComplete = true;
        this._regionProgress.fill(1);
        this._drawHeatmap();
        this._drawAnnotations(true);
        if (this.opts.onScanComplete) this.opts.onScanComplete(this._regions);
      }
    };

    this._animFrame = requestAnimationFrame(frame);
  }

  /** Stop any running animation. */
  stopScan() {
    if (this._animFrame) { cancelAnimationFrame(this._animFrame); this._animFrame = null; }
    this._scanning = false;
    this._scanLine.style.display = 'none';
  }

  /** Reset everything to initial state. */
  reset() {
    this.stopScan();
    this._regions        = [];
    this._regionProgress = [];
    this._scanComplete   = false;
    this._hoveredIdx     = -1;
    this._zoom           = { active: false, cx: 0.5, cy: 0.5, factor: 1, progress: 0 };
    this._clearHeatmap();
    this._clearAnnotations();
    if (this._image) this._drawBase();
  }

  /** Set heatmap overlay opacity (0–1). */
  setHeatmapOpacity(alpha) {
    this._heatmapAlpha = Math.max(0, Math.min(1, alpha));
    this._canvasHeat.style.opacity = String(this._heatmapAlpha);
  }

  /** Toggle heatmap visibility. */
  toggleHeatmap(show) {
    this._showHeatmap = show ?? !this._showHeatmap;
    this._canvasHeat.style.display = this._showHeatmap ? 'block' : 'none';
  }

  /** Toggle annotation labels. */
  toggleAnnotations(show) {
    this._showAnnotations = show ?? !this._showAnnotations;
    if (this._scanComplete) this._drawAnnotations(true);
  }

  /**
   * Zoom into a specific region (or reset to full view).
   * @param {number} regionIdx - index in this._regions, or -1 to reset
   */
  zoomToRegion(regionIdx) {
    if (regionIdx < 0 || regionIdx >= this._regions.length) {
      this._resetZoom();
      return;
    }
    const r   = this._regions[regionIdx].region;
    const cx  = (r.x + r.w / 2) / 100;
    const cy  = (r.y + r.h / 2) / 100;
    this._animateZoom(cx, cy, this.cfg.ZOOM_FACTOR);
  }

  /**
   * Export the annotated canvas as a PNG data URL.
   */
  exportPNG() {
    const merged = document.createElement('canvas');
    merged.width  = this.W;
    merged.height = this.H;
    const ctx = merged.getContext('2d');

    ctx.drawImage(this._canvasBase, 0, 0);
    if (this._showHeatmap) {
      ctx.globalAlpha = this._heatmapAlpha;
      ctx.drawImage(this._canvasHeat, 0, 0);
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(this._canvasAnno, 0, 0);

    return merged.toDataURL('image/png');
  }

  // ─── Base Layer ────────────────────────────────────────────────────────────

  _drawBase() {
    const ctx = this._ctxBase;
    ctx.clearRect(0, 0, this.W, this.H);

    // Dark background
    ctx.fillStyle = '#0a0d13';
    ctx.fillRect(0, 0, this.W, this.H);

    if (!this._image) return;

    // Respect zoom transform
    ctx.save();
    this._applyZoomTransform(ctx);

    // Fit image into canvas preserving aspect ratio
    const { dx, dy, dw, dh } = this._fitRect();
    ctx.drawImage(this._image, dx, dy, dw, dh);

    ctx.restore();

    // Grid overlay (always in screen space)
    this._drawGrid();

    // Corner brackets
    this._drawCorners();

    // Metadata watermark
    this._drawWatermark();
  }

  _drawGrid() {
    const ctx = this._ctxBase;
    ctx.save();
    ctx.strokeStyle = this.cfg.GRID_COLOR;
    ctx.lineWidth   = 0.5;
    const s = this.cfg.GRID_SPACING;
    for (let x = 0; x < this.W; x += s) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, this.H); ctx.stroke(); }
    for (let y = 0; y < this.H; y += s) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(this.W, y); ctx.stroke(); }
    ctx.restore();
  }

  _drawCorners() {
    const ctx  = this._ctxBase;
    const sz   = this.cfg.CORNER_SIZE;
    const pad  = 10;
    const col  = this.cfg.CORNER_COLOR;
    const lw   = 2;
    const pts  = [
      [pad, pad, sz, 0, 0, sz],           // TL: right, down
      [this.W-pad, pad, -sz, 0, 0, sz],   // TR: left, down
      [pad, this.H-pad, sz, 0, 0, -sz],   // BL: right, up
      [this.W-pad, this.H-pad, -sz, 0, 0, -sz], // BR: left, up
    ];
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth   = lw;
    ctx.lineCap     = 'square';
    for (const [x, y, dx1, dy1, dx2, dy2] of pts) {
      ctx.beginPath(); ctx.moveTo(x + dx1, y + dy1); ctx.lineTo(x, y); ctx.lineTo(x + dx2, y + dy2); ctx.stroke();
    }
    ctx.restore();
  }

  _drawWatermark() {
    const ctx = this._ctxBase;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.font      = '10px monospace';
    ctx.fillText('MEDISENSE_AI · DIAGNOSTIC_OVERLAY', 12, 18);
    ctx.restore();
  }

  // ─── Heatmap Layer — Gaussian Blobs ────────────────────────────────────────

  _drawHeatmap() {
    const ctx = this._ctxHeat;
    ctx.clearRect(0, 0, this.W, this.H);

    if (!this._showHeatmap) return;

    ctx.save();
    this._applyZoomTransform(ctx);

    // Draw blobs from lowest to highest confidence (high confidence on top)
    const order = [...this._regions.keys()].sort(
      (a, b) => this._regions[a].confidence - this._regions[b].confidence
    );

    for (const i of order) {
      const region   = this._regions[i];
      const progress = this._regionProgress[i] ?? 0;
      if (progress <= 0) continue;

      const isSub    = region.type === 'sub_finding';
      const alphaMax = this.cfg.BLOB_ALPHA * (isSub ? this.cfg.SUB_BLOB_ALPHA_FACTOR : 1);

      this._drawGaussianBlob(ctx, region, progress, alphaMax);
    }

    ctx.restore();
  }

  /**
   * Draw a single Gaussian blob for a region.
   * Uses radial gradient: full color at center → transparent at edge.
   * The sharpness of fall-off is controlled by BLOB_EDGE_SHARPNESS.
   * 
   * @param {CanvasRenderingContext2D} ctx
   * @param {object} region    - { region: {x,y,w,h}, color, confidence, severity }
   * @param {number} progress  - 0–1 reveal progress
   * @param {number} alphaMax  - maximum alpha at blob center
   */
  _drawGaussianBlob(ctx, region, progress, alphaMax) {
    const { x: px, y: py, w: pw, h: ph } = this._pctToPixels(region.region);

    // Blob grows from center outward as progress increases
    const scaleX = pw / 2 * progress;
    const scaleY = ph / 2 * progress;
    const cx     = px + pw / 2;
    const cy     = py + ph / 2;
    const radius = Math.max(scaleX, scaleY);

    if (radius < 2) return;

    // Parse hex color → rgba components
    const [r, g, b] = hexToRgb(region.color);

    // Inner stop: solid color at center
    // Outer stop: transparent at edge (Gaussian fall-off via cubic easing)
    const innerStop = this.cfg.BLOB_EDGE_SHARPNESS;  // 0.35

    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    gradient.addColorStop(0,          `rgba(${r},${g},${b},${(alphaMax * progress).toFixed(3)})`);
    gradient.addColorStop(innerStop,  `rgba(${r},${g},${b},${(alphaMax * progress * 0.7).toFixed(3)})`);
    gradient.addColorStop(0.75,       `rgba(${r},${g},${b},${(alphaMax * progress * 0.2).toFixed(3)})`);
    gradient.addColorStop(1.0,        `rgba(${r},${g},${b},0)`);

    // Stretch ellipse: save → scale → draw circle → restore
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scaleX / radius, scaleY / radius);
    ctx.translate(-cx, -cy);

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.restore();

    // Glow ring for high-confidence findings (confidence > 75)
    if (this.cfg.CONFIDENCE_GLOW && region.confidence > 75 && progress > 0.8) {
      const glowAlpha = ((region.confidence - 75) / 25) * 0.4 * progress;
      ctx.save();
      ctx.strokeStyle = `rgba(${r},${g},${b},${glowAlpha.toFixed(3)})`;
      ctx.lineWidth   = 2;
      ctx.shadowColor = region.color;
      ctx.shadowBlur  = 12;
      ctx.setLineDash(this.cfg.ANNOTATION_LINE_DASH);
      ctx.beginPath();
      ctx.ellipse(cx, cy, scaleX + 6, scaleY + 6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // ─── Annotation Layer — Labels, Outlines, Confidence Badges ───────────────

  _drawAnnotations(final = false) {
    const ctx = this._ctxAnno;
    ctx.clearRect(0, 0, this.W, this.H);

    if (!this._showAnnotations) return;

    ctx.save();
    this._applyZoomTransform(ctx);

    this._regions.forEach((region, i) => {
      const progress = this._regionProgress[i] ?? 0;
      if (progress < 0.6) return; // Labels appear only when blob is mostly revealed

      const labelAlpha = Math.min(1, (progress - 0.6) / 0.4);
      const isHovered  = i === this._hoveredIdx;
      const isSub      = region.type === 'sub_finding';

      if (!isSub || isHovered) {
        this._drawRegionOutline(ctx, region, progress, labelAlpha, isHovered);
        this._drawConfidenceBadge(ctx, region, labelAlpha, isHovered);
      }
    });

    // If hovered, draw full detail callout
    if (this._hoveredIdx >= 0 && this._hoveredIdx < this._regions.length) {
      this._drawHoverCallout(ctx, this._regions[this._hoveredIdx]);
    }

    ctx.restore();
  }

  _drawRegionOutline(ctx, region, progress, alpha, isHovered) {
    const { x, y, w, h } = this._pctToPixels(region.region);
    const [r, g, b] = hexToRgb(region.color);

    ctx.save();
    ctx.globalAlpha = alpha * (isHovered ? 1 : 0.6);
    ctx.strokeStyle = `rgba(${r},${g},${b},1)`;
    ctx.lineWidth   = isHovered ? 2 : 1.5;
    ctx.setLineDash(this.cfg.ANNOTATION_LINE_DASH);
    ctx.shadowColor = region.color;
    ctx.shadowBlur  = isHovered ? 8 : 4;

    // Elliptical outline matching the blob shape
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, w / 2 + 4, h / 2 + 4, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  _drawConfidenceBadge(ctx, region, alpha, isHovered) {
    const { x, y, w } = this._pctToPixels(region.region);
    const [r, g, b]   = hexToRgb(region.color);

    // Short label: "B — Border · 87%"
    const abcdeKey    = region.id?.replace('abcde-', '')?.split('-')[0] ?? '';
    const shortLabel  = abcdeKey
      ? `${abcdeKey} · ${region.confidence}%`
      : `${region.confidence}%`;

    ctx.save();
    ctx.font        = this.cfg.LABEL_FONT;
    ctx.globalAlpha = alpha;

    const textW   = ctx.measureText(shortLabel).width;
    const badgeW  = textW + this.cfg.LABEL_PADDING * 2 + 4;
    const badgeH  = 18;
    const badgeX  = x + w / 2 - badgeW / 2;
    const badgeY  = y - badgeH - 6;

    // Badge background
    ctx.fillStyle = `rgba(${r},${g},${b},${isHovered ? 0.92 : 0.82})`;
    roundRect(ctx, badgeX, badgeY, badgeW, badgeH, 4);
    ctx.fill();

    // Badge text
    ctx.fillStyle   = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(shortLabel, badgeX + this.cfg.LABEL_PADDING + 2, badgeY + badgeH / 2);

    ctx.restore();
  }

  /**
   * Draw expanded callout box for the currently hovered region.
   * Shows: criterion name, confidence ± margin, severity, plain explanation.
   */
  _drawHoverCallout(ctx, region) {
    const { x, y, w, h } = this._pctToPixels(region.region);
    const [r, g, b] = hexToRgb(region.color);

    const lines = [
      region.label ?? 'Finding',
      `Confidence: ${region.confidence}% ± ${region.confidence > 75 ? 6 : region.confidence > 50 ? 9 : 12}%`,
      `Severity: ${region.severity?.toUpperCase()}`,
      ...(region.explanation ? wrapText(region.explanation, 32) : []),
    ];

    const lineH   = 16;
    const pad     = 10;
    const boxW    = 210;
    const boxH    = lines.length * lineH + pad * 2;

    // Position: prefer right of region, fall back to left
    let bx = x + w / 2 + 12;
    let by = y + h / 2 - boxH / 2;
    if (bx + boxW > this.W - 10) bx = x + w / 2 - boxW - 12;
    if (by < 10) by = 10;
    if (by + boxH > this.H - 10) by = this.H - boxH - 10;

    // Shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur  = 16;

    // Background
    ctx.fillStyle = 'rgba(12,15,22,0.93)';
    roundRect(ctx, bx, by, boxW, boxH, 8);
    ctx.fill();

    // Left accent bar
    ctx.fillStyle = `rgba(${r},${g},${b},0.9)`;
    roundRect(ctx, bx, by, 3, boxH, [8, 0, 0, 8]);
    ctx.fill();

    // Border
    ctx.strokeStyle = `rgba(${r},${g},${b},0.35)`;
    ctx.lineWidth   = 0.5;
    ctx.setLineDash([]);
    roundRect(ctx, bx, by, boxW, boxH, 8);
    ctx.stroke();

    ctx.restore();

    // Lines
    ctx.save();
    ctx.textBaseline = 'top';
    lines.forEach((line, i) => {
      ctx.font      = i === 0
        ? '500 12px -apple-system, sans-serif'
        : '11px -apple-system, sans-serif';
      ctx.fillStyle = i === 0
        ? '#ffffff'
        : i === 1
        ? `rgba(${r},${g},${b},0.9)`
        : 'rgba(255,255,255,0.55)';
      ctx.fillText(line, bx + pad + 4, by + pad + i * lineH);
    });
    ctx.restore();

    // Connector line to region
    ctx.save();
    ctx.strokeStyle = `rgba(${r},${g},${b},0.4)`;
    ctx.lineWidth   = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    const fromX = bx < x ? bx + boxW : bx;
    ctx.moveTo(fromX, by + boxH / 2);
    ctx.lineTo(x + w / 2, y + h / 2);
    ctx.stroke();
    ctx.restore();
  }

  // ─── Zoom ──────────────────────────────────────────────────────────────────

  _applyZoomTransform(ctx) {
    if (!this._zoom.active || this._zoom.factor <= 1) return;
    const f   = this._zoom.factor;
    const cx  = this._zoom.cx * this.W;
    const cy  = this._zoom.cy * this.H;
    ctx.translate(cx, cy);
    ctx.scale(f, f);
    ctx.translate(-cx, -cy);
  }

  _animateZoom(cx, cy, targetFactor) {
    const startFactor = this._zoom.factor;
    const startTime   = performance.now();

    const frame = (now) => {
      const t = Math.min((now - startTime) / this.cfg.ZOOM_ANIMATION_MS, 1);
      const ease = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t; // easeInOut
      this._zoom = {
        active:   true,
        cx, cy,
        factor:   startFactor + (targetFactor - startFactor) * ease,
        progress: t,
      };
      this._drawBase();
      this._drawHeatmap();
      if (this._scanComplete) this._drawAnnotations(true);
      if (t < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  _resetZoom() {
    this._animateZoom(0.5, 0.5, 1);
    setTimeout(() => { this._zoom.active = false; }, this.cfg.ZOOM_ANIMATION_MS + 50);
  }

  // ─── Interaction ───────────────────────────────────────────────────────────

  _bindEvents() {
    const el = this._canvasAnno;

    el.addEventListener('mousemove', (e) => this._onMouseMove(e));
    el.addEventListener('mouseleave', () => {
      this._hoveredIdx = -1;
      if (this.opts.onRegionHover) this.opts.onRegionHover(null);
      if (this._scanComplete) this._drawAnnotations(true);
    });
    el.addEventListener('click', (e) => this._onClick(e));
    el.style.cursor = 'crosshair';
  }

  _canvasPoint(e) {
    const rect  = this._canvasAnno.getBoundingClientRect();
    const scaleX = this.W / rect.width;
    const scaleY = this.H / rect.height;
    let px = (e.clientX - rect.left) * scaleX;
    let py = (e.clientY - rect.top)  * scaleY;

    // Undo zoom transform for hit testing
    if (this._zoom.active && this._zoom.factor > 1) {
      const cx = this._zoom.cx * this.W;
      const cy = this._zoom.cy * this.H;
      px = (px - cx) / this._zoom.factor + cx;
      py = (py - cy) / this._zoom.factor + cy;
    }
    return { px, py };
  }

  _hitTest(px, py) {
    // Test from highest to lowest z-order (highest confidence = top)
    for (let i = this._regions.length - 1; i >= 0; i--) {
      const r = this._regions[i];
      if ((this._regionProgress[i] ?? 0) < 0.5) continue;
      const { x, y, w, h } = this._pctToPixels(r.region);
      const cx = x + w / 2, cy = y + h / 2;
      const rx = w / 2 + 8,  ry = h / 2 + 8;
      // Point-in-ellipse test
      const dx = (px - cx) / rx, dy = (py - cy) / ry;
      if (dx * dx + dy * dy <= 1) return i;
    }
    return -1;
  }

  _onMouseMove(e) {
    if (!this._scanComplete) return;
    const { px, py } = this._canvasPoint(e);
    const idx = this._hitTest(px, py);

    if (idx !== this._hoveredIdx) {
      this._hoveredIdx = idx;
      this._canvasAnno.style.cursor = idx >= 0 ? 'pointer' : 'crosshair';
      if (this.opts.onRegionHover) this.opts.onRegionHover(idx >= 0 ? this._regions[idx] : null);
      this._drawAnnotations(true);
    }
  }

  _onClick(e) {
    if (!this._scanComplete) return;
    const { px, py } = this._canvasPoint(e);
    const idx = this._hitTest(px, py);

    if (idx >= 0) {
      if (this.opts.onRegionClick) this.opts.onRegionClick(this._regions[idx], idx);
      // Toggle zoom
      const r     = this._regions[idx].region;
      const isSameRegion = this._zoom.active &&
        Math.abs(this._zoom.cx - (r.x + r.w / 2) / 100) < 0.05;
      isSameRegion ? this._resetZoom() : this.zoomToRegion(idx);
    } else {
      this._resetZoom();
    }
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  /** Convert percentage-based region to pixel coords on the canvas. */
  _pctToPixels(region) {
    return {
      x: (region.x / 100) * this.W,
      y: (region.y / 100) * this.H,
      w: (region.w / 100) * this.W,
      h: (region.h / 100) * this.H,
    };
  }

  /** Get the draw rect for fitting the image inside the canvas. */
  _fitRect() {
    if (!this._image) return { dx: 0, dy: 0, dw: this.W, dh: this.H };
    const imgAR    = this._image.naturalWidth  / this._image.naturalHeight;
    const canvasAR = this.W / this.H;
    let dw, dh;
    if (imgAR > canvasAR) { dw = this.W; dh = this.W / imgAR; }
    else                  { dh = this.H; dw = this.H * imgAR; }
    return { dx: (this.W - dw) / 2, dy: (this.H - dh) / 2, dw, dh };
  }

  _clearHeatmap()     { this._ctxHeat.clearRect(0, 0, this.W, this.H); }
  _clearAnnotations() { this._ctxAnno.clearRect(0, 0, this.W, this.H); }

  /** Destroy all canvases and remove event listeners. */
  destroy() {
    this.stopScan();
    [this._canvasBase, this._canvasHeat, this._canvasAnno, this._scanLine]
      .forEach(el => el?.remove());
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 3: Utility Functions
// ─────────────────────────────────────────────────────────────────────────────

/** Parse a hex color string into [r, g, b] array. */
function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const full  = clean.length === 3
    ? clean.split('').map(c => c + c).join('')
    : clean;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Draw a rounded rectangle path (without filling/stroking). */
function roundRect(ctx, x, y, w, h, r) {
  const radii = Array.isArray(r) ? r : [r, r, r, r];
  ctx.beginPath();
  ctx.moveTo(x + radii[0], y);
  ctx.lineTo(x + w - radii[1], y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radii[1]);
  ctx.lineTo(x + w, y + h - radii[2]);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radii[2], y + h);
  ctx.lineTo(x + radii[3], y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radii[3]);
  ctx.lineTo(x, y + radii[0]);
  ctx.quadraticCurveTo(x, y, x + radii[0], y);
  ctx.closePath();
}

/** Word-wrap text to a max character width. */
function wrapText(text, maxChars) {
  const words  = text.split(' ');
  const lines  = [];
  let current  = '';
  for (const word of words) {
    if ((current + ' ' + word).trim().length > maxChars) {
      if (current) lines.push(current);
      current = word;
    } else {
      current = (current + ' ' + word).trim();
    }
  }
  if (current) lines.push(current);
  return lines;
}

export const DEFAULT_CONFIG_EXPORT = DEFAULT_CONFIG;
