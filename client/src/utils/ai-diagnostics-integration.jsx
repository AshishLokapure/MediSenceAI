/**
 * AI Diagnostics Integration - Complete Pipeline Example
 * 
 * This file demonstrates how to wire the 5-phase pipeline
 * into the existing AIDiagnostic.jsx component.
 * 
 * Key Integration Points:
 * 1. Import utility files
 * 2. Replace backend API call with runFullPipeline()
 * 3. Pass results to MediSenseHeatmapUI for canvas display
 * 4. Display report findings + differential diagnosis
 */

import React, { useState, useRef, useCallback } from 'react';
import { Loader2, AlertTriangle, Info } from 'lucide-react';

// ============================================================
// IMPORTS: All 5 utility files
// ============================================================
import { runFullPipeline } from '../utils/accuracyLayer';
import { analyzeSkinLesion } from '../utils/skinLesionAnalyzer';
import MediSenseHeatmapUI from '../components/MediSenseHeatmapUI';

// ============================================================
// INTEGRATED analyze() FUNCTION
// ============================================================
// Replace the existing analyze() function in AIDiagnostic.jsx with this:

export const createIntegratedAnalyze = (setters) => {
  const {
    setLoading,
    setResult,
    setGeneratingReport,
    setHeatmapRegions,
    setShowHeatmapModal,
    setProgress,
    setStatus,
    setUserContext
  } = setters;

  return async (file, scanType, userAge, userSex, bodyPart) => {
    if (!file) {
      console.warn('[ANALYZE] No file provided');
      return;
    }

    setLoading(true);
    setResult(null);
    setGeneratingReport(false);
    setProgress(0);

    try {
      // ========================================================
      // STEP 1: Convert file to base64
      // ========================================================
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      console.log('[ANALYZE] File converted to base64');

      // ========================================================
      // STEP 2: RUN COMPLETE PIPELINE (All 5 phases)
      // ========================================================
      const result = await runFullPipeline(
        base64,
        scanType,
        analyzeSkinLesion,
        {
          // Patient context for better reporting
          patientContext: {
            age: userAge || 'Unknown',
            sex: userSex || 'Unknown',
            bodyPart: bodyPart || 'Unknown'
          },

          // Report generation mode
          reportMode: 'both', // 'plain' | 'medical' | 'both'

          // Progress callback (update UI with stage info)
          onStageChange: ({ stage, message, percentage }) => {
            console.log(`[${stage.toUpperCase()}] ${message} (${percentage}%)`);
            setProgress(percentage);
            setStatus(message);
          }
        }
      );

      console.log('[ANALYZE] Pipeline completed', result);

      // ========================================================
      // STEP 3: Handle pipeline errors
      // ========================================================
      if (result.error) {
        console.error('[ANALYZE] Pipeline error:', result.error);
        setResult({
          error: true,
          message: result.error,
          details: result.details
        });
        setLoading(false);
        return;
      }

      // ========================================================
      // STEP 4: Transform calibrated results to frontend format
      // ========================================================
      const { report, calibrated, heatmapRegions } = result;

      // Store raw result for advanced features
      setUserContext({
        rawPipeline: result,
        calibrated
      });

      // Transform to frontend result format
      const frontendResult = {
        // Primary diagnosis
        disease: report.summary.primary_finding,
        diagnosis: report.summary.primary_finding,

        // Confidence (calibrated, 0-1 converted to 0-100)
        confidence: Math.round(calibrated.confidence * 100) / 100,
        confidencePercentage: Math.round(calibrated.confidence * 100),

        // Uncertainty range (e.g., "82% ± 7%")
        uncertaintyMargin: Math.round(calibrated.uncertainty_margin * 100),
        confidenceRange: {
          min: Math.max(0, calibrated.confidence - calibrated.uncertainty_margin),
          max: Math.min(1, calibrated.confidence + calibrated.uncertainty_margin)
        },

        // Clinical findings (array of strings)
        findings: report.findings.map(f => f.description),
        findingsDetailed: report.findings, // Full objects with scores

        // Differential diagnoses
        differentialDiagnosis: report.differential_diagnosis,

        // Recommendations
        recommendations: report.recommendation.map(r => r.action),
        recommendationsDetailed: report.recommendation, // Full objects with urgency

        // Urgency level
        urgency: calibrated.urgency, // 'urgent' | 'soon' | 'routine'
        severity: calibrated.urgency === 'urgent' ? 'critical'
          : calibrated.urgency === 'soon' ? 'moderate'
          : 'low',

        // Narratives (dual-mode)
        narrativePlain: report.plain_narrative,
        narrativeMedical: report.medical_narrative,

        // Quality gate results
        qualityGateScore: result.qualityGate?.score || 10,
        qualityGateIssues: result.qualityGate?.issues || [],

        // Full raw result for debugging
        rawResult: result
      };

      setResult(frontendResult);

      // ========================================================
      // STEP 5: Store heatmap regions for canvas display
      // ========================================================
      setHeatmapRegions(heatmapRegions);
      console.log('[ANALYZE] Heatmap regions ready:', heatmapRegions.length, 'regions');

    } catch (err) {
      console.error('[ANALYZE] Analysis failed with error:', err);
      setResult({
        error: true,
        message: `Analysis failed: ${err.message}`,
        stack: err.stack // For debugging
      });
    } finally {
      setLoading(false);
    }
  };
};

