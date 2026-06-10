# MediSense AI Diagnostics - Pipeline Monitoring & Debugging

## Real-Time Pipeline Stages

When you click "Analyze", the pipeline runs through 7 stages. Monitor them in the browser console:

```
Stage 1: QUALITY_GATE (1-2 seconds)
├─ Validating image dimensions
├─ Checking image clarity (Laplacian variance)
├─ Running quality assessment
└─ ✓ Quality score: 8/10

Stage 2: PREPROCESSING (0.3-1 second)
├─ Parsing image format (JPEG/PNG/DICOM)
├─ Converting to RGB if needed
├─ Applying CLAHE enhancement
├─ Creating tiles (if >2MB)
└─ ✓ Base64 encoded: 850KB

Stage 3: ANALYSIS_PASS_1 (2-3 seconds)
├─ Claude API call (Primary prompt)
├─ Extracting ABCDE criteria
├─ Mapping bounding boxes
└─ ✓ Confidence: 0.78

Stage 4: ANALYSIS_PASS_2 (2-3 seconds)
├─ Claude API call (Secondary prompt - reduced anchoring)
├─ Extracting ABCDE criteria
└─ ✓ Confidence: 0.82

Stage 5: ANALYSIS_PASS_3 (2-3 seconds)
├─ Claude API call (Tertiary prompt - different perspective)
├─ Extracting ABCDE criteria
└─ ✓ Confidence: 0.80

Stage 6: CALIBRATION (<0.5 seconds)
├─ Applying Platt scaling (A=1.08, B=-0.04)
├─ Computing uncertainty margins
├─ Generating confidence range
└─ ✓ Calibrated: 0.79 ± 0.07 (65%-93%)

Stage 7: REPORTING (<1 second)
├─ Building differential diagnoses
├─ Generating dual-mode narratives
├─ Creating recommendations
└─ ✓ Report ready
```

---

## Console Logging

Enable debug output by setting in `.env`:

```bash
REACT_APP_DEBUG_MODE=true
REACT_APP_DEBUG_STAGES=true
```

Then check browser console (F12 → Console tab):

### **Quality Gate**
```
[QUALITY_GATE] Starting image validation (timeout: 8s)
[QUALITY_GATE] Image dimensions: 1024×768
[QUALITY_GATE] Laplacian variance: 87 (threshold: 50) ✓
[QUALITY_GATE] Quality score: 8/10
[QUALITY_GATE] ✓ PASSED - proceeding to analysis
```

### **Preprocessing**
```
[PREPROCESSING] Input: JPEG, 2.4MB, 2048×2048
[PREPROCESSING] Applying CLAHE (grid: 8×8, clip: 2.0)
[PREPROCESSING] Creating tiles: 3 tiles (20% overlap)
[PREPROCESSING] Encoding to base64: 856KB
[PREPROCESSING] Output: 3 tiles ready for analysis
```

### **3-Pass Analysis**
```
[ANALYSIS] Pass 1/3: Sending to Claude API
[ANALYSIS] Pass 1/3: Response received (1,250 tokens)
[ANALYSIS] Pass 1/3: Asymmetry score: 3/5, confidence: 0.78
[ANALYSIS] Pass 1/3: ✓ Completed

[ANALYSIS] Pass 2/3: Sending to Claude API (secondary prompt)
[ANALYSIS] Pass 2/3: Response received (1,180 tokens)
[ANALYSIS] Pass 2/3: Asymmetry score: 3/5, confidence: 0.82
[ANALYSIS] Pass 2/3: ✓ Completed

[ANALYSIS] Pass 3/3: Sending to Claude API (tertiary prompt)
[ANALYSIS] Pass 3/3: Response received (1,220 tokens)
[ANALYSIS] Pass 3/3: Asymmetry score: 3/5, confidence: 0.80
[ANALYSIS] Pass 3/3: ✓ Completed

[ANALYSIS] Aggregating 3 passes:
├─ Asymmetry: avg=3.0, confidence=0.80
├─ Border: avg=4.0, confidence=0.83
├─ Color: avg=3.5, confidence=0.79
├─ Diameter: avg=2.5, confidence=0.81
├─ Evolution: avg=2.0, confidence=0.77
└─ Overall risk: HIGH (0.80 average)
```

