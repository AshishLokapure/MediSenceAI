/**
 * MediSense AI — Image Preprocessing Pipeline
 * Handles: DICOM parsing, image normalization (CLAHE), base64 encoding,
 * quality validation, and tiling for large images.
 *
 * Dependencies (load via CDN or npm):
 *   - dcmjs:        npm install dcmjs
 *   - cornerstone:  npm install cornerstone-core cornerstone-wado-image-loader
 *   - No OpenCV needed — normalization done via Canvas API
 */

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 1: Constants & Configuration
// ─────────────────────────────────────────────────────────────────────────────

const CONFIG = {
  TARGET_SIZE: 1024,          // Resize longest edge to this (px)
  MAX_FILE_MB: 20,            // Reject files over this size
  MIN_DIMENSION: 512,         // Reject images smaller than this
  TILE_SIZE: 1024,            // Size of each tile for large images
  TILE_OVERLAP: 0.2,          // 20% overlap between tiles
  CLAHE_CLIP_LIMIT: 2.0,      // CLAHE contrast clip limit
  CLAHE_GRID: 8,              // CLAHE tile grid size (8×8)
  QUALITY_THRESHOLD: 6,       // Min quality score (1–10) to proceed
  MULTI_PASS_COUNT: 3,        // Number of AI analysis passes
  JPEG_QUALITY: 0.92,         // Output JPEG quality for base64
  SUPPORTED_TYPES: ['image/jpeg', 'image/png', 'image/dicom', 'application/dicom'],
  SUPPORTED_EXTENSIONS: ['.jpg', '.jpeg', '.png', '.dcm', '.dicom'],
};

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 2: Main Entry Point
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Full preprocessing pipeline.
 * @param {File} file - The uploaded file from <input type="file">
 * @param {string} scanType - 'skin_lesion' | 'chest_xray' | 'brain_mri' | 'retinal_scan'
 * @param {function} onProgress - Callback: ({ step, pct, message }) => void
 * @returns {Promise<PreprocessResult>}
 */
