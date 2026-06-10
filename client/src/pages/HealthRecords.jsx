import { useState, useEffect, useRef } from 'react';
import { FileText, Upload, Search, Download, Trash2, Eye, Filter, Loader2, Calendar, X } from 'lucide-react';
import axios from 'axios';

const API_URL = 'http://localhost:5000/api';

const REPORT_TYPES = ['all', 'xray', 'lab', 'mri', 'prescription', 'other'];

const TYPE_CONFIG = {
    xray: { label: 'X-Ray', color: 'badge-info', icon: '🫁' },
    lab: { label: 'Lab Report', color: 'badge-warning', icon: '🔬' },
    mri: { label: 'MRI Scan', color: 'badge-purple', icon: '🧠' },
    prescription: { label: 'Prescription', color: 'badge-success', icon: '💊' },
    other: { label: 'Other', color: 'badge-slate', icon: '📄' },
};

export const HealthRecords = () => {
    const [reports, setReports] = useState([]);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState('all');
    const [isDragging, setIsDragging] = useState(false);
    const [uploadType, setUploadType] = useState('other');
    const [uploadTitle, setUploadTitle] = useState('');
    const [uploadDate, setUploadDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [showUpload, setShowUpload] = useState(false);
    const fileRef = useRef();

    const fetchReports = async () => {
        try {
            const token = localStorage.getItem('token');
            const { data } = await axios.get(`${API_URL}/reports`, { headers: { Authorization: `Bearer ${token}` } });
            setReports(data.reports || []);
        } catch (_) { setReports([]); }
        finally { setLoading(false); }
    };

    useEffect(() => { fetchReports(); }, []);

    const handleUpload = async (file) => {
        if (!file) return;
        setUploading(true);
        try {
            const token = localStorage.getItem('token');
            const fd = new FormData();
            fd.append('file', file);
            fd.append('type', uploadType);
            fd.append('title', uploadTitle || file.name);
            fd.append('reportDate', uploadDate);
            await axios.post(`${API_URL}/reports/upload`, fd, {
                headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' }
            });
            await fetchReports();
            setShowUpload(false);
            setUploadTitle('');
            setUploadDate(new Date().toISOString().slice(0, 10));
        } catch (err) {
            console.error(err);
        } finally { setUploading(false); }
    };

    const handleDelete = async (id) => {
        try {
            const token = localStorage.getItem('token');
            await axios.delete(`${API_URL}/reports/${id}`, { headers: { Authorization: `Bearer ${token}` } });
            setReports(p => p.filter(r => r._id !== id));
        } catch (_) { }
    };

    const filtered = reports.filter(r => {
        const reportDateValue = new Date(r.reportDate || r.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).toLowerCase();
        const matchSearch = !search || [
            r.title,
            TYPE_CONFIG[r.type]?.label,
            r.type,
            reportDateValue,
        ].filter(Boolean).some(value => value.toLowerCase().includes(search.toLowerCase()));
        const matchFilter = filter === 'all' || r.type === filter;
        return matchSearch && matchFilter;
    });

    const groupedReports = filtered.reduce((acc, report) => {
        const dateKey = new Date(report.reportDate || report.createdAt).toISOString().slice(0, 10);
        if (!acc[dateKey]) acc[dateKey] = [];
        acc[dateKey].push(report);
        return acc;
    }, {});

    const sortedDateKeys = Object.keys(groupedReports).sort((a, b) => new Date(b) - new Date(a));

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
                <div>
                    <div className="flex items-center gap-3 mb-1">
                        <div className="p-2.5 bg-gradient-to-br from-emerald-400 to-emerald-600 rounded-xl shadow-sm shadow-emerald-200">
                            <FileText className="h-5 w-5 text-white" />
                        </div>
                        <h1 className="section-title">Health Records</h1>
                    </div>
                    <p className="section-sub ml-14">Store and manage all your medical documents securely</p>
                </div>
                <button onClick={() => setShowUpload(true)} className="btn-primary shrink-0">
                    <Upload className="h-4 w-4" /> Upload Report
                </button>
            </div>

            {/* Stats bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {Object.entries(TYPE_CONFIG).map(([type, cfg]) => {
                    const count = reports.filter(r => r.type === type).length;
                    return (
                        <button key={type} onClick={() => setFilter(type === filter ? 'all' : type)}
                            className={`card hover:border-teal-200 hover:-translate-y-0.5 transition-all text-left ${filter === type ? 'border-teal-300 bg-teal-50' : ''}`}>
                            <span className="text-xl block mb-1">{cfg.icon}</span>
                            <p className="text-xl font-bold text-slate-900">{count}</p>
                            <p className="text-xs text-slate-400">{cfg.label}</p>
                        </button>
                    );
                })}
            </div>

            {/* Upload modal */}
            {showUpload && (
                <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) setShowUpload(false); }}>
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-xl p-6 w-full max-w-md animate-scale-in">
                        <div className="flex justify-between items-center mb-5">
                            <h3 className="font-bold text-slate-900">Upload Medical Document</h3>
                            <button onClick={() => setShowUpload(false)} className="p-2 rounded-xl hover:bg-slate-100 text-slate-400"><X className="h-4 w-4" /></button>
                        </div>

                        <div className="space-y-4">
                            <div>
                                <label className="label">Document Title</label>
                                <input type="text" value={uploadTitle} onChange={e => setUploadTitle(e.target.value)}
                                    placeholder="e.g., Blood Test Report - March 2025"
                                    className="input-field" />
                            </div>
                            <div>
                                <label className="label">Document Type</label>
                                <div className="grid grid-cols-3 gap-2">
                                    {Object.entries(TYPE_CONFIG).map(([type, cfg]) => (
                                        <button key={type} type="button" onClick={() => setUploadType(type)}
                                            className={`p-2.5 rounded-xl border-2 text-center transition-all ${uploadType === type ? 'border-teal-400 bg-teal-50' : 'border-slate-200 hover:border-slate-300'}`}>
                                            <span className="text-lg block">{cfg.icon}</span>
                                            <p className="text-[10px] font-semibold text-slate-600 mt-0.5">{cfg.label}</p>
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div>
                                <label className="label">Report Date</label>
                                <div className="relative">
                                    <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                    <input
                                        type="date"
                                        value={uploadDate}
                                        onChange={e => setUploadDate(e.target.value)}
                                        className="input-field pl-10"
                                    />
                                </div>
                            </div>

                            <div className={`upload-zone ${isDragging ? 'upload-zone-active' : ''}`}
                                onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                                onDragLeave={() => setIsDragging(false)}
                                onDrop={e => { e.preventDefault(); setIsDragging(false); handleUpload(e.dataTransfer.files[0]); }}
                                onClick={() => fileRef.current?.click()}>
                                {uploading ? (
                                    <div className="flex flex-col items-center gap-2">
                                        <Loader2 className="h-8 w-8 text-teal-500 animate-spin" />
                                        <p className="text-sm font-medium text-slate-600">Uploading...</p>
                                    </div>
                                ) : (
                                    <>
                                        <Upload className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                                        <p className="text-sm font-semibold text-slate-600">Drop file here or click to browse</p>
                                        <p className="text-xs text-slate-400 mt-1">PDF, JPG, PNG — Max 20MB</p>
                                    </>
                                )}
                            </div>
                        </div>
                        <input ref={fileRef} type="file" className="hidden" accept=".pdf,.jpg,.jpeg,.png"
                            onChange={e => handleUpload(e.target.files[0])} />
                    </div>
                </div>
            )}

            {/* Search and filter */}
            <div className="flex gap-3 flex-wrap">
                <div className="flex-1 min-w-48 flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 focus-within:border-teal-400 focus-within:ring-2 focus-within:ring-teal-100 transition-all">
                    <Search className="h-4 w-4 text-slate-400 shrink-0" />
                    <input type="text" placeholder="Search reports..." value={search} onChange={e => setSearch(e.target.value)}
                        className="bg-transparent text-sm outline-none flex-1 text-slate-700 placeholder:text-slate-400" />
                    {search && <button onClick={() => setSearch('')}><X className="h-3.5 w-3.5 text-slate-400 hover:text-slate-600" /></button>}
                </div>
                <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
                    <Filter className="h-4 w-4 text-slate-400" />
                    <select value={filter} onChange={e => setFilter(e.target.value)} className="bg-transparent text-sm text-slate-700 outline-none cursor-pointer">
                        {REPORT_TYPES.map(t => <option key={t} value={t}>{t === 'all' ? 'All Types' : TYPE_CONFIG[t]?.label}</option>)}
                    </select>
                </div>
            </div>

            {/* Reports list */}
            {loading ? (
                <div className="space-y-3">
                    {[...Array(3)].map((_, i) => <div key={i} className="skeleton h-20 rounded-2xl" />)}
                </div>
            ) : filtered.length === 0 ? (
                <div className="text-center py-16 border-2 border-dashed border-slate-200 rounded-2xl">
                    <FileText className="h-12 w-12 text-slate-200 mx-auto mb-3" />
                    <h3 className="font-bold text-slate-700 mb-1">{search ? 'No matching records' : 'No records yet'}</h3>
                    <p className="text-slate-400 text-sm">{search ? 'Try a different search term' : 'Upload your first medical document to get started'}</p>
                    {!search && (
                        <button onClick={() => setShowUpload(true)} className="btn-primary mt-4 text-sm">
                            <Upload className="h-4 w-4" /> Upload Report
                        </button>
                    )}
                </div>
            ) : (
                <div className="space-y-3">
                    {sortedDateKeys.map(dateKey => (
                        <div key={dateKey} className="space-y-3">
                            <div className="flex items-center gap-2 px-1">
                                <Calendar className="h-4 w-4 text-teal-600" />
                                <h3 className="text-sm font-bold text-slate-900">
                                    {new Date(dateKey).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
                                </h3>
                                <span className="text-xs text-slate-400">
                                    {groupedReports[dateKey].length} report{groupedReports[dateKey].length > 1 ? 's' : ''}
                                </span>
                            </div>
                            {groupedReports[dateKey].map(r => {
                                const cfg = TYPE_CONFIG[r.type] || TYPE_CONFIG.other;
                                return (
                                    <div key={r._id} className="card !p-4 flex items-center gap-4 hover:border-teal-200 hover:shadow-sm group transition-all">
                                        <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-100 shrink-0 group-hover:bg-emerald-100 transition-colors text-xl">
                                            {cfg.icon}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="font-semibold text-slate-900 truncate">{r.title}</p>
                                            <div className="flex items-center gap-2 mt-1 flex-wrap">
                                                <span className={cfg.color}>{cfg.label}</span>
                                                <span className="flex items-center gap-1 text-xs text-slate-400">
                                                    <Calendar className="h-3 w-3" />
                                                    {new Date(r.reportDate || r.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                                                </span>
                                                {r.status && <span className="badge-slate text-[10px]">{r.status}</span>}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            {r.fileUrl && (
                                                <a href={`http://localhost:5000${r.fileUrl}`} target="_blank" rel="noopener noreferrer"
                                                    className="p-2 rounded-xl text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-all" title="View">
                                                    <Eye className="h-4 w-4" />
                                                </a>
                                            )}
                                            {r.fileUrl && (
                                                <a href={`http://localhost:5000${r.fileUrl}`} download
                                                    className="p-2 rounded-xl text-slate-400 hover:text-teal-600 hover:bg-teal-50 transition-all" title="Download">
                                                    <Download className="h-4 w-4" />
                                                </a>
                                            )}
                                            <button onClick={() => handleDelete(r._id)}
                                                className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all" title="Delete">
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};
