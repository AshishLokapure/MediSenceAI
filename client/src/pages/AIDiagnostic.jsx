import { useState, useRef, useEffect, useCallback } from 'react';
import { Activity, ArrowLeft, Brain, Stethoscope, Upload, RotateCcw, Download, AlertTriangle, CheckCircle, Clock } from 'lucide-react';

const ML_API = 'http://localhost:8000';

const TUMOR_CONFIG = {
  scanType: 'tumor',
  title: 'Brain Tumor MRI',
  pillLabel: 'Brain Tumor MRI',
  modelName: 'EfficientNetB3',
  imgSize: '300×300',
  crumb: '/ AI Diagnostics / Brain Tumor MRI',
  canvasWatermark: 'BRAIN_MRI_SCAN.DCM',
  canvasSubtext: '300×300 | EfficientNetB3',
  emptyText: 'Upload a Brain MRI scan',
  logs: [
    'Initializing neural network...',
    'Loading EfficientNetB3 model...',
    'Preprocessing MRI image (300×300)...',
    'Running inference through conv layers...',
    'Computing class probabilities...',
    'Generating Grad-CAM activation map...',
    'Mapping attention regions...',
    'Computing confidence scores...',
    'Finalizing diagnosis...',
    'Analysis complete — results ready',
  ],
};

const ALZHEIMER_CONFIG = {
  scanType: 'alzheimer',
  title: 'Alzheimer MRI',
  pillLabel: 'Alzheimer MRI',
  modelName: 'DenseNet121',
  imgSize: '224×224',
  crumb: '/ AI Diagnostics / Alzheimer MRI',
  canvasWatermark: 'BRAIN_MRI_SCAN.DCM',
  canvasSubtext: '224×224 | DenseNet121',
  emptyText: 'Upload a Brain MRI scan',
  logs: [
    'Initializing neural network...',
    'Loading DenseNet121 model...',
    'Preprocessing MRI image (224×224)...',
    'Running inference through dense blocks...',
    'Computing class probabilities...',
    'Generating Grad-CAM activation map...',
    'Mapping attention regions...',
    'Computing confidence scores...',
    'Finalizing diagnosis...',
    'Analysis complete — results ready',
  ],
};