export async function preprocessImage(file, scanType, onProgress = () => {}) {
  const progress = (step, pct, message) => onProgress({ step, pct, message });

  // Step 1 — Validate file
  progress('validate', 5, 'Validating file...');
  const validation = validateFile(file);
  if (!validation.ok) throw new PreprocessError(validation.error, 'VALIDATION_FAILED');

  // Step 2 — Detect file type & decode
  progress('decode', 15, 'Decoding image...');
  const isDICOM = isDicomFile(file);
  let imageData, metadata;

  if (isDICOM) {
    const dicomResult = await parseDICOM(file, (pct) =>
      progress('decode', 15 + pct * 0.15, `Parsing DICOM... ${pct}%`)
    );
    imageData = dicomResult.imageData;
    metadata  = dicomResult.metadata;
  } else {
    imageData = await decodeStandardImage(file);
    metadata  = extractBasicMetadata(file);
  }

  // Step 3 — Validate dimensions
  progress('dimensions', 32, 'Checking image dimensions...');
  if (imageData.width < CONFIG.MIN_DIMENSION || imageData.height < CONFIG.MIN_DIMENSION) {
    throw new PreprocessError(
      `Image too small (${imageData.width}×${imageData.height}px). Minimum: ${CONFIG.MIN_DIMENSION}×${CONFIG.MIN_DIMENSION}px.`,
      'TOO_SMALL'
    );
  }

  // Step 4 — Resize to target size (preserving aspect ratio, with padding)
  progress('resize', 40, 'Resizing image...');
  const resized = resizeWithPadding(imageData, CONFIG.TARGET_SIZE);

  // Step 5 — CLAHE contrast enhancement
  progress('clahe', 55, 'Enhancing contrast (CLAHE)...');
  const enhanced = applyCLAHE(resized, CONFIG.CLAHE_CLIP_LIMIT, CONFIG.CLAHE_GRID);

  // Step 6 — Normalize pixel values (0–255 range)
  progress('normalize', 65, 'Normalizing pixel values...');
  const normalized = normalizePixels(enhanced);

  // Step 7 — Quality check
  progress('quality', 75, 'Assessing image quality...');
  const quality = assessImageQuality(normalized, scanType);
  if (quality.score < CONFIG.QUALITY_THRESHOLD) {
    throw new PreprocessError(
      `Image quality too low (${quality.score}/10): ${quality.reason}`,
      'LOW_QUALITY',
      { quality }
    );
  }

  // Step 8 — Check if tiling is needed (images > 2048px before resize)
  progress('tile', 82, 'Preparing image data...');
  const needsTiling = imageData.width > 2048 || imageData.height > 2048;
  let tiles = null;
  if (needsTiling) {
    tiles = createTiles(normalized, CONFIG.TILE_SIZE, CONFIG.TILE_OVERLAP);
    progress('tile', 88, `Created ${tiles.length} tiles with 20% overlap`);
  }

  // Step 9 — Base64 encode
  progress('encode', 92, 'Encoding for AI analysis...');
  const base64 = await canvasToBase64(normalized, CONFIG.JPEG_QUALITY);
  const tileBase64s = tiles ? await Promise.all(tiles.map(t => canvasToBase64(t, CONFIG.JPEG_QUALITY))) : null;

  // Step 10 — Build result
  progress('done', 100, 'Preprocessing complete');

  return {
    base64,                         // Full image base64 (for single-pass)
    tileBase64s,                    // Tile base64s (for large images, null otherwise)
    tileCount: tiles?.length ?? 1,
    tileOverlap: CONFIG.TILE_OVERLAP,
    metadata,                       // DICOM or basic metadata
    quality,                        // Quality assessment result
    dimensions: {
      original: { width: imageData.width, height: imageData.height },
      processed: { width: normalized.width, height: normalized.height },
    },
    scanType,
    isDICOM,
    mediaType: 'image/jpeg',
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 3: File Validation
// ─────────────────────────────────────────────────────────────────────────────

function validateFile(file) {
  if (!file) return { ok: false, error: 'No file provided.' };

  const ext = '.' + file.name.split('.').pop().toLowerCase();
  const sizeMB = file.size / (1024 * 1024);

  if (sizeMB > CONFIG.MAX_FILE_MB)
    return { ok: false, error: `File too large (${sizeMB.toFixed(1)}MB). Max: ${CONFIG.MAX_FILE_MB}MB.` };

  if (!CONFIG.SUPPORTED_EXTENSIONS.includes(ext) && !CONFIG.SUPPORTED_TYPES.includes(file.type))
    return { ok: false, error: `Unsupported format: ${ext}. Use JPEG, PNG, or DICOM.` };

  return { ok: true };
}

function isDicomFile(file) {
  const ext = '.' + file.name.split('.').pop().toLowerCase();
  return ext === '.dcm' || ext === '.dicom' ||
    file.type === 'image/dicom' || file.type === 'application/dicom';
}

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 4: DICOM Parsing
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Parse a DICOM file using dcmjs + cornerstoneWADOImageLoader.
 * Returns pixel ImageData and structured metadata.
 *
 * SETUP REQUIRED:
 *   import dcmjs from 'dcmjs';
 *   import cornerstone from 'cornerstone-core';
 *   import cornerstoneWADOImageLoader from 'cornerstone-wado-image-loader';
 *   cornerstoneWADOImageLoader.external.cornerstone = cornerstone;
 *   cornerstoneWADOImageLoader.configure({ useWebWorkers: true });
 */
async function parseDICOM(file, onProgress) {
  onProgress(10);

  // Read file as ArrayBuffer
  const arrayBuffer = await readFileAsArrayBuffer(file);
  onProgress(30);

  // Parse DICOM tags using dcmjs
  const dicomData = window.dcmjs.data.DicomMessage.readFile(arrayBuffer);
  const dataset   = window.dcmjs.data.DicomMetaDictionary.naturalizeDataset(dicomData.dict);
  onProgress(50);

  // Extract clinically relevant metadata
  const metadata = {
    patientName:      dataset.PatientName?.Alphabetic ?? 'Unknown',
    patientID:        dataset.PatientID ?? null,
    patientAge:       dataset.PatientAge ?? null,
    patientSex:       dataset.PatientSex ?? null,
    studyDate:        dataset.StudyDate ?? null,
    studyDescription: dataset.StudyDescription ?? null,
    modality:         dataset.Modality ?? null,        // CT, MR, CR, US, etc.
    bodyPart:         dataset.BodyPartExamined ?? null,
    institutionName:  dataset.InstitutionName ?? null,
    rows:             dataset.Rows,
    columns:          dataset.Columns,
    bitsAllocated:    dataset.BitsAllocated,
    pixelSpacing:     dataset.PixelSpacing ?? null,    // [row_mm, col_mm]
    windowCenter:     dataset.WindowCenter ?? null,    // For windowing
    windowWidth:      dataset.WindowWidth ?? null,
  };
  onProgress(70);

  // Render DICOM pixel data to canvas via Cornerstone
  // Cornerstone handles: 12/16-bit pixels, window/level, compressed transfer syntaxes
  const imageId = window.cornerstoneWADOImageLoader.wadouri.fileManager.add(file);
  const image   = await window.cornerstone.loadImage(imageId);
  onProgress(85);

  // Draw to off-screen canvas to get standard ImageData (8-bit RGBA)
  const canvas    = new OffscreenCanvas(image.width, image.height);
  const ctx       = canvas.getContext('2d');
  window.cornerstone.renderToCanvas(canvas, image);
  const imageData = ctx.getImageData(0, 0, image.width, image.height);
  onProgress(100);

  // Apply DICOM windowing if metadata available
  if (metadata.windowCenter && metadata.windowWidth) {
    applyWindowLevel(imageData, metadata.windowCenter, metadata.windowWidth);
  }

  return { imageData, metadata };
}

/**
 * Apply DICOM window/level transform to ImageData in-place.
 * Clamps pixel values to [windowCenter - windowWidth/2, windowCenter + windowWidth/2].
 */
function applyWindowLevel(imageData, center, width) {
  const low  = center - width / 2;
  const high = center + width / 2;
  const data = imageData.data;

  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const v = data[i + c];
      data[i + c] = Math.round(Math.max(0, Math.min(255, ((v - low) / (high - low)) * 255)));
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 5: Standard Image Decoding (JPEG / PNG)
// ─────────────────────────────────────────────────────────────────────────────

async function decodeStandardImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = new OffscreenCanvas(img.naturalWidth, img.naturalHeight);
      const ctx    = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      resolve(ctx.getImageData(0, 0, img.naturalWidth, img.naturalHeight));
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new PreprocessError('Failed to decode image file.', 'DECODE_FAILED'));
    };

    img.src = url;
  });
}

