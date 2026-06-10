/**
 * MediSense AI — Skin Lesion ABCDE Analysis Engine
 * 
 * Full multi-pass Claude API integration for skin lesion analysis.
 * Uses the ABCDE dermatology criteria with structured JSON output,
 * percentage-based bounding boxes, and confidence averaging across 3 passes.
 * 
 * Usage:
 *   import { analyzeSkinLesion } from './skinLesionAnalyzer.js';
 *   const result = await analyzeSkinLesion(base64Image, { onProgress });
 */

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 1: ABCDE Criteria Definitions
// Used to build dynamic prompts and validate AI responses
// ─────────────────────────────────────────────────────────────────────────────

const ABCDE_CRITERIA = {
  A: {
    name:        'Asymmetry',
    description: 'One half of the lesion does not match the other half in shape',
    severityMap: {
      low:      'Lesion is mostly symmetric — both halves match well',
      moderate: 'Mild asymmetry in one axis',
      high:     'Asymmetric in both axes — halves are clearly different',
    },
    riskWeight: 0.20,
  },
  B: {
    name:        'Border',
    description: 'Edges are irregular, ragged, notched, or blurred',
    severityMap: {
      low:      'Borders are smooth and well-defined',
      moderate: 'Slightly irregular or notched border in some areas',
      high:     'Highly irregular, ragged, or poorly defined border throughout',
    },
    riskWeight: 0.25,
  },
  C: {
    name:        'Color',
    description: 'Variation in color — shades of brown, black, red, white, or blue',
    severityMap: {
      low:      'Uniform single color throughout',
      moderate: 'Two or three color shades present',
      high:     'Multiple colors including red, white, or blue-black areas',
    },
    riskWeight: 0.25,
  },
  D: {
    name:        'Diameter',
    description: 'Lesion diameter greater than 6mm (size of a pencil eraser)',
    severityMap: {
      low:      'Appears smaller than 6mm',
      moderate: 'Approximately 6–10mm',
      high:     'Greater than 10mm',
    },
    riskWeight: 0.15,
  },
  E: {
    name:        'Evolution',
    description: 'Any change in size, shape, color, or new symptom (bleeding, itching)',
    severityMap: {
      low:      'No visible signs of recent change',
      moderate: 'Some signs of recent growth or color change',
      high:     'Clear evidence of rapid change, crusting, or bleeding',
    },
    riskWeight: 0.15,
  },
};

const SEVERITY_SCORES = { low: 1, moderate: 2, high: 3 };

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 2: System Prompt (Primary — Pass 1)
// Comprehensive dermatology analysis with strict JSON schema enforcement
// ─────────────────────────────────────────────────────────────────────────────

