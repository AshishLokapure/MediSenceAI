import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
    Activity, Heart, Droplet, Thermometer, FileText,
    Pill, ChevronRight, TrendingUp, TrendingDown,
    MessageSquare, ShieldAlert, ArrowRight, Dumbbell
} from 'lucide-react';
import { Link } from 'react-router-dom';
import axios from 'axios';

const API_URL = 'http://localhost:5000/api';

const Sparkline = ({ data, color = '#14b8a6' }) => {
    const max = Math.max(...data, 1);
    return (
        <div className="sparkbar" style={{ color }}>
            {data.map((value, index) => (
                <span
                    key={index}
                    style={{ height: `${(value / max) * 100}%`, opacity: 0.4 + (index / data.length) * 0.6 }}
                />
            ))}
        </div>
    );
};

const StatCard = ({ title, value, unit, icon: Icon, iconBg, trend, trendVal, spark, accent }) => (
    <div className="card-hover card-accent-top relative overflow-hidden" style={{ '--accent': accent }}>
        <div className="flex justify-between items-start mb-3">
            <div className={`p-2.5 rounded-xl ${iconBg}`}>
                <Icon className="h-5 w-5" />
            </div>
            {trend === 'up' && (
                <div className="flex items-center gap-1 text-xs text-rose-500 font-semibold">
                    <TrendingUp className="h-3 w-3" />
                    {trendVal}
                </div>
            )}
            {trend === 'down' && (
                <div className="flex items-center gap-1 text-xs text-teal-500 font-semibold">
                    <TrendingDown className="h-3 w-3" />
                    {trendVal}
                </div>
            )}
        </div>
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">{title}</p>
        <div className="flex items-end justify-between">
            <div>
                <span className="text-2xl font-bold text-slate-900">{value}</span>
                {unit && <span className="text-sm text-slate-400 ml-1">{unit}</span>}
            </div>
            {spark && <Sparkline data={spark} color={accent} />}
        </div>
    </div>
);

const QuickAction = ({ title, desc, icon: Icon, to, gradient }) => (
    <Link
        to={to}
        className="group flex items-center gap-4 p-4 bg-white rounded-2xl border border-slate-200/80 hover:border-transparent hover:shadow-lg transition-all duration-300 hover:-translate-y-0.5"
    >
        <div className={`p-3 rounded-xl ${gradient} shadow-sm group-hover:scale-110 transition-transform`}>
            <Icon className="h-5 w-5 text-white" />
        </div>
        <div className="flex-1 min-w-0">
            <p className="font-semibold text-slate-900 text-sm">{title}</p>
            <p className="text-xs text-slate-500 truncate">{desc}</p>
        </div>
        <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-teal-500 group-hover:translate-x-1 transition-all" />
    </Link>
);

const HealthScore = ({ score = 78 }) => {
    const radius = 36;
    const circumference = 2 * Math.PI * radius;
    const fill = (score / 100) * circumference;
    const color = score >= 70 ? '#14b8a6' : score >= 40 ? '#f59e0b' : '#ef4444';

    return (
        <div className="flex flex-col items-center">
            <div className="relative w-24 h-24">
                <svg className="rotate-[-90deg]" viewBox="0 0 88 88">
                    <circle cx="44" cy="44" r={radius} fill="none" stroke="#f1f5f9" strokeWidth="8" />
                    <circle
                        cx="44"
                        cy="44"
                        r={radius}
                        fill="none"
                        stroke={color}
                        strokeWidth="8"
                        strokeDasharray={`${fill} ${circumference}`}
                        strokeLinecap="round"
                        style={{ transition: 'stroke-dasharray 1.5s cubic-bezier(.4,0,.2,1)' }}
                    />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-bold text-slate-900">{score}</span>
                    <span className="text-[9px] text-slate-400 font-semibold uppercase tracking-wider">Score</span>
                </div>
            </div>
            <p className="text-sm font-semibold text-slate-700 mt-1">Health Score</p>
            <p className="text-xs text-slate-400">Good range</p>
        </div>
    );
};