function extractBasicMetadata(file) {
  return {
    fileName:     file.name,
    fileSizeMB:   (file.size / 1024 / 1024).toFixed(2),
    lastModified: new Date(file.lastModified).toISOString(),
    mimeType:     file.type,
    modality:     null,
    patientName:  null,
    studyDate:    null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 6: Resize with Aspect-Ratio Padding
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Resize ImageData so the longest edge = targetSize.
 * Pads the shorter dimension with black to produce a square canvas.
 * Stores padding offsets for coordinate un-mapping later.
 */
function resizeWithPadding(imageData, targetSize) {
  const { width: srcW, height: srcH } = imageData;
  const scale  = targetSize / Math.max(srcW, srcH);
  const scaledW = Math.round(srcW * scale);
  const scaledH = Math.round(srcH * scale);

  const padX = Math.floor((targetSize - scaledW) / 2);
  const padY = Math.floor((targetSize - scaledH) / 2);

  const src    = new OffscreenCanvas(srcW, srcH);
  const srcCtx = src.getContext('2d');
  srcCtx.putImageData(imageData, 0, 0);

  const out    = new OffscreenCanvas(targetSize, targetSize);
  const outCtx = out.getContext('2d');

  // Fill black background (important for DICOM which may have transparent areas)
  outCtx.fillStyle = '#000000';
  outCtx.fillRect(0, 0, targetSize, targetSize);

  // Draw scaled image centered in the square canvas
  outCtx.drawImage(src, 0, 0, srcW, srcH, padX, padY, scaledW, scaledH);

  const result = outCtx.getImageData(0, 0, targetSize, targetSize);

  // Attach padding metadata for coordinate remapping
  result._paddingMeta = { padX, padY, scaledW, scaledH, scale, srcW, srcH, targetSize };

  return result;
}

/**
 * Convert a percentage-based bounding box (from AI output) back to
 * original image pixel coordinates using stored padding metadata.
 *
 * @param {{ x, y, w, h }} pctBox - AI bounding box in % of processed image
 * @param {object} paddingMeta    - _paddingMeta from resizeWithPadding result
 * @returns {{ x, y, w, h }}      - Pixel coords in original image space
 */
export function unmapBoundingBox(pctBox, paddingMeta) {
  const { padX, padY, scaledW, scaledH, scale, targetSize } = paddingMeta;
  const px = (v, dim) => v / 100 * targetSize;

  const absX = px(pctBox.x) - padX;
  const absY = px(pctBox.y) - padY;
  const absW = px(pctBox.w);
  const absH = px(pctBox.h);

  return {
    x: Math.round(absX / scale),
    y: Math.round(absY / scale),
    w: Math.round(absW / scale),
    h: Math.round(absH / scale),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 7: CLAHE Contrast Enhancement (Canvas-native implementation)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Contrast Limited Adaptive Histogram Equalization (CLAHE).
 * Enhances local contrast without over-amplifying noise.
 * Pure Canvas/JS — no OpenCV dependency needed.
 *
 * @param {ImageData} imageData
 * @param {number} clipLimit  - Max slope of CDF (2.0 is standard for medical)
 * @param {number} gridSize   - Number of tiles per axis (8 = 8×8 grid)
 * @returns {ImageData}
 */
function applyCLAHE(imageData, clipLimit = 2.0, gridSize = 8) {
  const { width, height, data } = imageData;
  const output = new ImageData(new Uint8ClampedArray(data), width, height);

  // Convert to grayscale luminance channel for equalization
  const gray = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    gray[i] = 0.299 * r + 0.587 * g + 0.114 * b; // Rec.601 luminance
  }

  const tileW = Math.ceil(width  / gridSize);
  const tileH = Math.ceil(height / gridSize);

  // Build per-tile CLAHEd lookup tables
  const luts = Array.from({ length: gridSize }, () => new Array(gridSize));

  for (let ty = 0; ty < gridSize; ty++) {
    for (let tx = 0; tx < gridSize; tx++) {
      const x0 = tx * tileW, x1 = Math.min(x0 + tileW, width);
      const y0 = ty * tileH, y1 = Math.min(y0 + tileH, height);

      // Histogram for this tile
      const hist = new Float32Array(256);
      let count = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          hist[Math.round(gray[y * width + x])]++;
          count++;
        }
      }

      // Clip histogram & redistribute excess to all bins
      const clipThreshold = clipLimit * (count / 256);
      let excess = 0;
      for (let i = 0; i < 256; i++) {
        if (hist[i] > clipThreshold) { excess += hist[i] - clipThreshold; hist[i] = clipThreshold; }
      }
      const redistPerBin = excess / 256;
      for (let i = 0; i < 256; i++) hist[i] += redistPerBin;

      // Build CDF → lookup table (0–255)
      const lut = new Uint8Array(256);
      let cdf = 0, cdfMin = -1;
      for (let i = 0; i < 256; i++) {
        cdf += hist[i];
        if (cdfMin < 0 && hist[i] > 0) cdfMin = cdf;
        lut[i] = Math.round(((cdf - cdfMin) / (count - cdfMin)) * 255);
      }
      luts[ty][tx] = lut;
    }
  }

  // Bilinear interpolation between tile LUTs for smooth result
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const gv  = Math.round(gray[y * width + x]);

      // Which tile region are we in?
      const tx  = Math.min(Math.floor(x / tileW), gridSize - 1);
      const ty  = Math.min(Math.floor(y / tileH), gridSize - 1);
      const tx2 = Math.min(tx + 1, gridSize - 1);
      const ty2 = Math.min(ty + 1, gridSize - 1);

      // Fractional position within tile
      const fx  = (x - tx * tileW)  / tileW;
      const fy  = (y - ty * tileH)  / tileH;

      // Bilinear blend of 4 surrounding tile LUTs
      const v00 = luts[ty ][tx ][gv];
      const v10 = luts[ty ][tx2][gv];
      const v01 = luts[ty2][tx ][gv];
      const v11 = luts[ty2][tx2][gv];

      const mapped = Math.round(
        v00 * (1 - fx) * (1 - fy) +
        v10 * fx       * (1 - fy) +
        v01 * (1 - fx) * fy       +
        v11 * fx       * fy
      );

      // Apply enhancement: blend original color channels with enhanced luminance
      const i    = (y * width + x) * 4;
      const orig = gray[y * width + x];
      const gain = orig > 0 ? mapped / orig : 1;

      output.data[i    ] = Math.min(255, Math.round(data[i    ] * gain));
      output.data[i + 1] = Math.min(255, Math.round(data[i + 1] * gain));
      output.data[i + 2] = Math.min(255, Math.round(data[i + 2] * gain));
      output.data[i + 3] = data[i + 3]; // Alpha unchanged
    }
  }

  return output;
}

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 8: Pixel Normalization
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Stretch pixel values to use the full 0–255 range.
 * Critical for DICOM images which may use only a narrow range (e.g., 1200–3000 HU).
 */