### **Calibration**
```
[CALIBRATION] Raw confidence: 0.80
[CALIBRATION] Passes completed: 3
[CALIBRATION] Applying Platt scaling:
├─ Formula: 1 / (1 + exp(-(A*x + B)))
├─ A (slope): 1.08
├─ B (intercept): -0.04
├─ Calibrated score: 0.79
[CALIBRATION] Uncertainty margin: ±0.07 (3 passes)
[CALIBRATION] Confidence range: 0.65 - 0.93
[CALIBRATION] Borderline bonus: Not applied (outside 40%-65% zone)
```

### **Report Generation**
```
[REPORT] Building findings narratives
├─ Asymmetry: "Well-defined lesion"
├─ Border: "Irregular margins"
├─ Color: "Mixed brown and red"
├─ Diameter: "8-10mm"
└─ Evolution: "Stable"

[REPORT] Differential diagnoses:
├─ 1. Melanoma (0.45)
├─ 2. Dysplastic Nevus (0.35)
└─ 3. Basal Cell Carcinoma (0.15)

[REPORT] Generating recommendations:
├─ Urgency: SOON
├─ Action: "Dermatology referral within 2 weeks"
└─ Reasoning: "Moderate risk requires specialist evaluation"

[REPORT] ✓ Report complete
```

---

## Heatmap Regions Output

After calibration, check the heatmap regions:

```javascript
// In browser console, paste:
console.log('Heatmap regions:', window.__pipelineResult?.heatmapRegions);
```

Expected output:

```javascript
[
  {
    id: "region_0",
    cx: 512,              // Center X coordinate
    cy: 384,              // Center Y coordinate
    rx: 80,               // Radius X (semi-major)
    ry: 60,               // Radius Y (semi-minor)
    alpha: 0.7,           // Opacity (0-1)
    color: "#E24B4A",     // Red (high risk >75%)
    conf: 0.87,           // Confidence (calibrated)
    label: "High-risk area - Melanoma",
    // For hover tooltip
    criterion: "Asymmetry",
    finding: "Asymmetrical pigmentation detected"
  },
  {
    id: "region_1",
    cx: 480,
    cy: 420,
    rx: 50,
    ry: 40,
    alpha: 0.5,
    color: "#EF9F27",     // Amber (moderate 40-75%)
    conf: 0.62,
    label: "Moderate concern - Border irregularity",
    criterion: "Border",
    finding: "Irregular borders on right edge"
  },
  {
    id: "region_2",
    cx: 560,
    cy: 350,
    rx: 30,
    ry: 25,
    alpha: 0.3,
    color: "#5DCAA5",     // Green (low risk <40%)
    conf: 0.25,
    label: "Low risk",
    criterion: "Color",
    finding: "Uniform color in this region"
  }
]
```

---

## Common Issues & Solutions

### **Issue 1: Long Analysis Time (>15s)**

```
Likely cause: Slow Claude API response
Solution:
1. Check internet connection
2. Try a smaller image
3. Monitor Claude API status: status.anthropic.com
4. Check API rate limits in console.anthropic.com
```

Debug info to collect:
```javascript
// In console:
console.table({
  'Pass 1 time': window.__pass1_duration_ms,
  'Pass 2 time': window.__pass2_duration_ms,
  'Pass 3 time': window.__pass3_duration_ms,
  'Total API time': window.__total_api_time_ms,
  'Image size': window.__image_size_bytes
});
```

### **Issue 2: Poor Quality Score**

```
Example: Quality score: 3/10 ❌
Likely cause: Blurry image
Solution:
1. Use a clearer photo
2. Try with medical scan (X-ray, dermoscope)
3. Reduce motion blur if taking photo

Check Laplacian variance:
console.log('Laplacian variance:', window.__laplacian_variance);
// Should be > 50 for good quality
```

### **Issue 3: Inconsistent Results Across Passes**

```
Example:
Pass 1: 0.78 confidence
Pass 2: 0.45 confidence  ← Big difference!
Pass 3: 0.82 confidence

Likely cause: Model seeing different aspects
Solution:
1. This is normal - 3 passes help reduce bias
2. Final calibrated score (0.68) is more reliable
3. Check uncertainty range for true confidence
```

Investigate:
```javascript
console.log('Pass results:', {
  pass1: window.__pass1_result,
  pass2: window.__pass2_result,
  pass3: window.__pass3_result,
  aggregated: window.__aggregated_result,
  calibrated: window.__calibrated_result
});
```

### **Issue 4: Heatmap Not Rendering**

```
Symptoms: Canvas shows but no blobs appear
Solution:

1. Check canvas element:
   const canvas = document.querySelector('canvas');
   console.log('Canvas:', canvas?.width, canvas?.height);
   // Should be > 0

2. Check regions data:
   console.log('Regions:', window.__heatmap_regions);
   // Should have > 0 items with cx, cy, rx, ry

3. Check canvas context:
   const ctx = canvas.getContext('2d');
   console.log('Context:', ctx?.canvas?.width);
   // Should not be null
```