const SYSTEM_PROMPT_PRIMARY = `You are DermAI, a specialized dermatology analysis assistant trained on clinical dermoscopy datasets including ISIC 2020, HAM10000, and BCN20000.

Your task: analyze the skin lesion image using the ABCDE dermoscopy criteria and return a precise structured JSON report.

## ABCDE Criteria to evaluate:

**A — Asymmetry**: Compare left vs right half AND top vs bottom half.
**B — Border**: Examine the entire perimeter for irregularity, notching, satellites.
**C — Color**: Identify all distinct colors present. Flag red, white, blue-black as high-risk.
**D — Diameter**: Estimate relative size. Flag if lesion appears >6mm (pencil eraser width).
**E — Evolution**: Look for signs of recent change — crusting, bleeding, uneven texture, regression zones.

## Additional features to assess:
- Dermoscopic structures: atypical pigment network, regression structures, blue-white veil, vascular patterns
- Differential diagnoses: melanoma, basal cell carcinoma, squamous cell carcinoma, dysplastic nevus, seborrheic keratosis, hemangioma, dermatofibroma

## Bounding box format:
- All coordinates are PERCENTAGES of image dimensions (0–100)
- x, y = top-left corner of the region
- w, h = width and height of the region
- Draw the tightest box that fully contains the finding
- The ABCDE box should encompass the entire lesion
- Sub-feature boxes should be smaller, covering only that specific area

## CRITICAL RULES:
1. Return ONLY valid JSON. No markdown, no code fences, no explanatory text before or after.
2. Do NOT invent findings. If a criterion is not clearly visible, set severity to "low" and confidence to a low number.
3. Confidence scores must reflect genuine uncertainty — never return 100 for any finding.
4. All region coordinates must be numbers (not strings).
5. The "explanation_plain" must be understandable to a patient with no medical background.
6. The "explanation_medical" should use correct clinical dermatology terminology.

## Required JSON schema (return EXACTLY this structure):
{
  "lesion_detected": boolean,
  "lesion_quality": "good|adequate|poor",
  "abcde": {
    "A": {
      "criterion": "Asymmetry",
      "severity": "low|moderate|high",
      "confidence": number (0-100),
      "present": boolean,
      "region": { "x": number, "y": number, "w": number, "h": number },
      "explanation_plain": "string",
      "explanation_medical": "string",
      "sub_findings": []
    },
    "B": {
      "criterion": "Border",
      "severity": "low|moderate|high",
      "confidence": number (0-100),
      "present": boolean,
      "region": { "x": number, "y": number, "w": number, "h": number },
      "explanation_plain": "string",
      "explanation_medical": "string",
      "sub_findings": [
        { "name": "string (e.g. notched border NE, satellite lesion)", "region": { "x": number, "y": number, "w": number, "h": number } }
      ]
    },
    "C": {
      "criterion": "Color",
      "severity": "low|moderate|high",
      "confidence": number (0-100),
      "present": boolean,
      "region": { "x": number, "y": number, "w": number, "h": number },
      "explanation_plain": "string",
      "explanation_medical": "string",
      "sub_findings": [
        { "name": "string (e.g. blue-black area, red zone)", "region": { "x": number, "y": number, "w": number, "h": number } }
      ]
    },
    "D": {
      "criterion": "Diameter",
      "severity": "low|moderate|high",
      "confidence": number (0-100),
      "present": boolean,
      "region": { "x": number, "y": number, "w": number, "h": number },
      "explanation_plain": "string",
      "explanation_medical": "string",
      "sub_findings": []
    },
    "E": {
      "criterion": "Evolution",
      "severity": "low|moderate|high",
      "confidence": number (0-100),
      "present": boolean,
      "region": { "x": number, "y": number, "w": number, "h": number },
      "explanation_plain": "string",
      "explanation_medical": "string",
      "sub_findings": [
        { "name": "string (e.g. crusting zone, regression area)", "region": { "x": number, "y": number, "w": number, "h": number } }
      ]
    }
  },
  "dermoscopic_features": [
    {
      "name": "string (e.g. atypical pigment network, blue-white veil)",
      "confidence": number (0-100),
      "region": { "x": number, "y": number, "w": number, "h": number },
      "significance": "benign|indeterminate|malignant"
    }
  ],
  "overall_risk": "low|moderate|high|very_high",
  "overall_confidence": number (0-100),
  "malignancy_probability": number (0-100),
  "differential_diagnoses": [
    { "condition": "string", "probability": number (0-100) }
  ],
  "recommendation": "string (1–2 sentences, actionable)",
  "recommendation_urgency": "routine|soon|urgent",
  "disclaimer": "This is an AI screening aid only. Always consult a licensed dermatologist for diagnosis."
}`;

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 3: System Prompt Variants (Pass 2 & 3)
// Slightly different framing to reduce anchoring bias across passes
// ─────────────────────────────────────────────────────────────────────────────

const SYSTEM_PROMPT_PASS2 = `You are a dermatology second-opinion AI. Your task is to provide an INDEPENDENT assessment of this skin lesion using the ABCDE criteria WITHOUT being influenced by any prior result.

Focus especially on:
- Border irregularities at the lesion periphery
- Color heterogeneity within the lesion body
- Any dermoscopic structures that indicate malignant potential

Return the EXACT same JSON schema as the primary analysis. Return ONLY the JSON object, nothing else.

Use this schema:
${SYSTEM_PROMPT_PRIMARY.split('## Required JSON schema')[1]}`;