function normalizePixels(imageData) {
  const data   = imageData.data;
  const output = new ImageData(new Uint8ClampedArray(data), imageData.width, imageData.height);
  const out    = output.data;

  let min = 255, max = 0;
  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (lum < min) min = lum;
    if (lum > max) max = lum;
  }

  const range = max - min || 1;
  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      out[i + c] = Math.round(((data[i + c] - min) / range) * 255);
    }
    out[i + 3] = data[i + 3];
  }

  return output;
}

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 9: Image Quality Assessment
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Heuristic quality assessment. Returns score 1–10 + reason string.
 * Checks: blurriness (Laplacian variance), brightness, contrast, and
 * scan-type-specific checks (e.g., skin lesion must have a clear center).
 */
function assessImageQuality(imageData, scanType) {
  const { width, height, data } = imageData;
  const issues = [];
  let score = 10;

  // 1. Blurriness — Laplacian variance (low variance = blurry)
  const grayPixels = [];
  for (let i = 0; i < data.length; i += 4) {
    grayPixels.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
  }

  let laplacianVar = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const lap = -grayPixels[idx - width] - grayPixels[idx - 1]
                  + 4 * grayPixels[idx]
                  - grayPixels[idx + 1] - grayPixels[idx + width];
      laplacianVar += lap * lap;
    }
  }
  laplacianVar /= (width - 2) * (height - 2);

  if (laplacianVar < 100) {
    score -= 3;
    issues.push('image appears blurry');
  } else if (laplacianVar < 300) {
    score -= 1;
    issues.push('moderate sharpness');
  }

  // 2. Brightness check — mean luminance
  const meanLum = grayPixels.reduce((a, b) => a + b, 0) / grayPixels.length;
  if (meanLum < 30)  { score -= 2; issues.push('image too dark');   }
  if (meanLum > 220) { score -= 2; issues.push('image overexposed'); }

  // 3. Contrast check — standard deviation of luminance
  const variance = grayPixels.reduce((s, v) => s + (v - meanLum) ** 2, 0) / grayPixels.length;
  const stdDev   = Math.sqrt(variance);
  if (stdDev < 20) { score -= 2; issues.push('very low contrast');  }
  if (stdDev < 40) { score -= 1; issues.push('low contrast');       }

  // 4. Scan-type-specific checks
  if (scanType === 'skin_lesion') {
    // Center region should have a lesion (darker than surround)
    const centerMean = regionMean(data, width, height, 0.3, 0.3, 0.4, 0.4);
    const edgeMean   = regionMean(data, width, height, 0.0, 0.0, 1.0, 0.1);
    if (centerMean > edgeMean - 10) { score -= 1; issues.push('lesion may not be centered'); }
  }

  if (scanType === 'chest_xray') {
    // Chest X-ray should be mostly grayscale (low saturation)
    const saturation = measureSaturation(data);
    if (saturation > 30) { score -= 2; issues.push('image may not be an X-ray (high color saturation)'); }
  }

  score = Math.max(1, Math.min(10, score));

  return {
    score,
    passed: score >= CONFIG.QUALITY_THRESHOLD,
    reason: issues.length ? issues.join(', ') : 'good quality',
    metrics: { laplacianVar: Math.round(laplacianVar), meanLum: Math.round(meanLum), stdDev: Math.round(stdDev) },
  };
}