// ============================================================
// INTEGRATED RESULT DISPLAY COMPONENT
// ============================================================
/**
 * Use this to replace the results section in AIDiagnostic.jsx
 * Shows diagnosis, findings, heatmap button, and narratives
 */
export const IntegratedResultsDisplay = ({
  result,
  loading,
  heatmapRegions,
  base64,
  onViewHeatmap
}) => {
  const [narrativeMode, setNarrativeMode] = useState('plain');

  if (!result && !loading) {
    return (
      <div className="card h-full min-h-64 flex flex-col items-center justify-center text-center">
        <div className="text-slate-300 mb-4">📊</div>
        <h3 className="font-bold text-slate-800">No Analysis Yet</h3>
        <p className="text-slate-400 text-sm mt-2">
          Upload a medical image and click "Analyze" to run the AI pipeline
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="card h-full min-h-64 flex flex-col items-center justify-center gap-4">
        <div className="relative">
          <div className="w-16 h-16 rounded-full border-4 border-teal-100" />
          <div className="absolute inset-0 w-16 h-16 rounded-full border-4 border-teal-500 border-t-transparent animate-spin" />
        </div>
        <div className="text-center">
          <p className="font-bold text-slate-800">Running AI Analysis Pipeline...</p>
          <p className="text-slate-400 text-sm mt-1">Quality Gate → Preprocessing → 3-Pass Analysis → Calibration</p>
        </div>
      </div>
    );
  }

  if (result.error) {
    return (
      <div className="card border-rose-200 bg-rose-50 text-rose-700 space-y-3">
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">{result.message}</p>
            {result.details && <p className="text-xs mt-1">{result.details}</p>}
          </div>
        </div>
      </div>
    );
  }

  // ========================================================
  // SUCCESS: Display diagnosis + findings
  // ========================================================
  return (
    <div className="space-y-4 animate-slide-up">
      {/* --- Primary Diagnosis Card --- */}
      <div className="card card-accent-top">
        <div className="flex items-start justify-between mb-4">
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">
              Primary Diagnosis
            </p>
            <h2 className="text-2xl font-bold text-slate-900">{result.disease}</h2>
          </div>
          <div className={`text-center px-3 py-2 rounded-xl border font-bold
            ${result.severity === 'critical' ? 'bg-rose-100 text-rose-700 border-rose-200'
              : result.severity === 'moderate' ? 'bg-amber-100 text-amber-700 border-amber-200'
              : 'bg-green-100 text-green-700 border-green-200'}`}>
            <p className="text-sm">{result.urgency.toUpperCase()}</p>
          </div>
        </div>

        {/* Confidence with uncertainty margin */}
        <div className="space-y-2">
          <div className="flex justify-between items-baseline">
            <span className="text-sm font-semibold text-slate-600">Calibrated Confidence</span>
            <span className="text-xl font-bold text-teal-700">
              {result.confidencePercentage}% ± {result.uncertaintyMargin}%
            </span>
          </div>
          <div className="w-full bg-slate-200 rounded-full h-3 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-teal-400 to-teal-600 rounded-full"
              style={{ width: `${result.confidencePercentage}%` }}
            />
          </div>
          <p className="text-xs text-slate-500">
            Range: {(result.confidenceRange.min * 100).toFixed(0)}% – {(result.confidenceRange.max * 100).toFixed(0)}%
          </p>
        </div>
      </div>

      {/* --- Clinical Findings Card --- */}
      <div className="card">
        <h3 className="font-bold text-slate-800 mb-3 flex items-center gap-2">
          <span className="w-1 h-4 bg-teal-500 rounded-full inline-block" />
          Clinical Findings (ABCDE Criteria)
        </h3>
        <div className="space-y-2">
          {result.findingsDetailed.map((finding, idx) => (
            <div key={idx} className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="flex justify-between items-start mb-1">
                <span className="font-semibold text-sm text-slate-800">{finding.criterion}</span>
                <span className="text-xs font-bold text-teal-600 bg-teal-50 px-2 py-1 rounded">
                  {(finding.score * 100).toFixed(0)}%
                </span>
              </div>
              <p className="text-sm text-slate-600">{finding.description}</p>
            </div>
          ))}
        </div>
      </div>

      {/* --- Differential Diagnosis Card --- */}
      <div className="card">
        <h3 className="font-bold text-slate-800 mb-3 flex items-center gap-2">
          <span className="w-1 h-4 bg-amber-500 rounded-full inline-block" />
          Differential Diagnosis
        </h3>
        <div className="space-y-2">
          {result.differentialDiagnosis?.slice(0, 5).map((diag, idx) => (
            <div key={idx} className="flex justify-between items-center p-2 bg-slate-50 rounded-lg">
              <span className="text-sm font-medium text-slate-700">
                {idx + 1}. {diag.condition}
              </span>
              <span className="text-xs font-bold text-amber-600 bg-amber-50 px-2 py-1 rounded">
                {(diag.probability * 100).toFixed(1)}%
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* --- Dual-Mode Narrative Card --- */}
      <div className="card">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-slate-800">Clinical Summary</h3>
          <div className="flex gap-2 bg-slate-100 p-1.5 rounded-lg">
            <button
              onClick={() => setNarrativeMode('plain')}
              className={`px-3 py-1 text-xs font-semibold rounded transition-all
                ${narrativeMode === 'plain'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500'}`}
            >
              Patient View
            </button>
            <button
              onClick={() => setNarrativeMode('medical')}
              className={`px-3 py-1 text-xs font-semibold rounded transition-all
                ${narrativeMode === 'medical'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500'}`}
            >
              Medical View
            </button>
          </div>
        </div>

        <div className="prose prose-sm max-w-none">
          <p className="text-sm text-slate-700 leading-relaxed">
            {narrativeMode === 'plain'
              ? result.narrativePlain
              : result.narrativeMedical}
          </p>
        </div>
      </div>

      {/* --- Heatmap Visualization Button --- */}
      {heatmapRegions && heatmapRegions.length > 0 && base64 && (
        <button
          onClick={onViewHeatmap}
          className="w-full py-3 bg-gradient-to-r from-teal-500 to-teal-600 text-white font-bold rounded-xl flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
        >
          🔍 View Interactive Heatmap Visualization
        </button>
      )}

      {/* --- Recommendations Card --- */}
      <div className="card">
        <h3 className="font-bold text-slate-800 mb-3 flex items-center gap-2">
          <span className="w-1 h-4 bg-blue-500 rounded-full inline-block" />
          Recommended Actions
        </h3>
        <div className="space-y-2">
          {result.recommendationsDetailed?.map((rec, idx) => (
            <div
              key={idx}
              className={`p-3 rounded-lg border
                ${rec.urgency === 'urgent' ? 'bg-rose-50 border-rose-200'
                  : rec.urgency === 'soon' ? 'bg-amber-50 border-amber-200'
                  : 'bg-green-50 border-green-200'}`}
            >
              <div className="flex items-start gap-2">
                <span className={`font-bold text-xs px-2 py-1 rounded
                  ${rec.urgency === 'urgent' ? 'bg-rose-200 text-rose-700'
                    : rec.urgency === 'soon' ? 'bg-amber-200 text-amber-700'
                    : 'bg-green-200 text-green-700'}`}>
                  {rec.urgency.toUpperCase()}
                </span>
                <p className="text-sm text-slate-700">{rec.action}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* --- Debug Info (if enabled) --- */}
      {process.env.REACT_APP_DEBUG_MODE === 'true' && result.rawResult && (
        <div className="card !bg-slate-50 border-2 border-slate-300">
          <p className="text-xs font-bold text-slate-600 mb-2">🐛 Debug Info</p>
          <pre className="text-xs bg-white p-2 rounded overflow-x-auto border border-slate-200 text-slate-700">
            {JSON.stringify({
              qualityScore: result.qualityGateScore,
              confidence: result.confidence,
              uncertainty: result.uncertaintyMargin,
              urgency: result.urgency,
              heatmapRegions: result.rawResult?.heatmapRegions?.length
            }, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
};

// ============================================================
// INTEGRATED HEATMAP MODAL COMPONENT
// ============================================================
/**
 * Add this to AIDiagnostic.jsx to display the heatmap
 */
export const IntegratedHeatmapModal = ({
  isOpen,
  onClose,
  base64Image,
  heatmapRegions
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
          <h2 className="text-xl font-bold text-slate-900">Interactive Heatmap Analysis</h2>
          <button
            onClick={onClose}
            className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg transition"
          >
            ✕ Close
          </button>
        </div>

        <div className="p-6">
          <MediSenseHeatmapUI
            base64Image={base64Image}
            regions={heatmapRegions}
            onClose={onClose}
          />
        </div>
      </div>
    </div>
  );
};

// ============================================================
// USAGE EXAMPLE IN AIDiagnostic.jsx
// ============================================================
/**
 * 
 * Import at top:
 * import {
 *   createIntegratedAnalyze,
 *   IntegratedResultsDisplay,
 *   IntegratedHeatmapModal
 * } from '../utils/ai-diagnostics-integration';
 * 
 * In component:
 * 
 * const [result, setResult] = useState(null);
 * const [loading, setLoading] = useState(false);
 * const [heatmapRegions, setHeatmapRegions] = useState([]);
 * const [showHeatmapModal, setShowHeatmapModal] = useState(false);
 * const [userContext, setUserContext] = useState(null);
 * 
 * const analyze = useCallback(createIntegratedAnalyze({
 *   setLoading,
 *   setResult,
 *   setGeneratingReport: () => {},
 *   setHeatmapRegions,
 *   setShowHeatmapModal,
 *   setProgress: console.log,
 *   setStatus: console.log,
 *   setUserContext
 * }), []);
 * 
 * Then in render:
 * 
 * <button onClick={() => analyze(file, scanType, age, sex, bodyPart)}>
 *   Analyze
 * </button>
 * 
 * <IntegratedResultsDisplay
 *   result={result}
 *   loading={loading}
 *   heatmapRegions={heatmapRegions}
 *   base64={base64}
 *   onViewHeatmap={() => setShowHeatmapModal(true)}
 * />
 * 
 * <IntegratedHeatmapModal
 *   isOpen={showHeatmapModal}
 *   onClose={() => setShowHeatmapModal(false)}
 *   base64Image={base64}
 *   heatmapRegions={heatmapRegions}
 * />
 */
