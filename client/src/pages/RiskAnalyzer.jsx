import { useState } from 'react';
import { ShieldAlert, TrendingUp, Loader2, Info, AlertTriangle, CheckCircle, ChevronRight } from 'lucide-react';
import axios from 'axios';

const API_URL = 'http://localhost:5000/api';

const FIELDS = [
    { key: 'age', label: 'Age', unit: 'years', type: 'number', min: 1, max: 120, placeholder: '45', icon: '👤' },
    { key: 'glucose', label: 'Fasting Glucose', unit: 'mg/dL', type: 'number', min: 50, max: 400, placeholder: '110', icon: '🩸' },
    { key: 'bmi', label: 'BMI', unit: 'kg/m²', type: 'number', step: '0.1', min: 10, max: 60, placeholder: '24.5', icon: '⚖️' },
    { key: 'blood_pressure', label: 'Systolic BP', unit: 'mmHg', type: 'number', min: 60, max: 250, placeholder: '120', icon: '💓' },
    { key: 'cholesterol', label: 'Cholesterol', unit: 'mg/dL', type: 'number', min: 50, max: 500, placeholder: '180', icon: '🔬' },
];

const RISK_CONFIG = {
    Low: { color: '#10b981', bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-700', icon: CheckCircle, gradient: 'from-emerald-400 to-teal-500', label: 'Low Risk', tip: 'Your risk level is healthy. Continue with regular checkups.' },
    Moderate: { color: '#f59e0b', bg: 'bg-amber-50 border-amber-200', text: 'text-amber-700', icon: AlertTriangle, gradient: 'from-amber-400 to-orange-500', label: 'Moderate Risk', tip: 'Some lifestyle changes may reduce your risk significantly.' },
    High: { color: '#ef4444', bg: 'bg-rose-50 border-rose-200', text: 'text-rose-700', icon: AlertTriangle, gradient: 'from-rose-400 to-rose-600', label: 'High Risk', tip: 'Consult a doctor immediately for a thorough evaluation.' },
};

// Circular gauge
const RiskGauge = ({ probability, color }) => {
    const r = 52, c = 2 * Math.PI * r, fill = probability * c * 0.75;
    return (
        <div className="relative flex items-center justify-center">
            <svg width="140" height="140" viewBox="0 0 140 140">
                <circle cx="70" cy="70" r={r} fill="none" stroke="#f1f5f9" strokeWidth="10"
                    strokeDasharray={`${c * 0.75} ${c * 0.25}`} strokeDashoffset={c * 0.375}
                    strokeLinecap="round" transform="rotate(-135 70 70)" />
                <circle cx="70" cy="70" r={r} fill="none" stroke={color} strokeWidth="10"
                    strokeDasharray={`${fill} ${c}`} strokeDashoffset={c * 0.375}
                    strokeLinecap="round" transform="rotate(-135 70 70)"
                    style={{ transition: 'stroke-dasharray 1.5s cubic-bezier(.4,0,.2,1)' }} />
            </svg>
            <div className="absolute text-center">
                <p className="text-3xl font-bold text-slate-900">{Math.round(probability * 100)}%</p>
                <p className="text-xs text-slate-400 font-medium">Risk Score</p>
            </div>
        </div>
    );
};

// SHAP bar
const ShapBar = ({ feature, value, direction }) => {
    const isRisk = direction === 'risk';
    return (
        <div className="flex items-center gap-3 py-1.5">
            <div className="w-28 text-xs text-slate-600 font-medium shrink-0 truncate">{feature}</div>
            <div className="flex-1 progress-bar">
                <div className="progress-bar-fill"
                    style={{
                        width: `${Math.min(100, value * 300)}%`,
                        background: isRisk ? 'linear-gradient(90deg,#f87171,#ef4444)' : 'linear-gradient(90deg,#34d399,#10b981)'
                    }} />
            </div>
            <span className={`text-[10px] font-bold w-16 text-right shrink-0 ${isRisk ? 'text-rose-500' : 'text-teal-500'}`}>
                {isRisk ? '▲ Risk' : '▼ Safe'}
            </span>
        </div>
    );
};

export const RiskAnalyzer = () => {
    const [form, setForm] = useState({ age: '', glucose: '', bmi: '', blood_pressure: '', cholesterol: '', family_history: false });
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(null);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setResult(null);
        try {
            const token = localStorage.getItem('token');
            const payload = { ...form, age: +form.age, glucose: +form.glucose, bmi: +form.bmi, blood_pressure: +form.blood_pressure, cholesterol: +form.cholesterol || undefined };
            const { data } = await axios.post(`${API_URL}/ai/risk`, payload, { headers: { Authorization: `Bearer ${token}` } });
            setResult(data);
        } catch (_) {
            setResult({ error: true });
        } finally {
            setLoading(false);
        }
    };

    const cfg = result?.risk_level ? RISK_CONFIG[result.risk_level] || RISK_CONFIG.Moderate : null;

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Header */}
            <div>
                <div className="flex items-center gap-3 mb-1">
                    <div className="p-2.5 bg-gradient-to-br from-rose-400 to-rose-600 rounded-xl shadow-sm shadow-rose-200">
                        <ShieldAlert className="h-5 w-5 text-white" />
                    </div>
                    <h1 className="section-title">Risk Analyzer</h1>
                </div>
                <p className="section-sub ml-14">AI-powered disease risk prediction using your health vitals</p>
            </div>

            <div className="grid lg:grid-cols-5 gap-6">
                {/* Form */}
                <div className="lg:col-span-2">
                    <div className="card">
                        <h2 className="font-bold text-slate-800 mb-4">Enter Health Parameters</h2>
                        <form onSubmit={handleSubmit} className="space-y-4">
                            {FIELDS.map(f => (
                                <div key={f.key}>
                                    <label className="label">{f.icon} {f.label}</label>
                                    <div className="relative">
                                        <input
                                            type={f.type}
                                            min={f.min} max={f.max} step={f.step}
                                            placeholder={f.placeholder}
                                            value={form[f.key]}
                                            onChange={e => setForm(p => ({ ...p, [f.key]: e.target.value }))}
                                            className="input-field pr-16"
                                            required
                                        />
                                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-medium">{f.unit}</span>
                                    </div>
                                </div>
                            ))}

                            {/* Family history toggle */}
                            <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                                <div>
                                    <p className="text-sm font-semibold text-slate-700">Family History of Diabetes</p>
                                    <p className="text-xs text-slate-400">Parent or sibling with condition?</p>
                                </div>
                                <button type="button" onClick={() => setForm(p => ({ ...p, family_history: !p.family_history }))}
                                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors duration-200 focus:outline-none ${form.family_history ? 'bg-teal-500' : 'bg-slate-200'}`}>
                                    <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200 mt-0.5 ${form.family_history ? 'translate-x-5' : 'translate-x-0.5'}`} />
                                </button>
                            </div>

                            <button type="submit" disabled={loading || !form.age || !form.glucose || !form.bmi || !form.blood_pressure}
                                className="w-full py-3 bg-gradient-to-r from-rose-500 to-rose-600 text-white font-bold rounded-xl flex items-center justify-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-50 shadow-sm">
                                {loading ? <><Loader2 className="h-4.5 w-4.5 animate-spin" /> Analyzing...</> : <><TrendingUp className="h-4.5 w-4.5" /> Analyze Risk</>}
                            </button>
                        </form>
                    </div>
                </div>

                {/* Results */}
                <div className="lg:col-span-3 space-y-4">
                    {!result && !loading && (
                        <div className="card min-h-64 flex flex-col items-center justify-center text-center">
                            <div className="w-20 h-20 bg-rose-50 rounded-3xl flex items-center justify-center mx-auto mb-4 border border-rose-100">
                                <ShieldAlert className="h-9 w-9 text-rose-300" />
                            </div>
                            <h3 className="font-bold text-slate-800">No Analysis Yet</h3>
                            <p className="text-slate-400 text-sm mt-2 max-w-64">Fill in your health parameters on the left and click Analyze Risk.</p>
                        </div>
                    )}

                    {loading && (
                        <div className="card min-h-64 flex flex-col items-center justify-center gap-4">
                            <div className="relative w-16 h-16">
                                <div className="absolute inset-0 rounded-full border-4 border-rose-100" />
                                <div className="absolute inset-0 rounded-full border-4 border-rose-500 border-t-transparent animate-spin" />
                            </div>
                            <p className="font-bold text-slate-800">Running Risk Model...</p>
                            <p className="text-slate-400 text-sm">Processing your health parameters through our AI model</p>
                        </div>
                    )}

                    {result && !result.error && cfg && (
                        <div className="space-y-4 animate-slide-up">
                            {/* Risk score card */}
                            <div className={`card border ${cfg.bg} ${cfg.text}`}>
                                <div className="flex flex-col sm:flex-row items-center gap-6">
                                    <RiskGauge probability={parseFloat(result.probability)} color={cfg.color} />
                                    <div className="flex-1 text-center sm:text-left">
                                        <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/60 border ${cfg.bg.split(' ')[1]} mb-3`}>
                                            <cfg.icon className="h-4 w-4" />
                                            <span className="font-bold text-sm">{cfg.label}</span>
                                        </div>
                                        <p className="text-sm text-slate-600 mb-4">{cfg.tip}</p>
                                        <div className="flex gap-2 justify-center sm:justify-start">
                                            <span className="badge bg-white/60 border border-current text-xs">Diabetes Focus</span>
                                            <span className="badge bg-white/60 border border-current text-xs">AI Model v2.1</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* SHAP Feature Importance */}
                            {result.shap_values?.length > 0 && (
                                <div className="card">
                                    <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
                                        <span className="w-1 h-4 bg-rose-500 rounded-full inline-block" />
                                        AI Feature Importance (SHAP Values)
                                    </h3>
                                    <div className="space-y-1">
                                        {result.shap_values.map((sv, i) => (
                                            <ShapBar key={i} feature={sv.feature} value={sv.value} direction={sv.direction} />
                                        ))}
                                    </div>
                                    <p className="text-xs text-slate-400 mt-3 italic flex items-center gap-1.5">
                                        <Info className="h-3.5 w-3.5" /> Bar length indicates how much each factor influences your risk.
                                    </p>
                                </div>
                            )}

                            {/* Recommendations */}
                            {result.recommendations?.length > 0 && (
                                <div className="card">
                                    <h3 className="font-bold text-slate-800 mb-3 flex items-center gap-2">
                                        <span className="w-1 h-4 bg-blue-500 rounded-full inline-block" />
                                        Personalized Recommendations
                                    </h3>
                                    <ul className="space-y-2">
                                        {result.recommendations.map((r, i) => (
                                            <li key={i} className="flex items-start gap-3 p-3 bg-blue-50 rounded-xl border border-blue-100">
                                                <span className="w-6 h-6 bg-blue-500 text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0">{i + 1}</span>
                                                <p className="text-sm text-slate-700">{r}</p>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