function regionMean(data, width, height, x0pct, y0pct, x1pct, y1pct) {
  const x0 = Math.floor(x0pct * width),  x1 = Math.floor(x1pct * width);
  const y0 = Math.floor(y0pct * height), y1 = Math.floor(y1pct * height);
  let sum = 0, count = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * width + x) * 4;
      sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      count++;
    }
  }
  return count ? sum / count : 0;
}

function measureSaturation(data) {
  let totalSat = 0, count = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    totalSat += max > 0 ? (max - min) / max : 0;
    count++;
  }
  return (totalSat / count) * 100;
}

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 10: Tiling (for images > 2048px)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Split an ImageData into overlapping tiles.
 * Returns array of ImageData tiles, each with _tileMeta for coordinate stitching.
 */
function createTiles(imageData, tileSize, overlap) {
  const { width, height } = imageData;
  const step   = Math.floor(tileSize * (1 - overlap));
  const tiles  = [];

  const src    = new OffscreenCanvas(width, height);
  const srcCtx = src.getContext('2d');
  srcCtx.putImageData(imageData, 0, 0);

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const w  = Math.min(tileSize, width  - x);
      const h  = Math.min(tileSize, height - y);
      if (w < tileSize * 0.5 || h < tileSize * 0.5) continue; // Skip tiny edge tiles

      const tile    = new OffscreenCanvas(tileSize, tileSize);
      const tileCtx = tile.getContext('2d');
      tileCtx.fillStyle = '#000';
      tileCtx.fillRect(0, 0, tileSize, tileSize);
      tileCtx.drawImage(src, x, y, w, h, 0, 0, w, h);

      const tileData       = tileCtx.getImageData(0, 0, tileSize, tileSize);
      tileData._tileMeta   = { srcX: x, srcY: y, srcW: w, srcH: h, imgW: width, imgH: height };
      tiles.push(tileData);
    }
  }

  return tiles;
}

