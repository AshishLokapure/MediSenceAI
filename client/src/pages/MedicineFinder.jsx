import { useState, useRef, useCallback } from 'react';
import {
    Pill, Upload, MapPin, Star, CheckCircle, Loader2,
    ImageIcon, X, TrendingDown, Phone, Clock, Navigation,
    ExternalLink, Zap, DollarSign, Route, IndianRupee
} from 'lucide-react';
import axios from 'axios';

const API_URL = 'http://localhost:5000/api';

// VIT Pune fallback coordinates
const VIT_PUNE = { lat: 18.4590, lng: 73.8477 };

const AVAILABILITY_CONFIG = {
    'In Stock':      { badgeClass: 'badge-success', icon: '✅' },
    'Available':     { badgeClass: 'badge-success', icon: '✅' },
    'Limited Stock': { badgeClass: 'badge-warning', icon: '⚠️' },
    'Out of Stock':  { badgeClass: 'badge-danger',  icon: '❌' },
};

export const MedicineFinder = () => {
    const [file, setFile]               = useState(null);
    const [preview, setPreview]         = useState(null);
    const [isDragging, setIsDragging]   = useState(false);
    const [medicines, setMedicines]     = useState([]);
    const [rawText, setRawText]         = useState('');
    const [ocrMethod, setOcrMethod]     = useState('');
    const [pharmacies, setPharmacies]   = useState([]);
    const [nearestPharmacy, setNearest] = useState(null);
    const [cheapestPharmacy, setCheapest] = useState(null);
    const [loadingExtract, setLoadingExtract] = useState(false);
    const [loadingRank, setLoadingRank]       = useState(false);
    const [useLocation_, setUseLocation_]     = useState(true);
    const [activeTab, setActiveTab]     = useState('list');
    const [extractError, setExtractError] = useState(null);   // OCR error message
    const [manualText, setManualText]   = useState('');       // manual medicine input
    const fileRef = useRef();

    const reset = () => {
        setFile(null); setPreview(null);
        setMedicines([]); setPharmacies([]);
        setRawText(''); setOcrMethod('');
        setNearest(null); setCheapest(null);
        setActiveTab('list');
        setExtractError(null); setManualText('');
    };

    const handleFile = (f) => {
        if (!f) return;
        reset();
        setFile(f);
        const reader = new FileReader();
        reader.onload = e => setPreview(e.target.result);
        reader.readAsDataURL(f);
    };

    const onDrop = useCallback(e => {
        e.preventDefault();
        setIsDragging(false);
        const f = e.dataTransfer.files[0];
        if (f) handleFile(f);
    }, []);

    const extractMedicines = async () => {
        if (!file) return;
        setLoadingExtract(true);
        setMedicines([]); setPharmacies([]);
        setRawText(''); setOcrMethod('');
        setNearest(null); setCheapest(null);
        setExtractError(null);
        try {
            const token = localStorage.getItem('token');
            const fd = new FormData();
            fd.append('prescription', file);
            const { data } = await axios.post(`${API_URL}/medicine/extract`, fd, {
                headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' }
            });
            const meds = data.medicines || [];
            setMedicines(meds);
            setRawText(data.raw_text || '');
            setOcrMethod(data.ocr_method || '');
            
            if (data.ocr_failed || (meds.length === 0 && data.error_hint)) {
                setExtractError(data.error_hint || 'Could not read the prescription image. Please type medicine names manually.');
            }
        } catch (err) {
            console.error('Extract error:', err);
            setExtractError('Server error during extraction. Please check if all services are running.');
        } finally { setLoadingExtract(false); }
    };

    const extractFromManualText = async () => {
        if (!manualText.trim()) return;
        setLoadingExtract(true);
        setMedicines([]); setPharmacies([]);
        setRawText(manualText); setOcrMethod('manual');
        setNearest(null); setCheapest(null);
        setExtractError(null);
        try {
            const token = localStorage.getItem('token');
            const { data } = await axios.post(
                `${API_URL}/medicine/extract`,
                { text: manualText },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            const meds = data.medicines || [];
            if (meds.length === 0) {
                // Treat comma/newline separated names as direct medicines
                const names = manualText.split(/[,\n]+/).map(s => s.trim()).filter(Boolean);
                setMedicines(names.map(n => ({ name: n, dosage: null, frequency: null, confidence: 0.9 })));
            } else {
                setMedicines(meds);
            }
        } catch (err) {
            console.error('Manual extract error:', err);
            // Parse manually even if API fails
            const names = manualText.split(/[,\n]+/).map(s => s.trim()).filter(Boolean);
            setMedicines(names.map(n => ({ name: n, dosage: null, frequency: null, confidence: 0.9 })));
        } finally { setLoadingExtract(false); }
    };

    const findPharmacies = async () => {
        setLoadingRank(true);
        try {
            const token = localStorage.getItem('token');
            let locData = VIT_PUNE;
            if (useLocation_ && navigator.geolocation) {
                locData = await new Promise(res =>
                    navigator.geolocation.getCurrentPosition(
                        p => res({ lat: p.coords.latitude, lng: p.coords.longitude }),
                        () => res(VIT_PUNE),
                        { timeout: 5000 }
                    )
                );
            }
            const { data } = await axios.post(`${API_URL}/medicine/rank`, {
                medicines_needed: medicines.map(m => (typeof m === 'string' ? m : m.name)),
                user_location:    locData,
            }, { headers: { Authorization: `Bearer ${token}` } });

            setPharmacies(data.ranked_pharmacies || []);
            setNearest(data.nearest_pharmacy   || null);
            setCheapest(data.cheapest_pharmacy  || null);
        } catch (err) {
            console.error('Find pharmacies error:', err);
        } finally { setLoadingRank(false); }
    };

    // Build price comparison table data
    const topPharmacies = pharmacies.slice(0, 5);
    const medicineNames = medicines.map(m => (typeof m === 'string' ? m : m.name));
    const progressSteps = [
        { n: 1, label: 'Upload Prescription', completed: Boolean(file), active: !file },
        { n: 2, label: 'Extract Medicines', completed: medicines.length > 0, active: Boolean(file) && medicines.length === 0 },
        { n: 3, label: 'Find Pharmacies', completed: pharmacies.length > 0, active: medicines.length > 0 && pharmacies.length === 0 },
    ];

    const getPriceCell = (pharmacy, medName) => {
        const found = (pharmacy.ranked_medicines || []).find(
            m => m.name?.toLowerCase() === medName.toLowerCase()
        );
        if (!found) return null;
        if (!found.available) return { price: null, available: false, brand: found.brand };
        return { price: found.price_inr ?? found.price, available: true, brand: found.brand };
    };

    return (
        <div className="space-y-6 animate-fade-in">
            {/* ── Header ───────────────────────────────────────────────── */}
            <div>
                <div className="flex items-center gap-3 mb-1">
                    <div className="p-2.5 bg-gradient-to-br from-amber-400 to-amber-600 rounded-xl shadow-sm shadow-amber-200">
                        <Pill className="h-5 w-5 text-white" />
                    </div>
                    <h1 className="section-title">Medicine Finder</h1>
                </div>
                <div className="flex items-center gap-2 ml-14">
                    <p className="section-sub">Upload a prescription to find medicines at nearby pharmacies</p>
                    <span className="text-[10px] bg-teal-50 border border-teal-200 text-teal-600 px-2 py-0.5 rounded-full font-semibold flex items-center gap-1 shrink-0">
                        <MapPin className="h-2.5 w-2.5" /> Near VIT, Bibewadi, Pune
                    </span>
                </div>
            </div>

            {/* ── Progress Steps ────────────────────────────────────────── */}
            <div className="flex items-center gap-2">
                {progressSteps.map((s, i, arr) => (
                    <div key={s.n} className="flex items-center gap-2">
                        <div className={`flex items-center gap-2 transition-all ${s.completed || s.active ? 'opacity-100' : 'opacity-40'}`}>
                            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border-2 ${s.completed ? 'bg-teal-500 border-teal-500 text-white' : s.active ? 'border-teal-500 text-teal-600 bg-teal-50' : 'border-slate-300 text-slate-400 bg-white'}`}>
                                {s.completed ? <CheckCircle className="h-4 w-4" /> : s.n}
                            </div>
                            <span className={`text-xs font-semibold hidden sm:block ${s.completed || s.active ? 'text-teal-600' : 'text-slate-400'}`}>{s.label}</span>
                        </div>
                        {i < arr.length - 1 && <div className={`flex-1 h-0.5 w-8 rounded ${s.completed ? 'bg-teal-400' : 'bg-slate-200'}`} />}
                    </div>
                ))}
            </div>

            <div className="grid lg:grid-cols-5 gap-6">
                {/* ── Left Panel ────────────────────────────────────────── */}
                <div className="lg:col-span-2 space-y-4">
                    {/* Upload card */}
                    <div className="card">
                        <h2 className="font-bold text-slate-800 mb-4">Upload Prescription</h2>
                        <div
                            className={`upload-zone ${isDragging ? 'upload-zone-active' : ''}`}
                            onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                            onDragLeave={() => setIsDragging(false)}
                            onDrop={onDrop}
                            onClick={() => fileRef.current?.click()}
                        >
                            {preview ? (
                                <div className="relative">
                                    <img src={preview} alt="preview" className="max-h-44 mx-auto rounded-xl object-contain" />
                                    <button
                                        onClick={e => { e.stopPropagation(); reset(); }}
                                        className="absolute -top-2 -right-2 p-1 bg-rose-100 text-rose-500 rounded-full hover:bg-rose-200"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            ) : (
                                <>
                                    <div className="w-14 h-14 bg-amber-50 rounded-2xl flex items-center justify-center mx-auto mb-3 border border-amber-100">
                                        <ImageIcon className="h-7 w-7 text-amber-500" />
                                    </div>
                                    <p className="font-semibold text-slate-700 text-sm">Drop prescription here</p>
                                    <p className="text-xs text-slate-400 mt-1">JPG, PNG, PDF — Max 20MB</p>
                                </>
                            )}
                        </div>
                        <input ref={fileRef} type="file" accept="image/*,.pdf" className="hidden"
                            onChange={e => handleFile(e.target.files[0])} />

                        {file && (
                            <div className="mt-3 flex items-center gap-2 p-2.5 bg-amber-50 border border-amber-200 rounded-xl">
                                <ImageIcon className="h-4 w-4 text-amber-600" />
                                <p className="text-xs text-amber-700 truncate flex-1 font-medium">{file.name}</p>
                                <span className="text-[10px] text-amber-500">{(file.size / 1024).toFixed(0)} KB</span>
                            </div>
                        )}

                        <button onClick={extractMedicines} disabled={!file || loadingExtract}
                            className="mt-4 w-full py-3 bg-gradient-to-r from-amber-500 to-amber-600 text-white font-bold rounded-xl flex items-center justify-center gap-2 disabled:opacity-50 hover:opacity-90 transition-opacity shadow-sm">
                            {loadingExtract
                                ? <><Loader2 className="h-4 w-4 animate-spin" /> Extracting…</>
                                : <><Pill className="h-4 w-4" /> Extract Medicines</>}
                        </button>
                    </div>

                    {/* OCR Error Banner + Manual Fallback */}
                    {extractError && (
                        <div className="rounded-xl border border-red-200 bg-red-50 p-4 space-y-3">
                            <div className="flex items-start gap-2">
                                <div className="w-5 h-5 rounded-full bg-red-500 text-white flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">!</div>
                                <div>
                                    <p className="font-bold text-red-700 text-sm">Image could not be read</p>
                                    <p className="text-red-600 text-xs mt-0.5">{extractError}</p>
                                </div>
                            </div>
                            {/* Manual medicine entry */}
                            <div className="space-y-2">
                                <p className="text-xs font-semibold text-slate-700">Type medicines manually:</p>
                                <textarea
                                    rows={3}
                                    value={manualText}
                                    onChange={e => setManualText(e.target.value)}
                                    placeholder={"Tab. Paracetamol 500mg 1-0-1\nTab. Ibuprofen 400mg bd\nTab. Azithromycin 500mg od"}
                                    className="w-full text-xs font-mono border border-slate-200 rounded-xl p-2.5 resize-none focus:outline-none focus:ring-2 focus:ring-amber-400 bg-white text-slate-800"
                                />
                                <button onClick={extractFromManualText} disabled={!manualText.trim() || loadingExtract}
                                    className="w-full py-2.5 bg-amber-500 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 disabled:opacity-50 hover:bg-amber-600 transition-colors">
                                    {loadingExtract
                                        ? <><Loader2 className="h-4 w-4 animate-spin" /> Extracting…</>
                                        : <><Pill className="h-4 w-4" /> Extract from Text</>}
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Extraction Results (Raw Text + Parsed) */}
                    {(rawText && !loadingExtract) && (
                        <div className="card animate-slide-up border-l-4 border-l-teal-500">
                            <div className="flex items-center justify-between mb-3">
                                <h3 className="font-bold text-slate-800 flex items-center gap-2">
                                    <Zap className="h-4 w-4 text-teal-600" />
                                    AI Extraction Results
                                </h3>
                            </div>
                            
                            <div className="space-y-4">
                                <div>
                                    <p className="text-xs font-bold text-slate-700 mb-1.5">
                                        Extracted Text
                                    </p>
                                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-700 max-h-32 overflow-y-auto whitespace-pre-wrap">
                                        {rawText}
                                    </div>
                                </div>
                                
                                {medicines.length > 0 && (
                                    <div>
                                        <p className="text-xs font-bold text-slate-700 mb-1.5">
                                            Extracted Medicine
                                        </p>
                                        <div className="space-y-1.5 border border-slate-200 rounded-xl p-2 bg-white">
                                            {medicines.map((m, i) => {
                                                const name = typeof m === 'string' ? m : (m.name || '');
                                                const dosage = typeof m === 'object' ? m.dosage : null;
                                                const freq = typeof m === 'object' ? m.frequency : null;
                                                return (
                                                    <div key={i} className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-50 rounded-lg text-xs">
                                                        <span className="font-bold text-teal-700 min-w-[100px]">{name}</span>
                                                        {dosage && <span className="text-[10px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded uppercase font-semibold">💊 {dosage}</span>}
                                                        {freq && <span className="text-[10px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded uppercase font-semibold">🕐 {freq}</span>}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Location toggle */}
                    <div className="card">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="font-semibold text-slate-800 text-sm">Use My Location</p>
                            </div>
                            <button type="button" onClick={() => setUseLocation_(p => !p)}
                                className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ${useLocation_ ? 'bg-teal-500' : 'bg-slate-200'}`}>
                                <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow mt-0.5 transition-transform duration-200 ${useLocation_ ? 'translate-x-5' : 'translate-x-0.5'}`} />
                            </button>
                        </div>
                    </div>

                    {/* Find pharmacies CTA */}
                    {medicines.length > 0 && (
                        <button onClick={findPharmacies} disabled={loadingRank}
                            className="w-full py-3 bg-gradient-to-r from-teal-500 to-teal-600 text-white font-bold rounded-xl flex items-center justify-center gap-2 disabled:opacity-50 hover:opacity-90 transition-opacity shadow-sm hover:shadow-teal-200 hover:shadow-md">
                            {loadingRank
                                ? <><Loader2 className="h-4 w-4 animate-spin" /> Finding Pharmacies…</>
                                : <><MapPin className="h-4 w-4" /> Find Nearby Pharmacies</>}
                        </button>
                    )}
                </div>

                {/* ── Right Panel ───────────────────────────────────────── */}
                <div className="lg:col-span-3 space-y-5">

                    {/* ── Extracted Medicines Panel (always visible on right) ── */}
                    {(loadingExtract || medicines.length > 0 || (!file && pharmacies.length === 0)) && (
                        <div className="card">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="font-bold text-slate-800 flex items-center gap-2">
                                    <Pill className="h-4 w-4 text-amber-500" />
                                    {loadingExtract
                                        ? 'Extracting Medicines…'
                                        : medicines.length > 0
                                            ? `Extracted Medicines (${medicines.length} found)`
                                            : 'Extracted Medicines'}
                                </h3>
                                {medicines.length > 0 && !loadingExtract && (
                                    <span className="text-[10px] bg-green-100 text-green-700 border border-green-200 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                                        <CheckCircle className="h-3 w-3" /> Done
                                    </span>
                                )}
                            </div>

                            {/* Loading skeleton — shows instantly on button click */}
                            {loadingExtract && (
                                <div className="space-y-3">
                                    <div className="flex items-center gap-2 mb-2">
                                        <Loader2 className="h-4 w-4 animate-spin text-amber-500" />
                                        <span className="text-xs text-slate-500">Running NER model on prescription…</span>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {[1,2,3,4,5].map(n => (
                                            <div key={n} className="h-8 rounded-xl bg-amber-100 animate-pulse"
                                                style={{ width: `${60 + n * 18}px` }} />
                                        ))}
                                    </div>
                                    <div className="mt-3 grid grid-cols-2 gap-2">
                                        {[1,2,3,4].map(n => (
                                            <div key={n} className="h-14 rounded-xl bg-slate-100 animate-pulse" />
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Results — animated in after extraction */}
                            {!loadingExtract && medicines.length > 0 && (
                                <div className="space-y-3">
                                    {/* Compact tag row */}
                                    <div className="flex flex-wrap gap-2">
                                        {medicines.map((m, i) => {
                                            const name = typeof m === 'string' ? m : (m.name || '');
                                            return (
                                                <span key={i}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-500 text-white text-xs font-bold rounded-full shadow-sm shadow-amber-200"
                                                    style={{ animationDelay: `${i * 60}ms` }}>
                                                    <Pill className="h-3 w-3" />
                                                    {name}
                                                </span>
                                            );
                                        })}
                                    </div>

                                    {/* Detailed cards grid */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-3">
                                        {medicines.map((m, i) => {
                                            const name = typeof m === 'string' ? m : (m.name || '');
                                            const dosage = typeof m === 'object' ? m.dosage : null;
                                            const frequency = typeof m === 'object' ? m.frequency : null;
                                            const confidence = typeof m === 'object' ? m.confidence : null;
                                            const confPct = confidence ? Math.round(confidence * 100) : null;
                                            return (
                                                <div key={i}
                                                    className="flex items-start gap-3 p-3 rounded-xl border border-amber-100 bg-gradient-to-br from-amber-50 to-orange-50 hover:shadow-sm hover:-translate-y-0.5 transition-all"
                                                    style={{ animationDelay: `${i * 80}ms` }}>
                                                    <div className="w-8 h-8 bg-amber-500 rounded-xl flex items-center justify-center shrink-0 shadow-sm shadow-amber-200">
                                                        <Pill className="h-4 w-4 text-white" />
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <p className="font-bold text-slate-900 text-sm truncate">{name}</p>
                                                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                                                            {dosage && (
                                                                <span className="text-[10px] font-bold bg-white border border-amber-200 text-amber-700 px-1.5 py-0.5 rounded-md">
                                                                    💊 {dosage}
                                                                </span>
                                                            )}
                                                            {frequency && (
                                                                <span className="text-[10px] font-bold bg-white border border-blue-200 text-blue-600 px-1.5 py-0.5 rounded-md">
                                                                    🕐 {frequency}
                                                                </span>
                                                            )}
                                                            {confPct && (
                                                                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md
                                                                    ${confPct >= 90 ? 'bg-green-100 text-green-700'
                                                                    : confPct >= 70 ? 'bg-yellow-100 text-yellow-700'
                                                                    : 'bg-red-100 text-red-600'}`}>
                                                                    {confPct}% conf
                                                                </span>
                                                            )}
                                                            {!dosage && !frequency && !confPct && (
                                                                <span className="text-[10px] text-slate-400">No dosage info</span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* Empty / ready state */}
                            {!loadingExtract && medicines.length === 0 && (
                                <div className="flex flex-col items-center justify-center py-8 text-center">
                                    <div className="w-14 h-14 bg-amber-50 rounded-2xl flex items-center justify-center mb-3 border border-amber-100">
                                        <Pill className="h-7 w-7 text-amber-300" />
                                    </div>
                                    <p className="font-semibold text-slate-600 text-sm">Medicines will appear here</p>
                                    <p className="text-xs text-slate-400 mt-1">Upload a prescription and click Extract</p>
                                </div>
                            )}
                        </div>
                    )}

                    {/* ── Dual Recommendation Cards ─────────────────────── */}
                    {(nearestPharmacy || cheapestPharmacy) && (
                        <div className="grid sm:grid-cols-2 gap-4 animate-slide-up">
                            {/* Nearest */}
                            {nearestPharmacy && (
                                <div className="rounded-2xl bg-gradient-to-br from-teal-500 to-cyan-600 text-white p-4 shadow-lg shadow-teal-200">
                                    <div className="flex items-center gap-2 mb-2">
                                        <div className="p-1.5 bg-white/20 rounded-lg">
                                            <Route className="h-4 w-4" />
                                        </div>
                                        <span className="text-teal-100 text-xs font-bold uppercase tracking-wide">Nearest Pharmacy</span>
                                    </div>
                                    <h3 className="font-bold text-base leading-tight">{nearestPharmacy.name}</h3>
                                    <p className="text-teal-100 text-xs mt-0.5 line-clamp-1">{nearestPharmacy.address}</p>
                                    <div className="flex items-center justify-between mt-3">
                                        <div>
                                            <div className="text-2xl font-extrabold">{nearestPharmacy.distance_km?.toFixed(2)} km</div>
                                            <p className="text-teal-100 text-[10px]">⭐ {nearestPharmacy.rating} · {nearestPharmacy.medicines_found}/{nearestPharmacy.medicines_total} meds</p>
                                        </div>
                                        {nearestPharmacy.maps_url && (
                                            <a href={nearestPharmacy.maps_url} target="_blank" rel="noopener noreferrer"
                                                className="flex items-center gap-1 bg-white/20 hover:bg-white/30 text-white text-xs font-semibold px-3 py-2 rounded-xl transition-all">
                                                <ExternalLink className="h-3.5 w-3.5" /> Maps
                                            </a>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* Cheapest */}
                            {cheapestPharmacy && (
                                <div className="rounded-2xl bg-gradient-to-br from-violet-500 to-purple-600 text-white p-4 shadow-lg shadow-purple-200">
                                    <div className="flex items-center gap-2 mb-2">
                                        <div className="p-1.5 bg-white/20 rounded-lg">
                                            <IndianRupee className="h-4 w-4" />
                                        </div>
                                        <span className="text-purple-100 text-xs font-bold uppercase tracking-wide">Cheapest Pharmacy</span>
                                    </div>
                                    <h3 className="font-bold text-base leading-tight">{cheapestPharmacy.name}</h3>
                                    <p className="text-purple-100 text-xs mt-0.5 line-clamp-1">{cheapestPharmacy.address}</p>
                                    <div className="flex items-center justify-between mt-3">
                                        <div>
                                            <div className="text-2xl font-extrabold">₹{cheapestPharmacy.total_cost}</div>
                                            <p className="text-purple-100 text-[10px]">⭐ {cheapestPharmacy.rating} · {cheapestPharmacy.distance_km?.toFixed(1)} km away</p>
                                        </div>
                                        {cheapestPharmacy.maps_url && (
                                            <a href={cheapestPharmacy.maps_url} target="_blank" rel="noopener noreferrer"
                                                className="flex items-center gap-1 bg-white/20 hover:bg-white/30 text-white text-xs font-semibold px-3 py-2 rounded-xl transition-all">
                                                <ExternalLink className="h-3.5 w-3.5" /> Maps
                                            </a>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* ── Tab switch: List / Price Compare ─────────────── */}
                    {pharmacies.length > 0 && (
                        <div className="flex gap-2 border-b border-slate-100 pb-1 animate-slide-up">
                            {[
                                { id: 'list',    label: '🏥 Pharmacy List' },
                                { id: 'compare', label: '💰 Price Compare' },
                            ].map(t => (
                                <button key={t.id} onClick={() => setActiveTab(t.id)}
                                    className={`text-xs font-bold px-4 py-2 rounded-xl transition-all ${activeTab === t.id ? 'bg-teal-500 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-100'}`}>
                                    {t.label}
                                </button>
                            ))}
                            <span className="ml-auto text-xs text-slate-400 self-center">{pharmacies.length} shops found</span>
                        </div>
                    )}

                    {/* ── Pharmacy List ─────────────────────────────────── */}
                    {pharmacies.length > 0 && activeTab === 'list' && (
                        <div className="space-y-3 animate-slide-up">
                            {pharmacies.map((ph, i) => {
                                const avail    = ph.availability || 'Available';
                                const availCfg = AVAILABILITY_CONFIG[avail] || AVAILABILITY_CONFIG['Available'];
                                const isNearest  = nearestPharmacy?.id  === ph.id || nearestPharmacy?.name  === ph.name;
                                const isCheapest = cheapestPharmacy?.id === ph.id || cheapestPharmacy?.name === ph.name;
                                return (
                                    <div key={ph.id || i}
                                        className={`card !p-4 hover:border-teal-200 hover:shadow-sm hover:-translate-y-0.5 transition-all
                                            ${i === 0 ? 'border-teal-300 ring-1 ring-teal-300' : ''}
                                            ${isNearest && !isCheapest ? 'border-l-4 border-l-teal-400' : ''}
                                            ${isCheapest && !isNearest ? 'border-l-4 border-l-purple-400' : ''}
                                            ${isNearest && isCheapest  ? 'border-l-4 border-l-amber-400' : ''}
                                        `}>
                                        <div className="flex items-start gap-4">
                                            <div className="w-11 h-11 bg-teal-50 border border-teal-100 rounded-xl flex items-center justify-center text-teal-600 font-bold text-sm shrink-0">
                                                {i === 0 ? '🏆' : `#${i + 1}`}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-start justify-between gap-2 flex-wrap">
                                                    <div>
                                                        <p className="font-bold text-slate-900 flex items-center gap-2 flex-wrap">
                                                            {ph.name}
                                                            {i === 0 && <span className="text-[10px] bg-teal-500 text-white px-2 py-0.5 rounded-full font-bold">Best Pick</span>}
                                                            {isNearest  && <span className="text-[10px] bg-teal-100 text-teal-700 border border-teal-200 px-1.5 py-0.5 rounded-full font-bold flex items-center gap-0.5"><Route className="h-2.5 w-2.5" /> Nearest</span>}
                                                            {isCheapest && <span className="text-[10px] bg-purple-100 text-purple-700 border border-purple-200 px-1.5 py-0.5 rounded-full font-bold flex items-center gap-0.5"><IndianRupee className="h-2.5 w-2.5" /> Cheapest</span>}
                                                        </p>
                                                        <p className="text-xs text-slate-500 mt-0.5">{ph.address || ph.area}</p>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        {ph.is_open !== undefined && (
                                                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${ph.is_open ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
                                                                {ph.is_open ? '● Open' : '● Closed'}
                                                            </span>
                                                        )}
                                                        {ph.total_cost > 0 && (
                                                            <span className="text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-lg">₹{ph.total_cost}</span>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Stats row */}
                                                <div className="flex items-center gap-4 mt-2.5 flex-wrap">
                                                    <div className="flex items-center gap-1">
                                                        {[...Array(5)].map((_, j) => (
                                                            <Star key={j} className={`h-3 w-3 ${j < Math.round(ph.rating || 4.5) ? 'text-amber-400' : 'text-slate-200'}`} fill="currentColor" />
                                                        ))}
                                                        <span className="text-xs text-slate-500 ml-0.5">{ph.rating}</span>
                                                    </div>
                                                    {ph.distance_km != null && (
                                                        <span className="text-xs text-slate-500 flex items-center gap-1">
                                                            <Navigation className="h-3 w-3 text-teal-500" /> {ph.distance_km.toFixed(1)} km
                                                        </span>
                                                    )}
                                                    {ph.open_hours && (
                                                        <span className="text-xs text-slate-500 flex items-center gap-1">
                                                            <Clock className="h-3 w-3 text-blue-400" /> {ph.open_hours}
                                                        </span>
                                                    )}
                                                    {ph.phone && (
                                                        <a href={`tel:${ph.phone}`}
                                                            className="text-xs text-teal-600 font-semibold flex items-center gap-1 hover:text-teal-700">
                                                            <Phone className="h-3 w-3" /> {ph.phone}
                                                        </a>
                                                    )}
                                                </div>

                                                {/* Action buttons */}
                                                <div className="flex items-center gap-2 mt-3">
                                                    {ph.maps_url && (
                                                        <a href={ph.maps_url} target="_blank" rel="noopener noreferrer"
                                                            className="flex items-center gap-1 text-xs font-semibold text-teal-600 bg-teal-50 border border-teal-200 hover:bg-teal-100 px-3 py-1.5 rounded-xl transition-all">
                                                            <MapPin className="h-3 w-3" /> Open in Maps
                                                        </a>
                                                    )}
                                                    {ph.phone && (
                                                        <a href={`tel:${ph.phone}`}
                                                            className="flex items-center gap-1 text-xs font-semibold text-slate-600 bg-slate-50 border border-slate-200 hover:bg-slate-100 px-3 py-1.5 rounded-xl transition-all">
                                                            <Phone className="h-3 w-3" /> Call
                                                        </a>
                                                    )}
                                                </div>

                                                {/* Medicines in stock */}
                                                {ph.ranked_medicines?.length > 0 && (
                                                    <div className="mt-3 pt-3 border-t border-slate-100">
                                                        <p className="text-[10px] text-slate-400 font-semibold mb-1.5">MEDICINES IN STOCK — {ph.medicines_found}/{ph.medicines_total} matched</p>
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {ph.ranked_medicines.map((m, j) => (
                                                                <div key={j}
                                                                    className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-semibold
                                                                        ${m.available ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-red-50 border-red-100 text-red-500 line-through opacity-60'}`}>
                                                                    {m.brand || m.name}
                                                                    {m.available && m.price && (
                                                                        <span className="text-teal-600 font-bold ml-0.5">₹{m.price}</span>
                                                                    )}
                                                                    {!m.available && <span className="text-red-400">(OOS)</span>}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {/* ── Price Comparison Table ────────────────────────── */}
                    {pharmacies.length > 0 && activeTab === 'compare' && medicineNames.length > 0 && (() => {
                        // Build rows: pharmacies sorted by total_cost ascending (cheapest first)
                        const tablePharmacies = [...pharmacies]
                            .filter(ph => ph.medicines_found > 0 || ph.total_cost > 0)
                            .sort((a, b) => (a.total_cost || 9999) - (b.total_cost || 9999));

                        // Per-medicine column: find minimum available price across all pharmacies
                        const colMin = {};
                        medicineNames.forEach(med => {
                            const prices = tablePharmacies.map(ph => {
                                const c = getPriceCell(ph, med);
                                return c?.available ? c.price : null;
                            }).filter(v => v != null);
                            colMin[med] = prices.length ? Math.min(...prices) : null;
                        });

                        const allTotals = tablePharmacies.map(p => p.total_cost).filter(Boolean);
                        const minTotal  = allTotals.length ? Math.min(...allTotals) : null;

                        return (
                            <div className="card animate-slide-up overflow-x-auto">
                                <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                                        <IndianRupee className="h-4 w-4 text-purple-500" />
                                        Price Comparison — Sorted Cheapest First
                                    </h3>
                                    <span className="text-[10px] text-slate-400 bg-slate-50 border border-slate-200 px-2 py-1 rounded-lg">
                                        {tablePharmacies.length} pharmacies · {medicineNames.length} medicines
                                    </span>
                                </div>
                                <table className="w-full text-xs border-collapse min-w-[500px]">
                                    <thead>
                                        <tr className="bg-slate-50">
                                            <th className="text-left text-slate-500 font-semibold py-2.5 px-3 border-b border-slate-200 rounded-l-lg whitespace-nowrap sticky left-0 bg-slate-50 z-10">
                                                # &nbsp; Pharmacy
                                            </th>
                                            {medicineNames.map((med, ci) => (
                                                <th key={ci} className="text-center text-slate-700 font-bold py-2.5 px-3 border-b border-slate-200 whitespace-nowrap">
                                                    <div className="flex flex-col items-center">
                                                        <Pill className="h-3 w-3 text-amber-400 mb-0.5" />
                                                        <span className="max-w-[80px] truncate block">{med}</span>
                                                    </div>
                                                </th>
                                            ))}
                                            <th className="text-center text-slate-700 font-bold py-2.5 px-3 border-b border-slate-200 whitespace-nowrap rounded-r-lg">
                                                Total (₹)
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {tablePharmacies.map((ph, ri) => {
                                            const isCheapest = ph.total_cost && ph.total_cost === minTotal;
                                            return (
                                                <tr key={ri}
                                                    className={`border-b border-slate-100 transition-colors hover:bg-slate-50/80
                                                        ${isCheapest ? 'bg-purple-50/60' : ri % 2 === 0 ? 'bg-white' : 'bg-slate-50/30'}`}>
                                                    {/* Pharmacy name cell */}
                                                    <td className={`py-3 px-3 sticky left-0 z-10 ${isCheapest ? 'bg-purple-50' : ri % 2 === 0 ? 'bg-white' : 'bg-slate-50/30'}`}>
                                                        <div className="flex items-center gap-2 min-w-[160px]">
                                                            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0
                                                                ${ri === 0 ? 'bg-purple-500 text-white' : 'bg-slate-200 text-slate-600'}`}>
                                                                {ri === 0 ? '💰' : ri + 1}
                                                            </span>
                                                            <div className="min-w-0">
                                                                <p className="font-bold text-slate-800 truncate max-w-[130px]">{ph.name.split('—')[0].trim()}</p>
                                                                <p className="text-[10px] text-slate-400">{ph.distance_km?.toFixed(1)} km · ⭐ {ph.rating}</p>
                                                            </div>
                                                        </div>
                                                        {ph.maps_url && (
                                                            <a href={ph.maps_url} target="_blank" rel="noopener noreferrer"
                                                                className="inline-flex items-center gap-1 mt-1.5 text-[10px] font-semibold text-teal-600 bg-teal-50 border border-teal-100 hover:bg-teal-100 px-2 py-0.5 rounded-lg transition-all">
                                                                <MapPin className="h-2.5 w-2.5" /> Open Maps
                                                            </a>
                                                        )}
                                                    </td>

                                                    {/* Medicine price cells */}
                                                    {medicineNames.map((med, ci) => {
                                                        const cell = getPriceCell(ph, med);
                                                        if (!cell) return (
                                                            <td key={ci} className="text-center py-3 px-3 text-slate-300 font-medium">—</td>
                                                        );
                                                        if (!cell.available) return (
                                                            <td key={ci} className="text-center py-3 px-3">
                                                                <span className="text-[10px] text-red-400 font-bold bg-red-50 border border-red-100 px-1.5 py-0.5 rounded-md">OOS</span>
                                                            </td>
                                                        );
                                                        const isLowest = colMin[med] != null && cell.price === colMin[med];
                                                        return (
                                                            <td key={ci} className="text-center py-3 px-3">
                                                                <span className={`font-bold px-2 py-1 rounded-lg inline-block
                                                                    ${isLowest ? 'bg-green-100 text-green-700 ring-1 ring-green-300' : 'text-slate-700'}`}>
                                                                    ₹{cell.price}
                                                                </span>
                                                                {cell.brand && (
                                                                    <div className="text-[9px] text-slate-400 mt-0.5 truncate max-w-[70px] mx-auto">{cell.brand}</div>
                                                                )}
                                                            </td>
                                                        );
                                                    })}

                                                    {/* Total cost cell */}
                                                    <td className="text-center py-3 px-3">
                                                        {ph.total_cost > 0 ? (
                                                            <span className={`font-extrabold px-2.5 py-1 rounded-xl inline-block
                                                                ${isCheapest ? 'bg-purple-500 text-white shadow-sm' : 'bg-slate-100 text-slate-800'}`}>
                                                                ₹{ph.total_cost}
                                                            </span>
                                                        ) : (
                                                            <span className="text-slate-300">—</span>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                                <div className="flex items-center gap-4 mt-3 text-[10px] text-slate-400 flex-wrap">
                                    <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-green-100 ring-1 ring-green-300 inline-block" /> Lowest price for that medicine</span>
                                    <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-purple-500 inline-block" /> Cheapest total</span>
                                    <span>OOS = Out of Stock</span>
                                </div>
                            </div>
                        );
                    })()}

                    {/* ── Empty State ───────────────────────────────────── */}
                    {!loadingExtract && !loadingRank && medicines.length === 0 && (
                        <div className="card min-h-56 flex flex-col items-center justify-center text-center">
                            <div className="w-16 h-16 bg-amber-50 rounded-3xl flex items-center justify-center mx-auto mb-4 border border-amber-100">
                                <Pill className="h-8 w-8 text-amber-300" />
                            </div>
                            <h3 className="font-bold text-slate-800">Ready to Find Medicines</h3>
                            <p className="text-slate-400 text-sm mt-2 max-w-xs">
                                Upload a prescription image and we'll automatically extract medicines
                                and find the nearest pharmacies around VIT, Bibewadi, Pune.
                            </p>
                            <div className="mt-4 grid grid-cols-2 gap-3 text-xs text-slate-500 max-w-xs w-full">
                                <div className="flex items-center gap-2 bg-teal-50 rounded-xl p-2.5 border border-teal-100">
                                    <Route className="h-3.5 w-3.5 text-teal-500 shrink-0" />
                                    <span>Shows <strong>nearest</strong> pharmacy</span>
                                </div>
                                <div className="flex items-center gap-2 bg-purple-50 rounded-xl p-2.5 border border-purple-100">
                                    <IndianRupee className="h-3.5 w-3.5 text-purple-500 shrink-0" />
                                    <span>Shows <strong>cheapest</strong> option</span>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Loading skeleton */}
                    {loadingRank && (
                        <div className="space-y-3 animate-pulse">
                            {[1, 2, 3].map(n => (
                                <div key={n} className="card !p-4 h-24 bg-slate-50" />
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