export const PatientDashboard = () => {
    const { user } = useAuth();
    const [reports, setReports] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchReports = async () => {
            try {
                const token = localStorage.getItem('token');
                const response = await axios.get(`${API_URL}/reports`, {
                    headers: { Authorization: `Bearer ${token}` },
                });
                setReports(response.data.reports || []);
            } catch (_) {
                setReports([]);
            } finally {
                setLoading(false);
            }
        };

        fetchReports();
    }, []);

    const prescriptionCount = reports.filter((report) => report.type === 'prescription').length;
    const today = new Date().toLocaleDateString('en-IN', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
    });
    const greeting = new Date().getHours() < 12
        ? 'Morning'
        : new Date().getHours() < 17
            ? 'Afternoon'
            : 'Evening';

    if (loading) {
        return (
            <div className="space-y-6 animate-pulse">
                <div className="skeleton h-12 w-64 rounded-xl" />
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {[...Array(4)].map((_, index) => (
                        <div key={index} className="skeleton h-28 rounded-2xl" />
                    ))}
                </div>
                <div className="skeleton h-64 rounded-2xl" />
            </div>
        );
    }

    return (
        <div className="space-y-7 animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <p className="text-sm text-slate-400 font-medium">{today}</p>
                    <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
                        Good {greeting}, {user?.name?.split(' ')[0]}
                    </h1>
                    <p className="text-slate-500 text-sm mt-1">Your health summary looks good. Keep it up!</p>
                </div>
                <div className="flex items-center gap-3">
                    <Link to="/diagnostic" className="btn-primary">
                        <Activity className="h-4 w-4" /> New AI Scan
                    </Link>
                    <Link to="/risk" className="btn-secondary">
                        <ShieldAlert className="h-4 w-4" /> Risk Check
                    </Link>
                </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 stagger">
                <StatCard
                    title="Heart Rate"
                    value="72"
                    unit="bpm"
                    icon={Heart}
                    iconBg="bg-rose-50 text-rose-500"
                    trend="normal"
                    spark={[60, 65, 70, 68, 72, 69, 72]}
                    accent="#ef4444"
                />
                <StatCard
                    title="Blood Pressure"
                    value="118"
                    unit="/78 mmHg"
                    icon={Activity}
                    iconBg="bg-blue-50 text-blue-500"
                    trend="down"
                    trendVal="2%"
                    spark={[125, 122, 120, 119, 118, 120, 118]}
                    accent="#3b82f6"
                />
                <StatCard
                    title="Blood Sugar"
                    value="94"
                    unit="mg/dL"
                    icon={Droplet}
                    iconBg="bg-amber-50 text-amber-500"
                    trend="normal"
                    spark={[92, 96, 94, 91, 94, 97, 94]}
                    accent="#f59e0b"
                />
                <StatCard
                    title="SpO2"
                    value="98"
                    unit="%"
                    icon={Thermometer}
                    iconBg="bg-teal-50 text-teal-500"
                    trend="up"
                    trendVal="1%"
                    spark={[96, 97, 98, 97, 98, 99, 98]}
                    accent="#14b8a6"
                />
            </div>

            <div className="grid lg:grid-cols-3 gap-6">
                <div className="card flex flex-col gap-5">
                    <div className="flex items-center justify-between">
                        <h2 className="font-bold text-slate-900">Health Overview</h2>
                        <span className="badge-success">Good</span>
                    </div>
                    <div className="flex justify-center">
                        <HealthScore score={78} />
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                        {[
                            { label: 'Reports', val: reports.length, icon: FileText },
                            { label: 'Rx Docs', val: prescriptionCount, icon: Pill },
                            { label: 'Scans', val: '3', icon: Activity },
                        ].map((item) => (
                            <div key={item.label} className="text-center p-2 rounded-xl hover:bg-slate-50 transition-colors">
                                <item.icon className="h-4 w-4 text-teal-500 mx-auto mb-1" />
                                <p className="text-lg font-bold text-slate-900">{item.val}</p>
                                <p className="text-[10px] text-slate-400 font-medium">{item.label}</p>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="lg:col-span-2 card">
                    <div className="flex justify-between items-center mb-5">
                        <div>
                            <h2 className="font-bold text-slate-900">Recent Reports & Scans</h2>
                            <p className="text-xs text-slate-400 mt-0.5">Your uploaded medical documents</p>
                        </div>
                        <Link to="/records" className="text-xs font-semibold text-teal-600 hover:text-teal-700 flex items-center gap-1">
                            View All <ChevronRight className="h-3.5 w-3.5" />
                        </Link>
                    </div>

                    <div className="space-y-3">
                        {reports.length > 0 ? reports.slice(0, 4).map((report) => (
                            <div
                                key={report._id}
                                className="flex items-center justify-between p-3.5 rounded-xl border border-slate-100 hover:bg-slate-50 hover:border-teal-100 transition-all group cursor-pointer"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="p-2.5 bg-teal-50 rounded-xl group-hover:bg-teal-100 transition-colors">
                                        <FileText className="h-4 w-4 text-teal-600" />
                                    </div>
                                    <div>
                                        <p className="font-semibold text-slate-800 text-sm">{report.title}</p>
                                        <p className="text-xs text-slate-400">
                                            {new Date(report.createdAt).toLocaleDateString('en-IN')} · {report.type}
                                        </p>
                                    </div>
                                </div>
                                <span className="badge-slate text-[10px]">{report.status || 'Pending'}</span>
                            </div>
                        )) : (
                            <div className="text-center py-10 border-2 border-dashed border-slate-200 rounded-xl">
                                <FileText className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                                <p className="text-slate-400 text-sm">No reports yet</p>
                                <Link to="/records" className="text-teal-600 text-sm font-semibold mt-1 inline-block">
                                    Upload your first report ?
                                </Link>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <div>
                <div className="flex items-center justify-between mb-4">
                    <h2 className="font-bold text-slate-900">AI-Powered Tools</h2>
                    <span className="badge-info">6 modules</span>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 stagger">
                    <QuickAction
                        to="/diagnostic"
                        title="AI Diagnostics"
                        desc="Image Analysis"
                        icon={Activity}
                        gradient="bg-gradient-to-br from-teal-400 to-teal-600"
                    />
                    <QuickAction
                        to="/risk"
                        title="Risk Analyzer"
                        desc="Disease Prediction"
                        icon={ShieldAlert}
                        gradient="bg-gradient-to-br from-rose-400 to-rose-600"
                    />
                    <QuickAction
                        to="/medibot"
                        title="MediBot"
                        desc="AI Doctor Chat"
                        icon={MessageSquare}
                        gradient="bg-gradient-to-br from-blue-400 to-blue-600"
                    />
                    <QuickAction
                        to="/diet-exercise"
                        title="Diet & Exercise"
                        desc="Wellness Planner"
                        icon={Dumbbell}
                        gradient="bg-gradient-to-br from-purple-400 to-purple-600"
                    />
                    <QuickAction
                        to="/medicine"
                        title="Medicine Finder"
                        desc="Nearby Pharmacies"
                        icon={Pill}
                        gradient="bg-gradient-to-br from-amber-400 to-amber-600"
                    />
                    <QuickAction
                        to="/records"
                        title="Health Records"
                        desc="Store & manage documents"
                        icon={FileText}
                        gradient="bg-gradient-to-br from-emerald-400 to-emerald-600"
                    />
                </div>
            </div>
        </div>
    );
};