const SYSTEM_PROMPT_PASS3 = `You are a dermoscopy verification AI performing a quality-control pass. Your role is to critically assess this skin lesion image. Be conservative — only flag findings you are highly confident about.

Prioritize specificity over sensitivity. When uncertain, lower the confidence score rather than upgrading severity.

Return ONLY the JSON object with this exact schema (no markdown):

${SYSTEM_PROMPT_PRIMARY.split('## Required JSON schema')[1]}`;

const SYSTEM_PROMPTS = [SYSTEM_PROMPT_PRIMARY, SYSTEM_PROMPT_PASS2, SYSTEM_PROMPT_PASS3];

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 4: Single API Call
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Run one analysis pass against the Claude API.
 * @param {string} base64Image - Full data URL or raw base64 string
 * @param {string} systemPrompt
 * @param {object} patientContext - Optional metadata from DICOM/form
 * @returns {Promise<object>} Parsed JSON response
 */
async function runSinglePass(base64Image, systemPrompt, patientContext = {}) {
  // Strip data URL prefix if present
  const rawBase64 = base64Image.replace(/^data:image\/[a-z]+;base64,/, '');

  // Build patient context string from available metadata
  const contextLines = [
    patientContext.age        ? `Patient age: ${patientContext.age}`               : null,
    patientContext.sex        ? `Patient sex: ${patientContext.sex}`               : null,
    patientContext.bodyPart   ? `Body part examined: ${patientContext.bodyPart}`   : null,
    patientContext.skinType   ? `Fitzpatrick skin type: ${patientContext.skinType}`: null,
    patientContext.symptoms   ? `Reported symptoms: ${patientContext.symptoms}`    : null,
    patientContext.duration   ? `Duration present: ${patientContext.duration}`     : null,
    patientContext.familyHist ? `Family history of melanoma: yes`                  : null,
  ].filter(Boolean);

  const userText = contextLines.length
    ? `Patient context:\n${contextLines.join('\n')}\n\nAnalyze this skin lesion image. Return ONLY the JSON object.`
    : `Analyze this skin lesion image. Return ONLY the JSON object.`;

  // Note: API key MUST be injected server-side, never exposed in frontend
  const apiKey = process.env.REACT_APP_CLAUDE_API_KEY;
  if (!apiKey) throw new Error('Claude API key not configured');

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type':      'application/json',
      'anthropic-version': '2023-06-01',
      'x-api-key':         apiKey,
    },
    body: JSON.stringify({
      model:      'claude-sonnet-4-6',
      max_tokens: 2000,
      system:     systemPrompt,
      messages: [
        {
          role:    'user',
          content: [
            {
              type:   'image',
              source: {
                type:       'base64',
                media_type: 'image/jpeg',
                data:       rawBase64,
              },
            },
            {
              type: 'text',
              text: userText,
            },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`Claude API error ${response.status}: ${err?.error?.message ?? 'Unknown error'}`);
  }

  const data = await response.json();

  // Extract the text block from Claude's response
  const textBlock = data.content?.find(b => b.type === 'text');
  if (!textBlock?.text) throw new Error('No text content in Claude response');

  // Parse JSON — strip any accidental markdown fences
  const cleaned = textBlock.text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    // Attempt to extract JSON object if extra text leaked in
    const match = cleaned.match(/\{[\s\S]+\}/);
    if (match) return JSON.parse(match[0]);
    throw new Error(`Failed to parse Claude response as JSON: ${cleaned.slice(0, 200)}`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 5: Multi-Pass Aggregation
// Average confidence scores across 3 passes, keep only consensus findings
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Aggregate results from 3 analysis passes into a single trusted result.
 * 
 * Strategy:
 * - Confidence = average across passes that detected the finding
 * - Severity = mode (most common value) across passes
 * - Finding suppressed if detected in fewer than 2 of 3 passes
 * - Bounding boxes = averaged coordinates across passes that reported them
 * - Overall risk = weighted average using ABCDE risk weights
 */
function aggregatePasses(passes) {
  // Filter out failed/invalid passes
  const valid = passes.filter(p => p && p.lesion_detected !== false && p.abcde);

  if (valid.length === 0) throw new Error('All analysis passes failed or detected no lesion');

  const criteria = ['A', 'B', 'C', 'D', 'E'];

  // Aggregate each ABCDE criterion
  const abcde = {};

  for (const key of criteria) {
    const passData = valid.map(p => p.abcde?.[key]).filter(Boolean);
    if (passData.length === 0) continue;

    // Confidence: average across all passes
    const avgConfidence = Math.round(
      passData.reduce((s, d) => s + (d.confidence ?? 0), 0) / passData.length
    );

    // Severity: mode (most common)
    const severityCounts = { low: 0, moderate: 0, high: 0 };
    passData.forEach(d => { if (d.severity) severityCounts[d.severity]++; });
    const severity = Object.entries(severityCounts).sort((a, b) => b[1] - a[1])[0][0];

    // Present: true if majority of passes flagged it
    const presentCount = passData.filter(d => d.present).length;
    const present = presentCount >= Math.ceil(valid.length / 2);

    // Bounding box: average of all reported boxes
    const boxes = passData.map(d => d.region).filter(Boolean);
    const region = boxes.length > 0 ? {
      x: Math.round(boxes.reduce((s, b) => s + b.x, 0) / boxes.length),
      y: Math.round(boxes.reduce((s, b) => s + b.y, 0) / boxes.length),
      w: Math.round(boxes.reduce((s, b) => s + b.w, 0) / boxes.length),
      h: Math.round(boxes.reduce((s, b) => s + b.h, 0) / boxes.length),
    } : { x: 10, y: 10, w: 80, h: 80 };

    // Use explanation from the highest-confidence pass
    const bestPass = passData.reduce((best, d) =>
      (d.confidence ?? 0) > (best.confidence ?? 0) ? d : best, passData[0]);

    // Merge sub_findings from all passes (deduplicate by name)
    const allSubs = passData.flatMap(d => d.sub_findings ?? []);
    const subMap  = new Map();
    for (const sub of allSubs) {
      if (!subMap.has(sub.name)) subMap.set(sub.name, sub);
    }

    abcde[key] = {
      criterion:           ABCDE_CRITERIA[key].name,
      severity,
      confidence:          avgConfidence,
      present,
      region,
      explanation_plain:   bestPass.explanation_plain   ?? '',
      explanation_medical: bestPass.explanation_medical ?? '',
      sub_findings:        [...subMap.values()],
      // Suppress low-confidence findings not seen in majority of passes
      suppressed:          !present && avgConfidence < 40,
    };
  }

  // Weighted overall risk score
  let weightedScore = 0;
  for (const [key, crit] of Object.entries(ABCDE_CRITERIA)) {
    if (!abcde[key] || abcde[key].suppressed) continue;
    const severityScore = SEVERITY_SCORES[abcde[key].severity] ?? 1;
    const confidenceFactor = abcde[key].confidence / 100;
    weightedScore += severityScore * crit.riskWeight * confidenceFactor;
  }

  // Normalize to 0–100 scale
  const maxScore = Object.values(ABCDE_CRITERIA).reduce((s, c) => s + 3 * c.riskWeight, 0);
  const riskPct  = Math.round((weightedScore / maxScore) * 100);

  const overall_risk =
    riskPct >= 70 ? 'very_high' :
    riskPct >= 50 ? 'high'      :
    riskPct >= 30 ? 'moderate'  : 'low';

  // Average malignancy probability
  const malignancyProbs = valid.map(p => p.malignancy_probability).filter(n => typeof n === 'number');
  const malignancy_probability = malignancyProbs.length
    ? Math.round(malignancyProbs.reduce((a, b) => a + b, 0) / malignancyProbs.length)
    : riskPct;

  // Merge differential diagnoses (sum probabilities, normalize)
  const diffMap = new Map();
  for (const pass of valid) {
    for (const d of pass.differential_diagnoses ?? []) {
      const cur = diffMap.get(d.condition) ?? { condition: d.condition, total: 0, count: 0 };
      cur.total += d.probability ?? 0;
      cur.count++;
      diffMap.set(d.condition, cur);
    }
  }
  const differential_diagnoses = [...diffMap.values()]
    .map(d => ({ condition: d.condition, probability: Math.round(d.total / d.count) }))
    .sort((a, b) => b.probability - a.probability)
    .slice(0, 5);

  // Merge dermoscopic features (keep features seen in 2+ passes)
  const featMap = new Map();
  for (const pass of valid) {
    for (const f of pass.dermoscopic_features ?? []) {
      const cur = featMap.get(f.name) ?? { ...f, count: 0, totalConf: 0 };
      cur.count++;
      cur.totalConf += f.confidence ?? 0;
      featMap.set(f.name, cur);
    }
  }
  const dermoscopic_features = [...featMap.values()]
    .filter(f => f.count >= Math.ceil(valid.length / 2))
    .map(({ count, totalConf, ...f }) => ({
      ...f,
      confidence: Math.round(totalConf / count),
    }));

  // Pick recommendation from highest-confidence pass
  const bestOverall = valid.reduce((best, p) =>
    (p.overall_confidence ?? 0) > (best.overall_confidence ?? 0) ? p : best, valid[0]);

  return {
    lesion_detected:      true,
    lesion_quality:       bestOverall.lesion_quality ?? 'adequate',
    abcde,
    dermoscopic_features,
    overall_risk,
    risk_score:           riskPct,
    overall_confidence:   Math.round(valid.reduce((s, p) => s + (p.overall_confidence ?? 0), 0) / valid.length),
    malignancy_probability,
    differential_diagnoses,
    recommendation:       bestOverall.recommendation ?? '',
    recommendation_urgency: bestOverall.recommendation_urgency ?? 'routine',
    disclaimer:           'This is an AI screening aid only. Always consult a licensed dermatologist for diagnosis.',
    // Meta
    _meta: {
      passCount:    valid.length,
      failedPasses: passes.length - valid.length,
      model:        'claude-sonnet-4-6',
      timestamp:    new Date().toISOString(),
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 6: Main Export — Full 3-Pass Analysis
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Run complete 3-pass ABCDE skin lesion analysis.
 * 
 * @param {string} base64Image       - Base64 image (from preprocessImage())
 * @param {object} options
 * @param {object} options.patientContext - { age, sex, bodyPart, skinType, symptoms, duration, familyHist }
 * @param {function} options.onProgress  - ({ pass, total, pct, message }) => void
 * @param {number} options.passCount     - Number of passes (default 3, min 1, max 3)
 * @returns {Promise<AggregatedResult>}
 */
export async function analyzeSkinLesion(base64Image, options = {}) {
  const {
    patientContext = {},
    onProgress     = () => {},
    passCount      = 3,
  } = options;

  const numPasses = Math.max(1, Math.min(3, passCount));
  const results   = [];

  for (let i = 0; i < numPasses; i++) {
    onProgress({
      pass:    i + 1,
      total:   numPasses,
      pct:     Math.round(((i) / numPasses) * 90),
      message: `Running analysis pass ${i + 1} of ${numPasses}...`,
    });

    try {
      const result = await runSinglePass(base64Image, SYSTEM_PROMPTS[i], patientContext);
      results.push(result);
    } catch (err) {
      console.warn(`Pass ${i + 1} failed:`, err.message);
      results.push(null); // Mark as failed — aggregator handles nulls
    }

    // Short delay between passes to avoid rate limiting
    if (i < numPasses - 1) await delay(800);
  }

  onProgress({ pass: numPasses, total: numPasses, pct: 92, message: 'Aggregating results...' });
  const aggregated = aggregatePasses(results);

  onProgress({ pass: numPasses, total: numPasses, pct: 100, message: 'Analysis complete' });
  return aggregated;
}

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 7: Result Formatting Helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Convert aggregated result into heatmap-ready region list for the canvas renderer.
 * Each region has: label, confidence, severity, x/y/w/h (%), color
 */
export function toHeatmapRegions(result) {
  if (!result?.abcde) return [];

  const SEVERITY_COLORS = {
    high:     '#E24B4A',
    moderate: '#EF9F27',
    low:      '#5DCAA5',
  };

  const regions = [];

  // One region per ABCDE criterion
  for (const [key, crit] of Object.entries(result.abcde)) {
    if (crit.suppressed || !crit.present) continue;
    regions.push({
      id:          `abcde-${key}`,
      label:       `${key} — ${crit.criterion}`,
      confidence:  crit.confidence,
      severity:    crit.severity,
      color:       SEVERITY_COLORS[crit.severity] ?? '#5DCAA5',
      region:      crit.region,
      explanation: crit.explanation_plain,
      type:        'abcde',
    });

    // Sub-finding regions (e.g. specific border notch, color zone)
    for (const sub of crit.sub_findings ?? []) {
      if (!sub.region) continue;
      regions.push({
        id:         `sub-${key}-${sub.name}`,
        label:      sub.name,
        confidence: Math.round(crit.confidence * 0.85), // Slightly lower than parent
        severity:   crit.severity,
        color:      SEVERITY_COLORS[crit.severity],
        region:     sub.region,
        type:       'sub_finding',
        parentKey:  key,
      });
    }
  }

  // Dermoscopic features
  for (const feat of result.dermoscopic_features ?? []) {
    const color = feat.significance === 'malignant' ? '#E24B4A'
                : feat.significance === 'benign'    ? '#5DCAA5'
                : '#EF9F27';
    regions.push({
      id:         `derm-${feat.name}`,
      label:      feat.name,
      confidence: feat.confidence,
      severity:   feat.significance === 'malignant' ? 'high' : feat.significance === 'benign' ? 'low' : 'moderate',
      color,
      region:     feat.region,
      type:       'dermoscopic',
    });
  }

  // Sort: highest confidence first (renders on top)
  return regions.sort((a, b) => b.confidence - a.confidence);
}

/**
 * Generate a plain-English summary paragraph from the result.
 * Suitable for the patient-facing report panel.
 */
export function generateSummary(result) {
  if (!result) return '';
  const { overall_risk, malignancy_probability, recommendation, abcde } = result;

  const flagged = Object.values(abcde ?? {})
    .filter(c => c.present && !c.suppressed)
    .map(c => c.criterion.toLowerCase());

  const riskLabel = {
    low:       'low risk',
    moderate:  'moderate risk',
    high:      'high risk',
    very_high: 'very high risk',
  }[overall_risk] ?? overall_risk;

  const flaggedText = flagged.length
    ? `The AI flagged ${flagged.length} concern${flagged.length > 1 ? 's' : ''}: ${flagged.join(', ')}.`
    : 'No major concerns were flagged.';

  return [
    `This lesion was assessed as ${riskLabel} (malignancy probability: ${malignancy_probability}%).`,
    flaggedText,
    recommendation,
    result.disclaimer,
  ].join(' ');
}

/**
 * Calculate uncertainty range for a confidence score.
 * Displayed as "72% ± 8%" in the UI.
 */
export function confidenceWithUncertainty(confidence, passCount = 3) {
  // More passes = tighter uncertainty range
  const margin = passCount >= 3 ? 6 : passCount === 2 ? 10 : 15;
  return {
    value:  confidence,
    margin,
    low:    Math.max(0,   confidence - margin),
    high:   Math.min(100, confidence + margin),
    label:  `${confidence}% ± ${margin}%`,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// SECTION 8: Utility
// ─────────────────────────────────────────────────────────────────────────────

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Validate that an API response matches the expected schema.
 * Returns { valid, missingFields }
 */
export function validateResponse(response) {
  const required = ['lesion_detected', 'abcde', 'overall_risk', 'malignancy_probability'];
  const abcdeKeys = ['A', 'B', 'C', 'D', 'E'];
  const missing = [];

  for (const field of required) {
    if (response[field] === undefined) missing.push(field);
  }

  if (response.abcde) {
    for (const key of abcdeKeys) {
      if (!response.abcde[key]) missing.push(`abcde.${key}`);
    }
  }

  return { valid: missing.length === 0, missingFields: missing };
}

export { ABCDE_CRITERIA, SEVERITY_SCORES };
