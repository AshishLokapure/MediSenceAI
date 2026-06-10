import { useState, useRef, useEffect } from 'react';
import { MessageSquare, Send, Bot, Globe, Loader2, Lightbulb, RefreshCw } from 'lucide-react';
import axios from 'axios';

const API_URL = 'http://localhost:5000/api';

const LANGUAGES = [
    { code: 'English', label: 'EN', flag: '🇬🇧' },
    { code: 'Hindi', label: 'HI', flag: '🇮🇳' },
    { code: 'Marathi', label: 'MR', flag: '🏔️' },
];

const SUGGESTIONS = [
    'I have a fever and headache since 2 days',
    'What are symptoms of diabetes?',
    'My blood pressure is 150/90. What should I do?',
    'I have chest pain and shortness of breath',
    'How to reduce cholesterol naturally?',
    'I feel very anxious and stressed lately',
];

const SYSTEM_STATS = [
    { label: 'Conditions Covered', value: '500+' },
    { label: 'Languages', value: '3' },
    { label: 'Response Time', value: '<2s' },
    { label: 'AI Model', value: 'Gemini' },
];

export const MediBot = () => {
    const [messages, setMessages] = useState([
        { role: 'assistant', content: 'नमस्ते! 👋 I\'m MediBot, your AI medical assistant. I can help you understand symptoms, medications, and general health questions in **English**, **Hindi**, or **Marathi**. How can I assist you today?' }
    ]);
    const [input, setInput] = useState('');
    const [language, setLanguage] = useState('English');
    const [loading, setLoading] = useState(false);
    const scrollRef = useRef(null);

    useEffect(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }, [messages, loading]);

    const send = async (text) => {
        const msg = text || input.trim();
        if (!msg) return;
        setInput('');
        setMessages(p => [...p, { role: 'user', content: msg }]);
        setLoading(true);
        try {
            const token = localStorage.getItem('token');
            const { data } = await axios.post(`${API_URL}/ai/medibot`, {
                message: msg, language,
            }, { headers: { Authorization: `Bearer ${token}` } });
            setMessages(p => [...p, { role: 'assistant', content: data.reply, sources: data.sources, note: data.note }]);
        } catch {
            setMessages(p => [...p, { role: 'assistant', content: '⚠️ Unable to connect right now. Please check that all services are running.', error: true }]);
        } finally {
            setLoading(false);
        }
    };

    const formatContent = (text) => {
        // Simple markdown-like formatting
        return text.split('\n').map((line, i) => (
            <span key={i} className="block">{line || <br />}</span>
        ));
    };

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Header */}
            <div>
                <div className="flex items-center gap-3 mb-1">
                    <div className="p-2.5 bg-gradient-to-br from-blue-400 to-blue-600 rounded-xl shadow-sm shadow-blue-200">
                        <MessageSquare className="h-5 w-5 text-white" />
                    </div>
                    <h1 className="section-title">MediBot</h1>
                    <span className="badge-info text-xs">Powered by Gemini AI</span>
                </div>
                <p className="section-sub ml-14">AI-powered medical assistant in English, Hindi & Marathi</p>
            </div>

            <div className="grid lg:grid-cols-4 gap-6">
                {/* Sidebar: stats + suggestions */}
                <div className="lg:col-span-1 space-y-4">
                    {/* Stats */}
                    <div className="card">
                        <h3 className="font-bold text-slate-800 text-sm mb-3">Model Capabilities</h3>
                        <div className="space-y-3">
                            {SYSTEM_STATS.map(s => (
                                <div key={s.label} className="flex justify-between items-center">
                                    <p className="text-xs text-slate-500">{s.label}</p>
                                    <span className="text-xs font-bold text-teal-600 bg-teal-50 px-2 py-0.5 rounded-lg">{s.value}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Suggested questions */}
                    <div className="card">
                        <h3 className="font-bold text-slate-800 text-sm mb-3 flex items-center gap-2">
                            <Lightbulb className="h-4 w-4 text-amber-500" /> Try Asking
                        </h3>
                        <div className="space-y-2">
                            {SUGGESTIONS.map((q, i) => (
                                <button key={i} onClick={() => send(q)}
                                    className="w-full text-left text-xs text-slate-600 p-2.5 rounded-xl hover:bg-blue-50 hover:text-blue-700 border border-transparent hover:border-blue-200 transition-all">
                                    "{q}"
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Disclaimer */}
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl">
                        <p className="text-[10px] text-amber-700 leading-relaxed">
                            ⚠️ MediBot provides general health information only and does not replace professional medical advice, diagnosis, or treatment.
                        </p>
                    </div>
                </div>

                {/* Chat window */}
                <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col" style={{ height: '620px' }}>
                    {/* Chat topbar */}
                    <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-t-2xl">
                        <div className="flex items-center gap-3">
                            <div className="relative">
                                <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-sm">
                                    <Bot className="h-5 w-5 text-white" />
                                </div>
                                <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-teal-400 rounded-full border-2 border-white" />
                            </div>
                            <div>
                                <p className="font-bold text-slate-900">MediBot AI</p>
                                <p className="text-xs text-slate-500 flex items-center gap-1">
                                    <span className="w-1.5 h-1.5 bg-teal-400 rounded-full animate-pulse" /> Online · Powered by Gemini
                                </p>
                            </div>
                        </div>

                        {/* Language switcher */}
                        <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1">
                            <Globe className="h-3.5 w-3.5 text-slate-400 ml-1" />
                            {LANGUAGES.map(l => (
                                <button key={l.code} onClick={() => setLanguage(l.code)}
                                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${language === l.code
                                        ? 'bg-blue-500 text-white shadow-sm'
                                        : 'text-slate-500 hover:text-slate-800'}`}>
                                    {l.flag} {l.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Messages */}
                    <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50/50">
                        {messages.map((msg, idx) => (
                            <div key={idx} className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''} animate-slide-up`}>
                                <div className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-sm shadow-sm
                                    ${msg.role === 'user'
                                        ? 'bg-gradient-to-br from-slate-600 to-slate-800 text-white'
                                        : 'bg-gradient-to-br from-blue-500 to-indigo-600 text-white'}`}>
                                    {msg.role === 'user' ? '🙋' : <Bot className="h-4 w-4" />}
                                </div>
                                <div className={`max-w-[80%] ${msg.role === 'user' ? 'items-end flex flex-col' : ''}`}>
                                    <div className={msg.role === 'user' ? 'chat-user' : msg.error ? 'bg-rose-50 text-rose-700 border border-rose-100 rounded-2xl rounded-tl-sm px-4 py-3 text-sm' : 'chat-bot'}>
                                        <div className="text-sm leading-relaxed">{formatContent(msg.content)}</div>
                                    </div>
                                    {msg.sources && msg.sources.length > 0 && (
                                        <div className="flex flex-wrap gap-1 mt-2">
                                            {msg.sources.map((s, i) => (
                                                <span key={i} className="text-[10px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">{s}</span>
                                            ))}
                                        </div>
                                    )}
                                    {msg.note && <p className="text-[10px] text-slate-400 italic mt-1">{msg.note}</p>}
                                </div>
                            </div>
                        ))}

                        {loading && (
                            <div className="flex gap-3 animate-fade-in">
                                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-sm shrink-0">
                                    <Bot className="h-4 w-4 text-white" />
                                </div>
                                <div className="chat-bot flex items-center gap-2">
                                    <Loader2 className="h-4 w-4 text-blue-500 animate-spin" />
                                    <span className="text-sm text-slate-500">Thinking...</span>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Input bar */}
                    <div className="p-4 border-t border-slate-100 bg-white rounded-b-2xl">
                        <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex gap-3">
                            <input
                                type="text" value={input} onChange={e => setInput(e.target.value)}
                                placeholder={`Ask in ${language}... e.g., "I have chest pain"`}
                                disabled={loading}
                                className="flex-1 input-field"
                            />
                            <button type="submit" disabled={!input.trim() || loading}
                                className="p-3 bg-gradient-to-br from-blue-500 to-blue-600 text-white rounded-xl hover:opacity-90 disabled:opacity-50 transition-all shadow-sm hover:shadow-blue-200 hover:shadow-md">
                                <Send className="h-4 w-4" />
                            </button>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
};