/* ── Generic MRI Scanner (used for both Tumor & Alzheimer) ── */
const MRIScannerPage = ({ onBack, config }) => {
  const SCAN_LOGS = config.logs;
  const canvasRef = useRef(null);
  const scanLineRef = useRef(null);
  const fileInputRef = useRef(null);
  const rafRef = useRef(null);
  const [uploadedImage, setUploadedImage] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState('Ready');
  const [progress, setProgress] = useState(0);
  const [log, setLog] = useState('Upload an MRI scan to begin...');
  const [results, setResults] = useState(null);
  const [dragOver, setDragOver] = useState(false);

  const drawImageOnCanvas = useCallback((imgSrc) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const img = new window.Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#0a0d13';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const scale = Math.min(canvas.width / img.width, canvas.height / img.height) * 0.85;
      const w = img.width * scale, h = img.height * scale;
      const x = (canvas.width - w) / 2, y = (canvas.height - h) / 2;
      ctx.drawImage(img, x, y, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      for (let i = 0; i < canvas.width; i += 18) ctx.fillRect(i, 0, 0.5, canvas.height);
      for (let j = 0; j < canvas.height; j += 18) ctx.fillRect(0, j, canvas.width, 0.5);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.font = '10px monospace';
      ctx.fillText(config.canvasWatermark, 12, 20);
      ctx.fillText(config.canvasSubtext, 12, 34);
    };
    img.src = imgSrc;
  }, []);

  const drawEmptyCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0a0d13';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    for (let i = 0; i < canvas.width; i += 18) ctx.fillRect(i, 0, 0.5, canvas.height);
    for (let j = 0; j < canvas.height; j += 18) ctx.fillRect(0, j, canvas.width, 0.5);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(config.emptyText, canvas.width / 2, canvas.height / 2 - 10);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillText('Drag & drop or click to browse', canvas.width / 2, canvas.height / 2 + 12);
    ctx.textAlign = 'start';
  }, []);

  useEffect(() => { drawEmptyCanvas(); }, [drawEmptyCanvas]);

  const handleFile = (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    setImageFile(file);
    setResults(null);
    const reader = new FileReader();
    reader.onload = (e) => {
      setUploadedImage(e.target.result);
      drawImageOnCanvas(e.target.result);
      setLog('MRI scan loaded. Click "Run AI Scan" to analyze.');
      setStatus('Ready');
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e) => { e.preventDefault(); setDragOver(false); handleFile(e.dataTransfer.files[0]); };

  const runScan = async () => {
    if (running || !imageFile) return;
    setRunning(true); setStatus('Scanning...'); setProgress(0); setResults(null);
    setLog(SCAN_LOGS[0]);
    const scanLine = scanLineRef.current;
    if (scanLine) scanLine.style.display = 'block';

    // Animate scan line & progress
    const duration = 3000;
    let startTime = null;
    const animateFrame = (ts) => {
      if (!startTime) startTime = ts;
      const elapsed = ts - startTime;
      const p = Math.min(elapsed / duration, 1);
      setProgress(p);
      setLog(SCAN_LOGS[Math.min(Math.floor(p * (SCAN_LOGS.length - 1)), SCAN_LOGS.length - 1)]);
      if (scanLine && canvasRef.current) {
        scanLine.style.top = `${Math.round(p * canvasRef.current.height)}px`;
        if (p >= 0.98) scanLine.style.display = 'none';
      }
      if (p < 1) rafRef.current = requestAnimationFrame(animateFrame);
    };
    rafRef.current = requestAnimationFrame(animateFrame);

    // Call backend with generous timeout (model loading can take 60s+ on CPU)
    const fetchStart = performance.now();
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 120000); // 2 min timeout

      const formData = new FormData();
      formData.append('file', imageFile);
      formData.append('scan_type', config.scanType);

      setLog('Sending image to ML service...');
      const res = await fetch(`${ML_API}/diagnostic/api/diagnostics/analyze-mri`, {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!res.ok) {
        throw new Error(`Server returned ${res.status}: ${res.statusText}`);
      }

      const data = await res.json();

      // Wait for animation to finish
      const elapsed = performance.now() - fetchStart;
      const remaining = Math.max(0, duration - elapsed);
      if (remaining > 0) await new Promise(r => setTimeout(r, remaining));

      if (scanLine) scanLine.style.display = 'none';
      setProgress(1);
      setLog(SCAN_LOGS[SCAN_LOGS.length - 1]);

      // Show heatmap overlay on canvas if available
      if (data.heatmap_base64) {
        drawImageOnCanvas(`data:image/png;base64,${data.heatmap_base64}`);
      }
      setResults(data);
      setStatus('Complete');
    } catch (err) {
      if (scanLine) scanLine.style.display = 'none';
      setStatus('Error');
      const msg = err.name === 'AbortError'
        ? 'Request timed out. The model may still be loading — try again.'
        : `Connection failed: ${err.message}`;
      setLog(msg);
      setResults({ disease: 'Connection Error', confidence: 0, findings: [msg], severity: 'normal', recommendations: ['Ensure ML service is running: uvicorn main:app --reload --host 0.0.0.0 --port 8000'], all_predictions: {} });
    }
    setRunning(false);
  };

  const resetScan = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    setRunning(false); setStatus('Ready'); setProgress(0); setResults(null);
    setLog('Upload an MRI scan to begin...'); setUploadedImage(null); setImageFile(null);
    if (scanLineRef.current) scanLineRef.current.style.display = 'none';
    drawEmptyCanvas();
  };

  const sevColor = (s) => s === 'severe' ? '#F05454' : s === 'moderate' ? '#F0A840' : '#1CE8A0';
  const sevLabel = (s) => s === 'severe' ? 'HIGH' : s === 'moderate' ? 'MODERATE' : 'LOW';

  return (
    <div className="heatmap-shell">
      <div className="heatmap-topbar">
        <button onClick={onBack} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.5)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
          <ArrowLeft size={14} /> Back
        </button>
        <div className="heatmap-topbar-logo">
          <svg viewBox="0 0 13 13" fill="none"><path d="M2 6.5C2 4 4 2 6.5 2s4.5 2 4.5 4.5-2 4.5-4.5 4.5S2 9 2 6.5z" stroke="#fff" strokeWidth="1.2" /><path d="M4.5 6.5l1.5 1.5 2.5-3" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" /></svg>
        </div>
        <span className="heatmap-topbar-title">MediSense AI</span>
        <span className="heatmap-topbar-crumb">{config.crumb}</span>
        <span className={`heatmap-topbar-badge ${running ? 'heatmap-badge-scanning' : 'heatmap-badge-done'}`}>{status}</span>
      </div>

      <div className="heatmap-main">
        {/* Canvas Area */}
        <div className="heatmap-canvas-area"
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => !uploadedImage && fileInputRef.current?.click()}
          style={{ cursor: uploadedImage ? 'default' : 'pointer', borderColor: dragOver ? '#1CE8A0' : 'transparent' }}
        >
          <input ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => handleFile(e.target.files[0])} />
          <div className="heatmap-corner heatmap-corner-tl" />
          <div className="heatmap-corner heatmap-corner-tr" />
          <div className="heatmap-corner heatmap-corner-bl" />
          <div className="heatmap-corner heatmap-corner-br" />
          <div className="heatmap-scan-line" ref={scanLineRef} />
          <canvas ref={canvasRef} width={420} height={380} />
        </div>

        {/* Sidebar */}
        <div className="heatmap-sidebar">
          <div className="heatmap-section">
            <div className="heatmap-label">Scan type</div>
            <div className="heatmap-pill-row">
              <button className="heatmap-pill active">{config.pillLabel}</button>
            </div>
          </div>

          {/* Upload Button */}
          {!uploadedImage && (
            <div className="heatmap-section">
              <button onClick={() => fileInputRef.current?.click()} style={{ width: '100%', padding: '14px', border: '2px dashed rgba(28,232,160,0.3)', borderRadius: 12, background: 'rgba(28,232,160,0.04)', color: '#5DCAA5', cursor: 'pointer', fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                <Upload size={16} /> Upload MRI Image
              </button>
            </div>
          )}

          <div className="heatmap-section">
            <div className="heatmap-label">Analysis progress</div>
            <div className="heatmap-progress-track">
              <div className="heatmap-progress-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <div className="heatmap-log">{log}</div>
          </div>

          {/* Results */}
          {results && (
            <>
              <div className="heatmap-section">
                <div className="heatmap-label">Diagnosis</div>
                <div style={{ fontSize: 18, fontWeight: 600, color: '#e8eaf0', lineHeight: 1.2 }}>{results.disease}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                  <span style={{ fontSize: 24, fontWeight: 700, color: sevColor(results.severity) }}>
                    {Math.round(results.confidence * 100)}%
                  </span>
                  <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 4, background: `${sevColor(results.severity)}22`, color: sevColor(results.severity), textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                    {sevLabel(results.severity)} RISK
                  </span>
                </div>
                {results.demo_mode && (
                  <div style={{ marginTop: 6, fontSize: 10, color: '#F0A840', background: 'rgba(240,168,64,0.1)', padding: '4px 8px', borderRadius: 6, border: '0.5px solid rgba(240,168,64,0.2)' }}>
                    ⚡ Demo Mode — install TensorFlow for real predictions
                  </div>
                )}
              </div>

              {/* All predictions */}
              {results.all_predictions && Object.keys(results.all_predictions).length > 0 && (
                <div className="heatmap-section">
                  <div className="heatmap-label">All Predictions</div>
                  {Object.entries(results.all_predictions).sort((a, b) => b[1] - a[1]).map(([cls, pct]) => (
                    <div key={cls} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                      <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.6)', flex: 1 }}>{cls}</span>
                      <div style={{ width: 80, height: 4, background: 'rgba(255,255,255,0.08)', borderRadius: 2, overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', background: pct > 50 ? '#1CE8A0' : 'rgba(255,255,255,0.2)', borderRadius: 2, transition: 'width 0.6s' }} />
                      </div>
                      <span style={{ fontSize: 11, fontWeight: 500, color: pct > 50 ? '#1CE8A0' : 'rgba(255,255,255,0.4)', minWidth: 38, textAlign: 'right' }}>{pct}%</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Findings */}
              <div className="heatmap-section">
                <div className="heatmap-label">Findings</div>
                {results.findings?.map((f, i) => (
                  <div key={i} style={{ fontSize: 11, color: 'rgba(255,255,255,0.55)', padding: '4px 0', display: 'flex', gap: 6 }}>
                    <span style={{ color: sevColor(results.severity), flexShrink: 0 }}>•</span> {f}
                  </div>
                ))}
              </div>

              {/* Recommendations */}
              <div className="heatmap-section">
                <div className="heatmap-label">Recommendations</div>
                {results.recommendations?.map((r, i) => (
                  <div key={i} style={{ fontSize: 11, color: 'rgba(255,255,255,0.55)', padding: '4px 0', display: 'flex', gap: 6 }}>
                    <span style={{ color: '#5DCAA5', flexShrink: 0 }}>→</span> {r}
                  </div>
                ))}
              </div>
            </>
          )}

          {/* Legend */}
          <div className="heatmap-section">
            <div className="heatmap-label">Heatmap legend</div>
            <div className="heatmap-legend-row"><div className="heatmap-legend-swatch heatmap-legend-red" /><span className="heatmap-legend-text">High attention (&gt;75%)</span></div>
            <div className="heatmap-legend-row"><div className="heatmap-legend-swatch heatmap-legend-amber" /><span className="heatmap-legend-text">Moderate (40-75%)</span></div>
            <div className="heatmap-legend-row"><div className="heatmap-legend-swatch heatmap-legend-green" /><span className="heatmap-legend-text">Low attention (&lt;40%)</span></div>
          </div>


          <div className="heatmap-btn-row">
            <button className="heatmap-btn-reset" onClick={resetScan}>Reset</button>
            <button className="heatmap-btn-run" onClick={runScan} disabled={running || !uploadedImage}>
              {running ? 'Scanning...' : 'Run AI Scan'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ── Category Card ─────────────────────────────────── */
const CategoryCard = ({ icon: Icon, title, desc, onClick, disabled, badge }) => (
  <button onClick={onClick} disabled={disabled} className="diag-cat-card">
    <div className="diag-cat-icon"><Icon size={28} /></div>
    <div style={{ flex: 1 }}>
      <div style={{ fontSize: 16, fontWeight: 600, color: '#e8eaf0', display: 'flex', alignItems: 'center', gap: 8 }}>
        {title}
        {badge && <span style={{ fontSize: 9, padding: '2px 8px', borderRadius: 20, background: 'rgba(240,168,64,0.15)', color: '#F0A840', fontWeight: 600 }}>{badge}</span>}
      </div>
      <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)', marginTop: 4 }}>{desc}</div>
    </div>
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ opacity: 0.3 }}><path d="M6 3l5 5-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
  </button>
);

/* ── Main Export ────────────────────────────────────── */
export const AIDiagnostic = () => {
  const [view, setView] = useState('categories'); // categories | mri-select | tumor-scan | alzheimer-scan | chest-scan

  if (view === 'tumor-scan') {
    return (
      <div className="space-y-6 animate-fade-in">
        <MRIScannerPage onBack={() => setView('mri-select')} config={TUMOR_CONFIG} />
      </div>
    );
  }

  if (view === 'alzheimer-scan') {
    return (
      <div className="space-y-6 animate-fade-in">
        <MRIScannerPage onBack={() => setView('mri-select')} config={ALZHEIMER_CONFIG} />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-3">
            {view !== 'categories' && (
              <button onClick={() => setView('categories')} className="p-2 rounded-lg hover:bg-slate-100 transition-colors">
                <ArrowLeft className="h-4 w-4 text-slate-500" />
              </button>
            )}
            <div className="p-2.5 bg-gradient-to-br from-teal-400 to-teal-600 rounded-xl shadow-sm shadow-teal-200">
              <Activity className="h-5 w-5 text-white" />
            </div>
            <h1 className="section-title">AI Diagnostics</h1>
          </div>
        </div>
        <p className="section-sub ml-14">
          {view === 'categories' ? 'Select a diagnostic scan type to begin AI-powered analysis' : 'Select MRI scan type'}
        </p>
      </div>

      <div className="diag-cat-shell animate-fade-in">
        {view === 'categories' && (
          <div className="diag-cat-grid">
            <CategoryCard icon={Stethoscope} title="Chest X-Ray" desc="Analyze chest X-rays for pneumonia, TB, cardiomegaly and more" onClick={() => setView('chest-scan')} />
            <CategoryCard icon={Brain} title="MRI Scan" desc="Brain MRI analysis for tumor detection and Alzheimer's screening" onClick={() => setView('mri-select')} />
          </div>
        )}

        {view === 'mri-select' && (
          <div className="diag-cat-grid">
            <CategoryCard icon={Brain} title="Brain Tumor MRI" desc="Detect glioma, meningioma, and pituitary tumors with EfficientNetB3 + Grad-CAM heatmap" onClick={() => setView('tumor-scan')} />
            <CategoryCard icon={Brain} title="Alzheimer MRI" desc="Screen for early signs of Alzheimer's disease from brain MRI scans with DenseNet121 + Grad-CAM heatmap" onClick={() => setView('alzheimer-scan')} />
          </div>
        )}

        {view === 'chest-scan' && (
          <div style={{ padding: 40, textAlign: 'center' }}>
            <Stethoscope size={48} style={{ color: 'rgba(255,255,255,0.15)', margin: '0 auto 16px' }} />
            <div style={{ fontSize: 16, fontWeight: 600, color: '#e8eaf0', marginBottom: 8 }}>Chest X-Ray Analysis</div>
            <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.4)' }}>Chest X-Ray model integration coming soon</div>
          </div>
        )}
      </div>
    </div>
  );
};
