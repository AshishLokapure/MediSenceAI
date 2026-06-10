import { Link } from 'react-router-dom';
import {
    Activity, Brain, MessageSquare, Pill, FileText,
    Video, ShieldAlert, Heart, ChevronRight, CheckCircle,
    Zap, Lock, Globe, ArrowRight, Star, Dumbbell
} from 'lucide-react';

const NAV_LINKS = ['Features', 'How it Works', 'About'];

const MODULES = [
    { icon: Activity, color: 'from-teal-400 to-teal-600', bg: 'bg-teal-50', text: 'text-teal-600', title: 'AI Diagnostics', desc: 'Upload X-rays, MRIs & skin images for instant disease detection with confidence scores.' },
    { icon: ShieldAlert, color: 'from-rose-400 to-rose-600', bg: 'bg-rose-50', text: 'text-rose-600', title: 'Risk Analyzer', desc: 'Predict your risk for diabetes and other conditions from vitals with explainable AI.' },
    { icon: MessageSquare, color: 'from-blue-400 to-blue-600', bg: 'bg-blue-50', text: 'text-blue-600', title: 'MediBot', desc: 'AI doctor assistant in English, Hindi & Marathi — available 24/7, powered by Gemini.' },
    { icon: Dumbbell, color: 'from-purple-400 to-purple-600', bg: 'bg-purple-50', text: 'text-purple-600', title: 'Diet & Exercise', desc: 'Personalized wellness planner with AI-generated exercise and meal plans.' },
    { icon: Pill, color: 'from-amber-400 to-amber-600', bg: 'bg-amber-50', text: 'text-amber-600', title: 'Medicine Finder', desc: 'Upload a prescription to locate medicines at ranked nearby pharmacies.' },
    { icon: FileText, color: 'from-emerald-400 to-emerald-600', bg: 'bg-emerald-50', text: 'text-emerald-600', title: 'Health Records', desc: 'Securely store, organize and retrieve all your medical documents in one place.' },
    { icon: Video, color: 'from-indigo-400 to-indigo-600', bg: 'bg-indigo-50', text: 'text-indigo-600', title: 'Telemedicine', desc: 'Book instant video consultations with verified specialists from the comfort of home.' },
];

const STEPS = [
    { n: '01', title: 'Create Account', desc: 'Sign up in 30 seconds. No credit card required.' },
    { n: '02', title: 'Enter Your Data', desc: 'Add vitals, upload reports, or ask a question.' },
    { n: '03', title: 'Get AI Analysis', desc: 'Our models process data instantly and precisely.' },
    { n: '04', title: 'Act on Insights', desc: 'Follow personalized recommendations from AI.' },
];

const TRUST_STATS = [
    { value: '50K+', label: 'Patients Served' },
    { value: '98%', label: 'Diagnostic Accuracy' },
    { value: '500+', label: 'Conditions Covered' },
    { value: '3', label: 'Languages Supported' },
];