/**
 * Merge bounding boxes from multiple tiles back into full-image coordinates.
 * Deduplicates overlapping detections from overlapping tiles using IoU threshold.
 *
 * @param {Array<{ boxes, tileIndex }>} tileResults
 * @param {Array<object>} tileMetas - _tileMeta from each tile
 * @param {number} iouThreshold - Suppress duplicate boxes above this IoU (default 0.5)
 */
export function mergeTileResults(tileResults, tileMetas, iouThreshold = 0.5) {
  const allBoxes = [];

  for (const { boxes, tileIndex } of tileResults) {
    const meta = tileMetas[tileIndex];
    for (const box of boxes) {
      // Convert tile-relative % coords to full-image % coords
      const absX = (box.x / 100 * meta.srcW + meta.srcX) / meta.imgW * 100;
      const absY = (box.y / 100 * meta.srcH + meta.srcY) / meta.imgH * 100;
      const absW = box.w / 100 * meta.srcW / meta.imgW * 100;
      const absH = box.h / 100 * meta.srcH / meta.imgH * 100;
      allBoxes.push({ ...box, x: absX, y: absY, w: absW, h: absH });
    }
  }

  // Non-Maximum Suppression: remove duplicate boxes with IoU > threshold
  return nms(allBoxes, iouThreshold);
}

