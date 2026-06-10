import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../utils/axiosInstance';
import {
    Activity, Salad, Droplets, Dumbbell, CalendarDays,
    HeartPulse, Download, Loader2, Utensils, Zap, Droplet,
    Leaf, AlertTriangle, X
} from 'lucide-react';

const API_URL = '/api/ai';

export const DietExercisePlanner = () => {
    const { user } = useAuth();
    const [isLoading, setIsLoading] = useState(false);
    const [isScanning, setIsScanning] = useState(false);
    const [planData, setPlanData] = useState(null);
    const [biomarkers, setBiomarkers] = useState(null);
    const [uploadMessage, setUploadMessage] = useState('');
    const [ocrDebug, setOcrDebug] = useState(null);
    const [error, setError] = useState('');
    const [activeMealTab, setActiveMealTab] = useState('breakfast');

    // MOCK initial water tracking
    const [waterGlasses, setWaterGlasses] = useState(Array(8).fill(false));

    const [formData, setFormData] = useState({
        name: user?.name || '',
        age: 30,
        gender: 'male',
        weight_kg: 70,
        height_cm: 175,
        activity_level: 'moderate',
        health_goals: [],
        diet_type: 'vegetarian',
        medical_conditions: [],
        allergies: ''
    });

    const goalsOpts = ['Weight Loss', 'Muscle Gain', 'Heart Health', 'Manage Diabetes', 'General Fitness'];
    const conditionsOpts = ['Diabetes', 'Hypertension', 'PCOD', 'Thyroid', 'Lactose Intolerant', 'Gluten Free'];

    const handleGoalToggle = (goal) => {
        setFormData(prev => ({
            ...prev,
            health_goals: prev.health_goals.includes(goal)
                ? prev.health_goals.filter(g => g !== goal)
                : [...prev.health_goals, goal]
        }));
    };

    const handleConditionToggle = (cond) => {
        setFormData(prev => ({
            ...prev,
            medical_conditions: prev.medical_conditions.includes(cond)
                ? prev.medical_conditions.filter(c => c !== cond)
                : [...prev.medical_conditions, cond]
        }));
    };

    const toggleWater = (index) => {
        const newArr = [...waterGlasses];
        newArr[index] = !newArr[index];
        setWaterGlasses(newArr);
    };

    const handleFileUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        setIsScanning(true);
        setError('');
        setPlanData(null);
        setBiomarkers(null);
        setUploadMessage('');
        setOcrDebug(null);

        try {
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = async () => {
                try {
                    const base64 = reader.result;
                    const { data } = await api.post(`${API_URL}/diet/analyze-blood`, {
                        imageBase64: base64,
                        fileName: file.name,
                        gender: formData.gender,
                    });
                    const extractedBiomarkers = data.biomarkers?.length ? data.biomarkers : null;
                    setOcrDebug({
                        method: data.ocr_method || 'unknown',
                        matchedCount: data.matched_feature_count ?? 0,
                        rawTextPreview: (data.raw_text || '').slice(0, 600),
                        ocrError: data.ocr_error || '',
                    });
                    setBiomarkers(extractedBiomarkers);
                    if (extractedBiomarkers) {
                        setUploadMessage('✅ Extraction completed successfully');
                    } else {
                        setUploadMessage('⚠️ No biomarkers found in the report. Please try a clearer image.');
                    }
                } catch (err) {
                    console.error("Failed to parse blood report", err);
                    setUploadMessage('❌ Failed to extract data. Please try again.');
                } finally {
                    setIsScanning(false);
                }
            };
            reader.onerror = () => {
                console.error("Failed to read file");
                setUploadMessage('❌ Failed to read file. Please try again.');
                setOcrDebug(null);
                setIsScanning(false);
            };
        } catch (err) {
            console.error("Failed to parse blood report", err);
            setUploadMessage('❌ Failed to extract data. Please try again.');
            setOcrDebug(null);
            setIsScanning(false);
        }

        // Reset file input so the same file can be re-uploaded
        e.target.value = '';
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');

        if (formData.health_goals.length === 0) {
            setError('Please select at least one health goal!');
            setIsLoading(false);
            return;
        }

        try {
            // Include patient ID if user is logged in
            const payload = { ...formData, patient_id: user?._id || 'guest', biomarkers: biomarkers || [] };
            const { data } = await api.post(`${API_URL}/diet/generate`, payload);
            setPlanData(data);
        } catch (err) {
            console.error(err);
            setError('Failed to generate plan. Please try again.');
        } finally {
            setIsLoading(false);
        }
    };

    const generatePDF = async () => {
        if (!planData) return;

        try {
            // Fetch the PDF stream from our backend which uses ReportLab
            const response = await api.post(`${API_URL}/diet/generate-pdf`, planData, {
                responseType: 'blob'
            });

            // Create a blob URL and trigger the download
            const blob = new Blob([response.data], { type: 'application/pdf' });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;

            const safeName = (formData.name || 'Patient').replace(/\s+/g, '_');
            const safeDate = new Date().toLocaleDateString('en-IN').replace(/\//g, '-');
            a.download = `MediSense_Report_${safeName}_${safeDate}.pdf`;

            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
        } catch (err) {
            console.error('Generate PDF Error:', err);
            alert('Failed to generate PDF report from server. Please try again.');
        }
    };

    return (
        <div className="space-y-6 animate-fade-in relative z-10 pb-20">
            {/* Header */}
            <div>
                <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-gradient-to-br from-teal-400 to-teal-600 rounded-xl shadow-sm shadow-teal-200">
                            <Activity className="h-5 w-5 text-white" />
                        </div>
                        <h1 className="section-title">Diet & Exercise Planner</h1>
                    </div>
                </div>
                <p className="section-sub ml-14">Generate hyper-personalized diet & exercise plans powered by MediSense AI</p>
            </div>

            <div className="flex flex-col gap-8 max-w-5xl mx-auto w-full">
                {/* TOP PANEL: Input Form */}
                <div className="w-full space-y-5">
                    <div className="card">
                        <div className="flex items-center gap-3 mb-6">
                            <div className="w-10 h-10 bg-teal-50 text-teal-600 rounded-xl flex items-center justify-center">
                                <Salad className="h-5 w-5" />
                            </div>
                            <div>
                                <h2 className="font-bold text-slate-800 text-sm">Planner Setup</h2>
                                <p className="text-xs text-slate-500">Personalize your journey</p>
                            </div>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-5">
                            {/* Basic Info */}
                            <div className="space-y-3">
                                <div>
                                    <label className="text-xs font-semibold text-slate-500 uppercase">Full Name</label>
                                    <input
                                        type="text" required
                                        className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-slate-800 text-sm focus:border-teal-400 focus:ring-2 focus:ring-teal-100 outline-none transition-all"
                                        value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })}
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-xs font-semibold text-slate-500 uppercase">Age</label>
                                        <input
                                            type="number" required min={15} max={100}
                                            className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-slate-800 text-sm focus:border-teal-400 focus:ring-2 focus:ring-teal-100 outline-none transition-all"
                                            value={formData.age} onChange={e => setFormData({ ...formData, age: Number(e.target.value) })}
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs font-semibold text-slate-500 uppercase">Gender</label>
                                        <select
                                            className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-slate-800 text-sm focus:border-teal-400 focus:ring-2 focus:ring-teal-100 outline-none transition-all appearance-none"
                                            value={formData.gender} onChange={e => setFormData({ ...formData, gender: e.target.value })}
                                        >
                                            <option value="male">Male</option>
                                            <option value="female">Female</option>
                                            <option value="other">Other</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-xs font-semibold text-slate-500 uppercase">Weight (kg)</label>
                                        <input
                                            type="number" required min={30} max={250} step={0.1}
                                            className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-slate-800 text-sm focus:border-teal-400 focus:ring-2 focus:ring-teal-100 outline-none transition-all"
                                            value={formData.weight_kg} onChange={e => setFormData({ ...formData, weight_kg: Number(e.target.value) })}
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs font-semibold text-slate-500 uppercase">Height (cm)</label>
                                        <input
                                            type="number" required min={100} max={250}
                                            className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-slate-800 text-sm focus:border-teal-400 focus:ring-2 focus:ring-teal-100 outline-none transition-all"
                                            value={formData.height_cm} onChange={e => setFormData({ ...formData, height_cm: Number(e.target.value) })}
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="w-full h-px bg-slate-200" />

                            {/* Preferences & Goals */}
                            <div>
                                <label className="text-xs font-semibold text-slate-500 uppercase mb-2 block">Health Goals</label>
                                <div className="flex flex-wrap gap-2">
                                    {goalsOpts.map(g => (
                                        <button
                                            key={g} type="button" onClick={() => handleGoalToggle(g)}
                                            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all ${formData.health_goals.includes(g)
                                                ? 'bg-teal-50 border-teal-400 text-teal-700 shadow-sm'
                                                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                                                }`}
                                        >
                                            {g}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <label className="text-xs font-semibold text-slate-500 uppercase mb-2 block">Diet Type</label>
                                <div className="grid grid-cols-3 gap-2 bg-slate-50 p-1.5 rounded-xl border border-slate-200">
                                    {['Vegetarian', 'Non-Veg', 'Vegan'].map(type => (
                                        <button
                                            key={type} type="button" onClick={() => setFormData({ ...formData, diet_type: type.toLowerCase() })}
                                            className={`py-2 rounded-lg text-xs font-semibold transition-all ${formData.diet_type === type.toLowerCase()
                                                ? 'bg-white text-teal-700 shadow-sm border border-slate-200/50'
                                                : 'text-slate-500 hover:text-slate-700'
                                                }`}
                                        >
                                            {type}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <label className="text-xs font-semibold text-slate-500 uppercase mb-2 block">Medical Conditions</label>
                                <div className="flex flex-wrap gap-2">
                                    {conditionsOpts.map(c => (
                                        <button
                                            key={c} type="button" onClick={() => handleConditionToggle(c)}
                                            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all ${formData.medical_conditions.includes(c)
                                                ? 'bg-rose-50 border-rose-300 text-rose-700 shadow-sm'
                                                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                                                }`}
                                        >
                                            {c}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <label className="text-xs font-semibold text-slate-500 uppercase mb-1 block">Allergies</label>
                                <input
                                    type="text" placeholder="e.g. Peanuts, Shellfish (Optional)"
                                    className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-slate-800 text-sm focus:border-teal-400 focus:ring-2 focus:ring-teal-100 outline-none transition-all"
                                    value={formData.allergies} onChange={e => setFormData({ ...formData, allergies: e.target.value })}
                                />
                            </div>

                            {/* SMART BLOOD REPORT UPLOAD */}
                            <div className="pt-2 border-t border-slate-200">
                                <label className="text-xs font-bold text-teal-700 uppercase mb-2 block flex items-center gap-2">
                                    <Droplet className="h-4 w-4" /> Blood Report OCR for Diet & Exercise
                                </label>
                                <div className={`border-2 border-dashed rounded-xl p-4 text-center transition-colors relative ${isScanning ? 'border-teal-400 bg-teal-50/80' : 'border-teal-200 bg-teal-50/50 hover:bg-teal-50'}`}>
                                    <input
                                        type="file" accept="image/*,.pdf"
                                        onChange={handleFileUpload}
                                        disabled={isScanning}
                                        className={`absolute inset-0 w-full h-full opacity-0 ${isScanning ? 'pointer-events-none cursor-not-allowed' : 'cursor-pointer'}`}
                                    />
                                    {isScanning ? (
                                        <div className="flex flex-col items-center gap-3 text-teal-600 py-2">
                                            <div className="relative">
                                                <div className="w-12 h-12 rounded-full border-4 border-teal-100" />
                                                <div className="absolute inset-0 w-12 h-12 rounded-full border-4 border-teal-500 border-t-transparent animate-spin" />
                                            </div>
                                            <div className="text-center">
                                                <span className="text-sm font-bold block">Extracting report...</span>
                                                <span className="text-[11px] text-teal-500 mt-1 block">Please wait while OCR processes your document</span>
                                            </div>
                                        </div>
                                    ) : biomarkers ? (
                                        <div className="flex flex-col items-center gap-2 text-teal-700">
                                            <div className="w-10 h-10 bg-teal-100 rounded-full flex items-center justify-center text-teal-600 mb-1">
                                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>
                                            </div>
                                            <span className="text-sm font-bold">Report Analyzed</span>
                                            <span className="text-xs text-teal-600/80">Click to replace file</span>
                                        </div>
                                    ) : (
                                        <div className="flex flex-col items-center gap-2 text-slate-500">
                                            <div className="w-10 h-10 bg-white border border-slate-200 rounded-full flex items-center justify-center text-slate-400 mb-1 shadow-sm">
                                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path></svg>
                                            </div>
                                            <span className="text-sm font-bold text-slate-700">Upload Lab Report</span>
                                            <span className="text-xs">PDF, JPG, PNG up to 5MB</span>
                                        </div>
                                    )}
                                </div>
                                {uploadMessage && (
                                    <p className={`mt-2 text-sm font-semibold px-3 py-2 rounded-lg border ${
                                        uploadMessage.startsWith('✅') ? 'text-emerald-700 bg-emerald-50 border-emerald-200' :
                                        uploadMessage.startsWith('⚠️') ? 'text-amber-700 bg-amber-50 border-amber-200' :
                                        'text-rose-700 bg-rose-50 border-rose-200'
                                    }`}>
                                        {uploadMessage}
                                    </p>
                                )}

                                {ocrDebug && !biomarkers && (
                                    <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-left animate-fade-in">
                                        <div className="flex items-center justify-between gap-3 flex-wrap">
                                            <p className="text-xs font-bold uppercase tracking-wider text-amber-800">OCR Diagnostics</p>
                                            <span className="text-[11px] font-semibold text-amber-700">
                                                Method: {ocrDebug.method} | Matches: {ocrDebug.matchedCount}
                                            </span>
                                        </div>
                                        {ocrDebug.ocrError && (
                                            <p className="mt-2 text-xs text-rose-700">{ocrDebug.ocrError}</p>
                                        )}
                                        <p className="mt-2 text-xs text-amber-800">
                                            OCR captured text, but no supported biomarker-value pair could be confirmed from it yet.
                                        </p>
                                        {ocrDebug.rawTextPreview && (
                                            <pre className="mt-3 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg border border-amber-100 bg-white/80 p-3 text-[11px] leading-relaxed text-slate-700">
                                                {ocrDebug.rawTextPreview}
                                            </pre>
                                        )}
                                    </div>
                                )}

                                {/* BIOMARKER RESULTS TABLE */}
                                {biomarkers && (
                                    <div className="mt-4 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm animate-fade-in">
                                        <div className="bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600 border-b border-slate-200">
                                            Model-Ready Biomarkers
                                        </div>
                                        <div className="px-3 py-2 text-[11px] text-slate-500 border-b border-slate-100 bg-white">
                                            Only biomarkers used by the trained diet and exercise models are kept from the OCR result.
                                        </div>
                                        <div className="divide-y divide-slate-100">
                                            {biomarkers.map((b, i) => (
                                                <div key={i} className="flex items-center justify-between p-3">
                                                    <div>
                                                        <p className="text-xs font-bold text-slate-800">{b.name}</p>
                                                        <p className="text-[10px] text-slate-500">Normal: {b.normal_range}</p>
                                                    </div>
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-sm font-black text-slate-700">{b.value}</span>
                                                        <span className={`text-[10px] px-2 py-1 rounded font-bold uppercase tracking-wider ${b.status === 'Deficient' || b.status === 'High' ? 'bg-rose-100 text-rose-700' :
                                                            b.status?.startsWith('Borderline') ? 'bg-amber-100 text-amber-700' :
                                                                'bg-emerald-100 text-emerald-700'
                                                            }`}>
                                                            {b.status}
                                                        </span>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                            </div>

                            <div className="pt-2">
                                <button
                                    type="submit" disabled={isLoading}
                                    className="w-full py-3 bg-gradient-to-r from-teal-500 to-teal-600 text-white font-bold rounded-xl flex items-center justify-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-50 shadow-sm hover:shadow-teal-200 hover:shadow-md"
                                >
                                    {isLoading ? <><Loader2 className="h-4.5 w-4.5 animate-spin" /> Analyzing Biometrics...</> : <><Zap className="h-4.5 w-4.5" /> Generate My Plan</>}
                                </button>
                            </div>

                            {error && <p className="text-rose-600 text-sm py-2 px-3 bg-rose-50 rounded-lg border border-rose-200">{error}</p>}
                        </form>
                    </div>
                </div>

                {/* BOTTOM PANEL: Results */}
                <div className="w-full">
                    {!planData && !isLoading && (
                        <div className="card h-full min-h-64 flex flex-col items-center justify-center text-center">
                            <div className="w-20 h-20 bg-slate-50 border border-slate-200 rounded-3xl flex items-center justify-center mx-auto mb-4">
                                <Salad className="h-9 w-9 text-slate-300 animate-pulse-slow" />
                            </div>
                            <h3 className="font-bold text-slate-800">Your Wellness Canvas</h3>
                            <p className="text-slate-400 text-sm mt-2 max-w-sm">Enter your physical metrics and goals on the left to generate your hyper-personalized diet & exercise plan powered by MediSense AI.</p>
                        </div>
                    )}

                    {isLoading && (
                        <div className="card h-full min-h-64 flex flex-col items-center justify-center gap-4">
                            <div className="relative">
                                <div className="w-16 h-16 rounded-full border-4 border-teal-100" />
                                <div className="absolute inset-0 w-16 h-16 rounded-full border-4 border-teal-500 border-t-transparent animate-spin" />
                            </div>
                            <div className="text-center">
                                <p className="font-bold text-slate-800">Analyzing with AI...</p>
                                <p className="text-slate-400 text-sm mt-1">Generating personalized meal and exercise plan</p>
                            </div>
                            <div className="w-48 progress-bar">
                                <div className="progress-bar-fill bg-teal-500 animate-pulse" style={{ width: '70%' }} />
                            </div>
                        </div>
                    )}

                    {planData && (
                        <div className="space-y-6 animate-fade-in">

                            {/* 1. Body Analysis */}
                            <div className="card">
                                <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
                                    <Activity className="h-5 w-5 text-teal-600" />
                                    <span>Body Analysis</span>
                                </h3>

                                {/* CORRECTION LOGS ALERT */}
                                {planData.correction_logs && planData.correction_logs.length > 0 && (
                                    <div className="mb-6 bg-teal-50 border border-teal-200 rounded-xl p-4 shadow-sm relative overflow-hidden">
                                        <div className="absolute top-0 right-0 w-32 h-32 bg-teal-100 rounded-full blur-2xl opacity-50" />
                                        <div className="flex items-center gap-2 mb-3 relative z-10">
                                            <div className="w-6 h-6 rounded-full bg-teal-600 text-white flex items-center justify-center">
                                                <Zap className="h-3.5 w-3.5" />
                                            </div>
                                            <h4 className="font-bold text-teal-900 text-sm">AI Diet Corrections Applied</h4>
                                        </div>
                                        <ul className="space-y-2 relative z-10">
                                            {planData.correction_logs.map((log, lIdx) => (
                                                <li key={lIdx} className="text-xs text-teal-800 font-medium flex items-start gap-2 bg-white/50 p-2 rounded-lg border border-teal-100/50">
                                                    <span className="text-teal-500 mt-0.5">•</span>
                                                    {log}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                )}

                                <div className="grid grid-cols-3 gap-4">
                                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col items-center justify-center text-center">
                                        <p className="text-xs text-slate-500 uppercase font-semibold mb-1 tracking-wider">BMI</p>
                                        <p className="text-3xl font-black text-slate-800">{planData.body_stats.bmi}</p>
                                        <div className={`mt-2 px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${planData.body_stats.bmi < 18.5 ? 'bg-blue-100 text-blue-700' :
                                            planData.body_stats.bmi < 25 ? 'bg-teal-100 text-teal-700' :
                                                planData.body_stats.bmi < 30 ? 'bg-amber-100 text-amber-700' :
                                                    'bg-rose-100 text-rose-700'
                                            }`}>
                                            {planData.body_stats.bmi < 18.5 ? 'Underweight' : planData.body_stats.bmi < 25 ? 'Healthy' : planData.body_stats.bmi < 30 ? 'Overweight' : 'Obese'}
                                        </div>
                                    </div>
                                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col items-center justify-center text-center">
                                        <p className="text-xs text-slate-500 uppercase font-semibold mb-1 tracking-wider">TDEE</p>
                                        <p className="text-3xl font-black text-slate-800">{planData.body_stats.tdee}</p>
                                        <p className="text-[10px] text-slate-400 mt-1 uppercase font-medium">Maintenance Kcal</p>
                                    </div>
                                    <div className="p-4 bg-teal-50 rounded-xl border border-teal-200 flex flex-col items-center justify-center text-center relative overflow-hidden group">
                                        <div className="absolute inset-0 bg-teal-100/30 group-hover:bg-teal-100/60 transition-colors" />
                                        <p className="text-xs text-teal-600 uppercase font-bold mb-1 tracking-wider">Target</p>
                                        <p className="text-3xl font-black text-teal-800 relative z-10">{planData.body_stats.target_calories}</p>
                                        <p className="text-[10px] text-teal-600 mt-1 uppercase font-semibold relative z-10">Daily Kcal</p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4 mt-4">
                                    {/* Macros */}
                                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                                        <p className="text-xs text-slate-500 uppercase font-semibold mb-4 tracking-wider">Daily Macros</p>
                                        <div className="flex justify-between px-2">
                                            <div className="flex flex-col items-center">
                                                <div className="w-12 h-12 rounded-full border-4 border-rose-400 flex items-center justify-center mb-2 bg-white">
                                                    <span className="text-xs font-bold text-slate-800">{planData.body_stats.macros.protein}g</span>
                                                </div>
                                                <span className="text-[10px] text-slate-500 font-medium uppercase">Protein</span>
                                            </div>
                                            <div className="flex flex-col items-center">
                                                <div className="w-12 h-12 rounded-full border-4 border-amber-400 flex items-center justify-center mb-2 bg-white shadow-sm">
                                                    <span className="text-xs font-bold text-slate-800">{planData.body_stats.macros.carbs}g</span>
                                                </div>
                                                <span className="text-[10px] text-slate-500 font-medium uppercase">Carbs</span>
                                            </div>
                                            <div className="flex flex-col items-center">
                                                <div className="w-12 h-12 rounded-full border-4 border-teal-400 flex items-center justify-center mb-2 bg-white shadow-sm">
                                                    <span className="text-xs font-bold text-slate-800">{planData.body_stats.macros.fats}g</span>
                                                </div>
                                                <span className="text-[10px] text-slate-500 font-medium uppercase">Fats</span>
                                            </div>
                                        </div>
                                    </div>
                                    {/* Water Tracker */}
                                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                                        <div className="flex items-center gap-2 mb-3">
                                            <Droplets className="h-4 w-4 text-blue-500" />
                                            <p className="text-xs text-slate-500 uppercase font-semibold tracking-wider">Water Tracker (8 Glasses)</p>
                                        </div>
                                        <div className="flex flex-wrap gap-2 mt-2">
                                            {waterGlasses.map((isFilled, idx) => (
                                                <button
                                                    key={idx} onClick={() => toggleWater(idx)}
                                                    className={`w-7 h-9 rounded-md flex items-center justify-center transition-all ${isFilled
                                                        ? 'bg-blue-500 text-white shadow-sm'
                                                        : 'bg-white border border-slate-200 text-blue-300 hover:border-blue-300'
                                                        }`}
                                                >
                                                    <Droplet className="h-4 w-4 fill-current" />
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* ML Model Recommendations (Ingredients) */}
                            <div className="grid md:grid-cols-2 gap-6 w-full mt-8">
                                {/* Foods to ADD */}
                                <div className="card shadow-sm border border-emerald-100 bg-emerald-50/30">
                                    <div className="flex items-center gap-3 mb-4">
                                        <div className="w-10 h-10 bg-emerald-100 text-emerald-600 rounded-xl flex items-center justify-center">
                                            <Leaf className="h-5 w-5" />
                                        </div>
                                        <div>
                                            <h3 className="font-bold text-slate-800">AI Ingredients to Add</h3>
                                            <p className="text-sm text-slate-500">
                                                {planData.diet_model_source === 'diet_model' ? 'Predicted by Diet Model' : 'Goal-based fallback suggestions'}
                                            </p>
                                        </div>
                                    </div>
                                    {planData.recommended_foods?.length > 0 ? (
                                        <div className="flex flex-wrap gap-2">
                                            {planData.recommended_foods.map((item, idx) => (
                                                <span key={idx} className="px-3 py-1.5 bg-emerald-100 text-emerald-700 rounded-lg text-sm font-medium border border-emerald-200">
                                                    {item.food} {item.fixes && <span className="opacity-75 font-normal text-xs ml-1">({item.fixes})</span>}
                                                </span>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="text-sm text-slate-500 italic">No specific additions recommended.</p>
                                    )}
                                </div>

                                {/* Foods to AVOID */}
                                <div className="card shadow-sm border border-rose-100 bg-rose-50/30">
                                    <div className="flex items-center gap-3 mb-4">
                                        <div className="w-10 h-10 bg-rose-100 text-rose-600 rounded-xl flex items-center justify-center">
                                            <AlertTriangle className="h-5 w-5" />
                                        </div>
                                        <div>
                                            <h3 className="font-bold text-slate-800">Strictly Avoid</h3>
                                            <p className="text-sm text-slate-500">To reach health goals faster</p>
                                        </div>
                                    </div>
                                    {planData.foods_to_avoid?.length > 0 ? (
                                        <ul className="space-y-2">
                                            {planData.foods_to_avoid.map((item, idx) => (
                                                <li key={idx} className="flex items-start gap-2 text-sm text-rose-700">
                                                    <X className="h-4 w-4 mt-0.5 flex-shrink-0" />
                                                    <span>{item}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    ) : (
                                        <p className="text-sm text-slate-500 italic">No specific restrictions.</p>
                                    )}
                                </div>
                            </div>

                            {/* 2. Personalized Meal Plan */}
                            <div className="card">
                                <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
                                    <span className="w-1 h-4 bg-teal-500 rounded-full inline-block" />
                                    AI Meal Plan
                                </h3>

                                <div className="flex gap-2 border-b border-slate-200 pb-4 mb-4">
                                    {['breakfast', 'lunch', 'snack', 'dinner'].map(tab => (
                                        <button
                                            key={tab}
                                            onClick={() => setActiveMealTab(tab)}
                                            className={`px-4 py-2 text-sm font-semibold rounded-lg capitalize transition-all ${activeMealTab === tab
                                                ? 'bg-teal-50 text-teal-700 border border-teal-200'
                                                : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
                                                }`}
                                        >
                                            {tab}
                                        </button>
                                    ))}
                                </div>

                                <div className="space-y-3">
                                    {planData.meal_plan[activeMealTab]?.map((meal, idx) => (
                                        <div key={idx} className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex gap-4 items-center group hover:border-teal-300 transition-colors">
                                            <div className="w-12 h-12 bg-white border border-slate-100 rounded-xl flex items-center justify-center text-2xl shadow-sm shrink-0">
                                                {meal.emoji}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center justify-between mb-1">
                                                    <h4 className="text-slate-800 font-bold truncate">{meal.name}</h4>
                                                    <span className="text-xs font-black text-teal-700 bg-teal-100 px-2 py-0.5 rounded-md">{meal.kcal} kcal</span>
                                                </div>
                                                <p className="text-xs text-slate-600 mb-2 truncate">{meal.ingredients}</p>
                                                <div className="flex gap-2">
                                                    {meal.tags?.map(tag => (
                                                        <span key={tag} className="text-[9px] font-bold tracking-wider uppercase px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-500">
                                                            {tag}
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                    {!planData.meal_plan[activeMealTab] && <p className="text-slate-400 text-sm italic">No meals configured.</p>}
                                </div>
                            </div>

                            {/* 3. Exercise Program & 4. Schedule */}
                            <div className="grid grid-cols-2 gap-6">
                                {/* Exercises */}
                                <div className="card flex flex-col">
                                    <div className="flex items-center justify-between gap-3 mb-4 shrink-0">
                                        <h3 className="font-bold text-slate-800 flex items-center gap-2">
                                            <span className="w-1 h-4 bg-amber-500 rounded-full inline-block" />
                                            Movement Plan
                                        </h3>
                                        <span className="text-[10px] px-2 py-1 rounded-full border border-amber-200 bg-amber-50 text-amber-700 font-bold uppercase">
                                            {planData.exercise_model_source === 'exercise_model' ? 'Exercise Model' : 'Rule Fallback'}
                                        </span>
                                    </div>
                                    <div className="space-y-4 overflow-y-auto pr-2 custom-scrollbar flex-1">
                                        {planData.exercises.map((ex, idx) => (
                                            <div key={idx} className="p-4 bg-slate-50 border border-slate-200 rounded-xl relative overflow-hidden group">
                                                <div className="flex items-start justify-between mb-2 relative z-10">
                                                    <div>
                                                        <h4 className="text-sm font-bold text-slate-800">{ex.name}</h4>
                                                        <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">{ex.type} • {ex.duration}</p>
                                                    </div>
                                                    <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${ex.difficulty === 'beginner' ? 'bg-emerald-100 text-emerald-700' :
                                                        ex.difficulty === 'intermediate' ? 'bg-amber-100 text-amber-700' :
                                                            'bg-rose-100 text-rose-700'
                                                        }`}>
                                                        {ex.difficulty}
                                                    </span>
                                                </div>
                                                <div className="text-xs text-slate-600 mt-3 space-y-1 relative z-10">
                                                    {ex.steps?.map((step, sIdx) => (
                                                        <p key={sIdx}><span className="text-slate-400 font-medium mr-1">{sIdx + 1}.</span>{step}</p>
                                                    ))}
                                                </div>
                                                <a
                                                    href={`https://www.youtube.com/results?search_query=${encodeURIComponent(ex.video)}`}
                                                    target="_blank" rel="noopener noreferrer"
                                                    className="mt-4 block text-center w-full py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold rounded-lg border border-rose-200 transition-colors relative z-10"
                                                >
                                                    Watch Tutorial
                                                </a>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Schedule */}
                                <div className="card flex flex-col">
                                    <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2 shrink-0">
                                        <span className="w-1 h-4 bg-indigo-500 rounded-full inline-block" />
                                        Weekly Split
                                    </h3>
                                    <div className="space-y-2 flex-1">
                                        {planData.weekly_schedule.map((day, idx) => {
                                            const now = new Date().getDay();
                                            const isToday = (idx + 1) % 7 === now; // Hacky Mon-Sun alignment
                                            return (
                                                <div key={idx} className={`flex items-center justify-between p-3 rounded-xl border ${isToday
                                                    ? 'bg-indigo-50 border-indigo-200 shadow-sm'
                                                    : 'bg-white border-slate-200'
                                                    }`}>
                                                    <div className="flex items-center gap-3">
                                                        <span className={`w-8 text-xs font-bold uppercase ${isToday ? 'text-indigo-600' : 'text-slate-500'}`}>
                                                            {day.day.substring(0, 3)}
                                                        </span>
                                                        <span className={`text-sm ${isToday ? 'text-slate-800 font-semibold' : 'text-slate-600'}`}>
                                                            {day.focus}
                                                        </span>
                                                    </div>
                                                    {isToday && <div className="text-[10px] font-bold text-indigo-500 uppercase px-2 py-0.5 bg-indigo-100 rounded">Today</div>}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>

                            {/* 5. Wellness Tips */}
                            <div className="card !bg-teal-50 border-teal-200 relative overflow-hidden">
                                <div className="absolute top-0 right-0 w-64 h-64 bg-teal-100 rounded-full blur-3xl opacity-50" />
                                <h3 className="font-bold text-teal-900 mb-4 flex items-center gap-2 relative z-10">
                                    <HeartPulse className="h-5 w-5 text-teal-600" />
                                    <span>Holistic Wellness Hooks</span>
                                </h3>
                                <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 relative z-10">
                                    {planData.wellness_tips.map((tip, idx) => (
                                        <div key={idx} className="p-3 bg-white/60 rounded-xl border border-teal-100 backdrop-blur-sm">
                                            <p className="text-xs font-bold text-teal-800 mb-1">{tip.title}</p>
                                            <p className="text-[10px] text-teal-700/80 leading-relaxed font-medium">{tip.desc}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* DOWNLOAD BUTTON */}
                            <div className="pt-4 flex justify-end">
                                <button
                                    onClick={generatePDF}
                                    className="px-6 py-3 bg-teal-600 hover:bg-teal-700 text-white font-bold tracking-wide text-sm rounded-xl flex items-center gap-2 shadow-sm shadow-teal-200 transition-all hover:-translate-y-0.5 group"
                                >
                                    <Download className="h-4.5 w-4.5 group-hover:animate-bounce" />
                                    Download PDF Report
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