export const Home = () => {
    return (
        <div className="min-h-screen bg-slate-50 font-inter">
            {/* ── Navbar ── */}
            <nav className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
                <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
                    {/* Logo */}
                    <Link to="/" className="flex items-center gap-2.5 shrink-0">
                        <div className="w-8 h-8 bg-gradient-to-br from-teal-400 to-teal-600 rounded-xl flex items-center justify-center shadow-sm shadow-teal-200">
                            <Heart className="h-4 w-4 text-white" />
                        </div>
                        <span className="font-bold text-slate-900 text-lg">MediSense <span className="text-teal-600">AI</span></span>
                    </Link>

                    {/* Nav links */}
                    <div className="hidden md:flex items-center gap-6">
                        {NAV_LINKS.map(l => (
                            <a key={l} href={`#${l.toLowerCase().replace(/\s+/g, '-')}`}
                                className="text-sm text-slate-500 hover:text-teal-600 font-medium transition-colors">{l}</a>
                        ))}
                    </div>

                    {/* Auth buttons */}
                    <div className="flex items-center gap-3 shrink-0">
                        <Link to="/login"
                            className="text-sm font-semibold text-slate-600 hover:text-teal-600 transition-colors hidden sm:block">
                            Log In
                        </Link>
                        <Link to="/signup"
                            className="text-sm font-semibold px-4 py-2 bg-gradient-to-r from-teal-500 to-teal-600 text-white rounded-xl hover:opacity-90 transition-opacity shadow-sm hover:shadow-teal-200 hover:shadow-md flex items-center gap-1.5">
                            Get Started <ChevronRight className="h-3.5 w-3.5" />
                        </Link>
                    </div>
                </div>
            </nav>

            {/* ── Hero ── */}
            <section className="relative overflow-hidden pt-20 pb-28 px-6">
                {/* Background blobs */}
                <div className="absolute -top-32 -left-32 w-96 h-96 bg-teal-100 rounded-full blur-3xl opacity-50 pointer-events-none" />
                <div className="absolute -bottom-16 -right-16 w-80 h-80 bg-blue-100 rounded-full blur-3xl opacity-40 pointer-events-none" />

                <div className="max-w-4xl mx-auto text-center relative z-10">
                    <div className="inline-flex items-center gap-2 px-4 py-2 bg-teal-50 border border-teal-200 rounded-full mb-6">
                        <span className="w-2 h-2 bg-teal-500 rounded-full animate-pulse" />
                        <span className="text-teal-700 text-sm font-semibold">Powered by Google Gemini AI</span>
                    </div>

                    <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-slate-900 leading-tight tracking-tight mb-6">
                        AI-Powered Healthcare<br />
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-500 to-blue-600">for Every Indian</span>
                    </h1>

                    <p className="text-lg text-slate-500 max-w-2xl mx-auto mb-10 leading-relaxed">
                        MediSense AI gives you instant diagnostics, risk predictions, mental health support, and a 24/7 AI doctor — all in your language, all in one platform.
                    </p>

                    <div className="flex flex-col sm:flex-row gap-3 justify-center">
                        <Link to="/signup"
                            className="inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-gradient-to-r from-teal-500 to-teal-600 text-white font-bold rounded-xl text-sm hover:opacity-90 transition-opacity shadow-lg shadow-teal-200 hover:-translate-y-0.5 duration-200">
                            Start Free — No Credit Card <ArrowRight className="h-4 w-4" />
                        </Link>
                        <Link to="/login"
                            className="inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-white border border-slate-200 text-slate-700 font-semibold rounded-xl text-sm hover:border-teal-300 hover:text-teal-600 transition-all shadow-sm hover:-translate-y-0.5 duration-200">
                            Log In to Dashboard
                        </Link>
                    </div>

                    {/* Trust badges */}
                    <div className="flex flex-wrap justify-center gap-4 mt-10">
                        {['HIPAA Compliant', 'End-to-End Encrypted', '99.9% Uptime', 'ISO 27001'].map(b => (
                            <div key={b} className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                                <CheckCircle className="h-3.5 w-3.5 text-teal-500" /> {b}
                            </div>
                        ))}
                    </div>
                </div>

                {/* Stats row */}
                <div className="max-w-4xl mx-auto mt-16 grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {TRUST_STATS.map(s => (
                        <div key={s.label} className="bg-white border border-slate-200 rounded-2xl p-5 text-center shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
                            <p className="text-2xl sm:text-3xl font-extrabold text-teal-600">{s.value}</p>
                            <p className="text-xs text-slate-500 font-medium mt-1">{s.label}</p>
                        </div>
                    ))}
                </div>
            </section>

            {/* ── Features ── */}
            <section id="features" className="py-20 px-6 bg-white">
                <div className="max-w-7xl mx-auto">
                    <div className="text-center mb-14">
                        <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-teal-50 border border-teal-200 rounded-full mb-4">
                            <Zap className="h-3.5 w-3.5 text-teal-600" />
                            <span className="text-teal-700 text-xs font-bold uppercase tracking-wide">7 Modules</span>
                        </div>
                        <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mb-4">Everything Your Health Needs</h2>
                        <p className="text-slate-500 max-w-xl mx-auto">A complete AI health ecosystem — from diagnostics to wellness planner, all under one roof.</p>
                    </div>

                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                        {MODULES.map((mod, i) => (
                            <div key={i} className="group p-6 bg-white border border-slate-200 rounded-2xl hover:border-teal-200 hover:shadow-lg hover:-translate-y-1 transition-all duration-300 cursor-default">
                                <div className={`w-12 h-12 bg-gradient-to-br ${mod.color} rounded-xl flex items-center justify-center mb-4 shadow-sm group-hover:scale-110 transition-transform duration-300`}>
                                    <mod.icon className="h-6 w-6 text-white" />
                                </div>
                                <h3 className="font-bold text-slate-900 mb-2">{mod.title}</h3>
                                <p className="text-sm text-slate-500 leading-relaxed">{mod.desc}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* ── How it Works ── */}
            <section id="how-it-works" className="py-20 px-6 bg-slate-50">
                <div className="max-w-5xl mx-auto">
                    <div className="text-center mb-14">
                        <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mb-4">Up and Running in Minutes</h2>
                        <p className="text-slate-500">No complex setup. Just sign up and get instant AI-powered health insights.</p>
                    </div>

                    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
                        {STEPS.map((s, i) => (
                            <div key={i} className="relative bg-white border border-slate-200 rounded-2xl p-6 hover:border-teal-200 hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
                                {i < STEPS.length - 1 && (
                                    <ChevronRight className="hidden lg:block absolute -right-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-300 z-10" />
                                )}
                                <div className="text-3xl font-black text-teal-100 mb-3">{s.n}</div>
                                <h3 className="font-bold text-slate-900 mb-2">{s.title}</h3>
                                <p className="text-sm text-slate-500 leading-relaxed">{s.desc}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* ── About / Trust ── */}
            <section id="about" className="py-20 px-6 bg-white">
                <div className="max-w-5xl mx-auto">
                    <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 rounded-3xl p-10 sm:p-14 text-white relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-64 h-64 bg-teal-500 rounded-full blur-3xl opacity-10 pointer-events-none" />
                        <div className="relative z-10">
                            <div className="flex items-center gap-2 mb-6">
                                <Lock className="h-4 w-4 text-teal-400" />
                                <span className="text-teal-400 text-sm font-semibold uppercase tracking-wide">Privacy First</span>
                            </div>
                            <h2 className="text-3xl sm:text-4xl font-extrabold mb-6 leading-tight">
                                Your health data is<br />your property. Always.
                            </h2>
                            <p className="text-slate-400 max-w-xl mb-8 leading-relaxed">
                                MediSense AI was built with a privacy-first architecture. Your medical data is encrypted, never sold, and you control who sees it. We comply with HIPAA and ISO 27001 standards.
                            </p>
                            <div className="flex flex-wrap gap-4">
                                {[
                                    { icon: Lock, label: 'AES-256 Encryption' },
                                    { icon: Globe, label: 'HIPAA Compliant' },
                                    { icon: CheckCircle, label: 'No Data Selling' },
                                    { icon: Star, label: '24/7 Monitored' },
                                ].map((f, i) => (
                                    <div key={i} className="flex items-center gap-2 px-4 py-2 bg-white/10 border border-white/20 rounded-xl text-sm text-white font-medium">
                                        <f.icon className="h-3.5 w-3.5 text-teal-400" /> {f.label}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* ── CTA ── */}
            <section className="py-20 px-6 bg-gradient-to-br from-teal-50 to-blue-50">
                <div className="max-w-2xl mx-auto text-center">
                    <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mb-4">Ready to take charge of your health?</h2>
                    <p className="text-slate-500 mb-8">Join thousands of Indians already using MediSense AI for smarter, faster healthcare decisions.</p>
                    <Link to="/signup"
                        className="inline-flex items-center gap-2 px-8 py-4 bg-gradient-to-r from-teal-500 to-teal-600 text-white font-bold rounded-xl text-base hover:opacity-90 transition-opacity shadow-lg shadow-teal-200 hover:-translate-y-0.5 duration-200">
                        Create Free Account <ArrowRight className="h-5 w-5" />
                    </Link>
                    <p className="text-xs text-slate-400 mt-4">No credit card · Free for patients · Available in 3 languages</p>
                </div>
            </section>

            {/* ── Footer ── */}
            <footer className="bg-slate-900 text-white py-12 px-6">
                <div className="max-w-7xl mx-auto">
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 bg-gradient-to-br from-teal-400 to-teal-600 rounded-xl flex items-center justify-center">
                                <Heart className="h-4 w-4 text-white" />
                            </div>
                            <span className="font-bold text-lg">MediSense <span className="text-teal-400">AI</span></span>
                        </div>
                        <div className="flex flex-wrap gap-6 text-sm text-slate-400">
                            <a href="#features" className="hover:text-teal-400 transition-colors">Features</a>
                            <a href="#how-it-works" className="hover:text-teal-400 transition-colors">How it Works</a>
                            <Link to="/login" className="hover:text-teal-400 transition-colors">Log In</Link>
                            <Link to="/signup" className="hover:text-teal-400 transition-colors">Sign Up</Link>
                        </div>
                        <p className="text-xs text-slate-500">© 2025 MediSense AI. Built with ❤️ for India.</p>
                    </div>
                    <div className="mt-8 pt-8 border-t border-slate-800 text-center">
                        <p className="text-xs text-slate-600">⚠️ MediSense AI is for informational purposes only and does not replace professional medical advice.</p>
                    </div>
                </div>
            </footer>
        </div>
    );
};