function iou(a, b) {
  const ax2 = a.x + a.w, ay2 = a.y + a.h;
  const bx2 = b.x + b.w, by2 = b.y + b.h;
  const ix  = Math.max(0, Math.min(ax2, bx2) - Math.max(a.x, b.x));
  const iy  = Math.max(0, Math.min(ay2, by2) - Math.max(a.y, b.y));
  const intersection = ix * iy;
  const union = a.w * a.h + b.w * b.h - intersection;
  return union > 0 ? intersection / union : 0;
}

function nms(boxes, threshold) {
  const sorted    = [...boxes].sort((a, b) => b.confidence - a.confidence);
  const kept      = [];
  const suppressed = new Set();

  for (let i = 0; i < sorted.length; i++) {
    if (suppressed.has(i)) continue;
    kept.push(sorted[i]);
    for (let j = i + 1; j < sorted.length; j++) {
      if (!suppressed.has(j) && iou(sorted[i], sorted[j]) > threshold) {
        suppressed.add(j);
      }
    }
  }
  return kept;
}

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 11: Base64 Encoding
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Convert an ImageData to a base64 JPEG string.
 * Returns the full data URL (data:image/jpeg;base64,...).
 */
async function canvasToBase64(imageData, quality = 0.92) {
  const canvas = new OffscreenCanvas(imageData.width, imageData.height);
  const ctx    = canvas.getContext('2d');
  ctx.putImageData(imageData, 0, 0);

  // OffscreenCanvas doesn't have toDataURL — use convertToBlob + FileReader
  // For regular Canvas (in browser main thread), use: canvas.toDataURL('image/jpeg', quality)
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
  return blobToBase64(blob);
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = () => resolve(reader.result); // Full data URL
    reader.onerror = () => reject(new Error('Base64 encoding failed'));
    reader.readAsDataURL(blob);
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 12: Utilities
// ─────────────────────────────────────────────────────────────────────────────

function readFileAsArrayBuffer(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = (e) => resolve(e.target.result);
    reader.onerror = ()  => reject(new PreprocessError('Failed to read file.', 'READ_FAILED'));
    reader.readAsArrayBuffer(file);
  });
}