### **Issue 5: ClaudeAPI Key Invalid**

```
Error: "401 Unauthorized"
Solution:
1. Check key format: sk-ant-... (37+ characters)
2. Verify key in console.anthropic.com/account/keys
3. Check .env file (REACT_APP_CLAUDE_API_KEY=...)
4. Restart dev server after updating .env
5. Clear browser cache (Ctrl+Shift+Delete)
```

Verify key is loaded:
```javascript
// In browser console:
console.log('API Key exists:', !!window.__CLAUDE_API_KEY);
console.log('API Key length:', window.__CLAUDE_API_KEY?.length);
```

---

## Performance Profiling

### **Monitor API Calls**

```javascript
// In Network tab (F12 → Network):
// Filter by "anthropic" to see Claude API calls

// Should see:
POST https://api.anthropic.com/v1/messages (3x for 3 passes)
200 OK - ~2-3 seconds each

// Check request body:
{
  "model": "claude-3-5-sonnet-20241022",
  "max_tokens": 1024,
  "system": "You are a dermatology AI...",
  "messages": [{"role": "user", "content": "data:image/jpeg;base64,..."}]
}

// Check response:
{
  "id": "msg_...",
  "content": [{"type": "text", "text": "{\"abcde\": {...}}"}],
  "usage": {"input_tokens": 850, "output_tokens": 234}
}
```

### **Monitor Canvas Rendering**

```javascript
// Add performance marker:
performance.mark('heatmap-render-start');
renderer.render();
performance.mark('heatmap-render-end');

performance.measure('heatmap-render', 'heatmap-render-start', 'heatmap-render-end');
console.log('Render time:', performance.getEntriesByName('heatmap-render')[0].duration);
// Should be < 500ms
```

### **Monitor Memory Usage**

```javascript
// In Chrome DevTools → Memory tab:
1. Take heap snapshot before analysis
2. Run analysis
3. Take heap snapshot after
4. Compare snapshots

Expected: <50MB increase
Warning: >200MB increase = memory leak
```

---

## Debugging with Network Errors

### **Scenario: Network Timeout**

```javascript
// Error appears after 30+ seconds
Solution:

// Check which stage timed out:
console.log({
  quality_gate_time: window.__quality_gate_ms,
  preprocessing_time: window.__preprocessing_ms,
  pass1_time: window.__pass1_ms,
  pass2_time: window.__pass2_ms,
  pass3_time: window.__pass3_ms
});

// If pass times show >10s, network is slow
// Try:
// - Reduce image size
// - Use different network
// - Retry after few seconds
```

### **Scenario: Retry Logic**

The pipeline includes automatic retries for Claude API:

```javascript
// Current retry config (in accuracyLayer.js):
MAX_RETRIES = 3
RETRY_DELAY = 1000  // 1 second between retries
TIMEOUT = 30000     // 30 second overall timeout

// Monitor retries:
console.log('Retry attempt 1 of 3...');  // Appears if API fails
```

---

## Export Results for Analysis

After analysis completes:

### **Export as JSON**
```javascript
// Copy full result:
copy(window.__pipelineResult);

// Paste into file for analysis:
// result.json
```

### **Export Heatmap as Image**
```javascript
// In MediSenseHeatmapUI, click "Export PNG"
// Downloads: medisense-heatmap-[timestamp].png
```

### **Export Report as PDF**
```javascript
// Right-click report section → Print
// Save as PDF
```

---

## Production Monitoring

Deploy with these recommendations:

1. **API Key Security**
   - Store in backend environment variables
   - Never commit to git
   - Use GitHub Secrets for CI/CD

2. **Error Tracking**
   - Integrate Sentry (sentry.io)
   - Monitor failed analyses
   - Track performance metrics

3. **Logging**
   ```javascript
   // Use structured logging:
   {
     timestamp: "2024-01-15T10:30:00Z",
     pipeline_duration_ms: 11200,
     stages: {
       quality_gate: 1500,
       preprocessing: 800,
       analysis: 8000,
       calibration: 100,
       reporting: 800
     },
     result: {
       confidence: 0.79,
       urgency: "soon"
     },
     errors: []
   }
   ```

4. **Cost Tracking**
   - Monitor Claude API usage
   - Set spending limits in console.anthropic.com
   - Average: ~1,500 tokens per analysis