export class PreprocessError extends Error {
  constructor(message, code, data = {}) {
    super(message);
    this.name = 'PreprocessError';
    this.code = code;
    this.data = data;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 13: Claude API Integration Helper
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Build the messages array for the Claude API call.
 * Handles both single-image and tiled cases.
 *
 * @param {PreprocessResult} preprocessResult
 * @param {string} systemPrompt - Scan-type-specific system prompt
 * @returns {Array} messages array for fetch('/api/analyze')
 */
export function buildClaudePayload(preprocessResult, systemPrompt) {
  const { base64, tileBase64s, metadata, scanType, dimensions } = preprocessResult;

  const contextText = [
    `Scan type: ${scanType.replace('_', ' ')}`,
    metadata.modality    ? `Modality: ${metadata.modality}`           : null,
    metadata.bodyPart    ? `Body part: ${metadata.bodyPart}`          : null,
    metadata.patientAge  ? `Patient age: ${metadata.patientAge}`      : null,
    metadata.patientSex  ? `Patient sex: ${metadata.patientSex}`      : null,
    metadata.studyDate   ? `Study date: ${metadata.studyDate}`        : null,
    `Original dimensions: ${dimensions.original.width}×${dimensions.original.height}px`,
    `Processed dimensions: ${dimensions.processed.width}×${dimensions.processed.height}px`,
  ].filter(Boolean).join('\n');

  const imageContents = (tileBase64s ?? [base64]).map((b64, i) => ({
    type:   'image',
    source: {
      type:       'base64',
      media_type: 'image/jpeg',
      data:       b64.replace(/^data:image\/jpeg;base64,/, ''),
    },
    ...(tileBase64s ? { cache_control: { type: 'ephemeral' } } : {}),
  }));

  return {
    model:      'claude-sonnet-4-6',
    max_tokens: 1500,
    system:     systemPrompt,
    messages: [
      {
        role: 'user',
        content: [
          ...imageContents,
          {
            type: 'text',
            text: `${contextText}\n\nAnalyze this medical image and return ONLY a JSON object. No preamble.`,
          },
        ],
      },
    ],
  };
}

/**
 * Example scan-type system prompts.
 * Each forces structured JSON output with percentage-based bounding boxes.
 */
export const SYSTEM_PROMPTS = {

  skin_lesion: `You are a dermatology AI assistant trained on the ISIC dataset.
Analyze the skin lesion image using the ABCDE criteria.
Return ONLY valid JSON in this exact schema — no markdown, no explanation:
{
  "findings": [
    {
      "name": "string (e.g. Irregular border, Asymmetry, Color variation)",
      "severity": "low|moderate|high",
      "confidence": number (0-100),
      "region": { "x": number, "y": number, "w": number, "h": number },
      "explanation_plain": "string (1 sentence, no jargon)",
      "explanation_medical": "string (1 sentence, clinical terminology)"
    }
  ],
  "overall_risk": "low|moderate|high",
  "overall_confidence": number (0-100),
  "recommendation": "string (1 sentence)",
  "differential": ["string", "string"]
}
Region coordinates are percentages of the image dimensions (0–100).
Report only findings you can clearly identify. Do not hallucinate findings.`,

  chest_xray: `You are a radiology AI assistant.
Analyze this chest X-ray for the following: pneumonia, pleural effusion, cardiomegaly, pneumothorax, atelectasis, pulmonary edema.
Return ONLY valid JSON — no markdown, no preamble:
{
  "findings": [
    {
      "name": "string",
      "severity": "low|moderate|high",
      "confidence": number (0-100),
      "region": { "x": number, "y": number, "w": number, "h": number },
      "explanation_plain": "string",
      "explanation_medical": "string"
    }
  ],
  "overall_risk": "low|moderate|high",
  "overall_confidence": number,
  "recommendation": "string",
  "differential": ["string"]
}
Coordinates are % of image. Only report clearly visible findings.`,

  brain_mri: `You are a neuroradiology AI assistant.
Analyze this brain MRI for: mass effect, midline shift, signal intensity abnormalities, hemorrhage, infarct, white matter changes.
Return ONLY valid JSON:
{
  "findings": [ { "name": "string", "severity": "low|moderate|high", "confidence": number, "region": { "x": number, "y": number, "w": number, "h": number }, "explanation_plain": "string", "explanation_medical": "string" } ],
  "overall_risk": "low|moderate|high",
  "overall_confidence": number,
  "recommendation": "string",
  "differential": ["string"]
}`,

  retinal_scan: `You are an ophthalmology AI assistant.
Analyze this retinal scan for: diabetic retinopathy (graded 0–4), macular degeneration, glaucomatous changes, hemorrhages, exudates, neovascularization.
Return ONLY valid JSON with the same schema as above.`,
};

export const CONFIG_EXPORT = CONFIG;
