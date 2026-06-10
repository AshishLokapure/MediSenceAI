import { useState, useRef, useEffect } from 'react';
import { Brain, Send, BookOpen, HeartHandshake, Phone, Loader2, X } from 'lucide-react';
import axios from 'axios';

const API_URL = 'http://localhost:5000/api';

const MOOD_OPTIONS = [
    { score: 1, emoji: '😭', label: 'Devastating', color: '#ef4444' },
    { score: 2, emoji: '😢', label: 'Very Sad', color: '#f97316' },
    { score: 3, emoji: '😞', label: 'Sad', color: '#fb923c' },
    { score: 4, emoji: '😔', label: 'Low', color: '#fbbf24' },
    { score: 5, emoji: '😐', label: 'Neutral', color: '#a3a3a3' },
    { score: 6, emoji: '🙂', label: 'Okay', color: '#84cc16' },
    { score: 7, emoji: '😊', label: 'Good', color: '#22c55e' },
    { score: 8, emoji: '😄', label: 'Happy', color: '#10b981' },
    { score: 9, emoji: '😁', label: 'Great', color: '#0d9488' },
    { score: 10, emoji: '🤩', label: 'Amazing', color: '#0ea5e9' },
];

const COPING_TIPS = [
    { icon: '🌬️', title: '4-7-8 Breathing', desc: 'Inhale 4s · Hold 7s · Exhale 8s. Repeat 3×' },
    { icon: '🚶', title: '5-Min Walk', desc: 'A short walk outdoors reduces cortisol naturally' },
    { icon: '💧', title: 'Stay Hydrated', desc: 'Dehydration worsens anxiety. Drink water now.' },
    { icon: '📵', title: 'Digital Detox', desc: '30 mins away from screens for mindfulness' },
];

const SUGGESTIONS = [
    'I feel very anxious about my future',
    'I have been feeling sad and unmotivated',
    "I can't sleep well lately",
    'How do I manage workplace stress?',
];

export const MindCare = () => {
    const [mood, setMood] = useState(6);
    const [journal, setJournal] = useState('');
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [messages, setMessages] = useState([
        { role: 'assistant', content: '🌿 Hello! I\'m MindCare AI — your compassionate mental wellness companion. You can set your mood above, share a journal entry, or just chat. I\'m here to listen without judgment.' }
    ]);
    const [input, setInput] = useState('');
    const [chatLoading, setChatLoading] = useState(false);
    const scrollRef = useRef(null);
    const currentMood = MOOD_OPTIONS[mood - 1];

    useEffect(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }, [messages, chatLoading]);

    const callMedibot = async (message) => {
        const token = localStorage.getItem('token');
        const { data } = await axios.post(`${API_URL}/ai/medibot`, {
            message, language: 'English', context: 'mental_health'
        }, { headers: { Authorization: `Bearer ${token}` } });
        return data;
    };

    const handleAnalyze = async () => {
        if (!journal.trim()) return;
        setIsAnalyzing(true);
        const prompt = `My mood today: ${currentMood.score}/10 (${currentMood.label}). Journal: "${journal}". Give empathetic, brief guidance.`;
        try {
            setMessages(p => [...p, { role: 'user', content: `📝 Mood: ${currentMood.emoji} ${currentMood.label}\n"${journal}"` }]);
            const data = await callMedibot(prompt);
            setMessages(p => [...p, { role: 'assistant', content: data.reply, note: data.note }]);
            setJournal('');
        } catch {
            setMessages(p => [...p, { role: 'assistant', content: "I'm here for you even when the connection isn't. Try some deep breathing from the tips below.", error: true }]);
        } finally { setIsAnalyzing(false); }
    };

    const handleChat = async (e) => {
        e.preventDefault();
        const msg = input.trim();
        if (!msg) return;
        setInput('');
        setMessages(p => [...p, { role: 'user', content: msg }]);
        setChatLoading(true);
        try {
            const data = await callMedibot(msg);
            setMessages(p => [...p, { role: 'assistant', content: data.reply, note: data.note }]);
        } catch {
            setMessages(p => [...p, { role: 'assistant', content: "For immediate support, call iCall: 9152987821 (Mon-Sat 8am-10pm)", error: true }]);
        } finally { setChatLoading(false); }
    };

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Header */}
            <div>
                <div className="flex items-center gap-3 mb-1">
                    <div className="p-2.5 bg-gradient-to-br from-purple-400 to-purple-600 rounded-xl shadow-sm shadow-purple-200">
                        <Brain className="h-5 w-5 text-white" />
                    </div>
                    <h1 className="section-title">MindCare AI</h1>
                    <span className="badge-purple text-xs">🔒 Private</span>
                </div>
                <p className="section-sub ml-14">Your compassionate mental wellness companion — always here to listen</p>
            </div>

            <div className="grid lg:grid-cols-5 gap-6">
                {/* Left Column */}
                <div className="lg:col-span-2 space-y-5">
                    {/* Mood Tracker */}
                    <div className="card">
                        <h2 className="font-bold text-slate-800 mb-4 text-sm flex items-center gap-2">
                            <span className="w-1 h-4 bg-purple-500 rounded-full inline-block" /> Today's Mood
                        </h2>
                        <div className="flex flex-col items-center mb-5">
                            <div className="text-5xl mb-1 transition-all duration-300" style={{ filter: 'drop-shadow(0 2px 8px rgba(0,0,0,0.1))' }}>{currentMood.emoji}</div>
                            <p className="font-bold text-slate-900" style={{ color: currentMood.color }}>{currentMood.label}</p>
                            <p className="text-xs text-slate-400">{currentMood.score} / 10</p>
                        </div>
                        <div className="px-2">
                            <input type="range" min="1" max="10" value={mood} onChange={e => setMood(+e.target.value)}
                                className="w-full cursor-pointer" style={{ accentColor: currentMood.color }} />
                            <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                                <span>😭 Low</span><span>🤩 Amazing</span>
                            </div>
                        </div>
                        {/* Mood emoji row */}
                        <div className="flex justify-between mt-4 px-1">
                            {MOOD_OPTIONS.filter((_, i) => i % 3 === 0 || i === 9).map(m => (
                                <button key={m.score} onClick={() => setMood(m.score)}
                                    className={`text-lg transition-transform hover:scale-125 ${mood === m.score ? 'scale-125' : 'opacity-50'}`}
                                    title={m.label}>
                                    {m.emoji}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Journal */}
                    <div className="card">
                        <h2 className="font-bold text-slate-800 mb-3 text-sm flex items-center gap-2">
                            <BookOpen className="h-4 w-4 text-purple-500" /> Daily Journal
                        </h2>
                        <p className="text-xs text-slate-400 italic mb-2">This is your safe space. Write freely...</p>
                        <textarea value={journal} onChange={e => setJournal(e.target.value)} rows={4}
                            placeholder="How are you feeling today?"
                            className="input-field resize-none mb-3" />
                        <button onClick={handleAnalyze} disabled={!journal.trim() || isAnalyzing}
                            className="w-full py-2.5 bg-gradient-to-r from-purple-500 to-violet-600 text-white font-bold rounded-xl flex items-center justify-center gap-2 disabled:opacity-50 hover:opacity-90 transition-opacity shadow-sm">
                            {isAnalyzing ? <><Loader2 className="h-4 w-4 animate-spin" /> Analyzing...</> : <><Brain className="h-4 w-4" /> Analyze My Mood</>}
                        </button>
                    </div>

                    {/* Coping Tips */}
                    <div className="card">
                        <h2 className="font-bold text-slate-800 mb-3 text-sm flex items-center gap-2">
                            <HeartHandshake className="h-4 w-4 text-purple-500" /> Quick Relief
                        </h2>
                        <div className="space-y-2">
                            {COPING_TIPS.map((tip, i) => (
                                <div key={i} className="flex gap-3 p-2.5 rounded-xl hover:bg-purple-50 transition-colors cursor-default">
                                    <span className="text-xl shrink-0">{tip.icon}</span>
                                    <div>
                                        <p className="text-sm font-semibold text-slate-800">{tip.title}</p>
                                        <p className="text-xs text-slate-500">{tip.desc}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Chat */}
                <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col" style={{ height: '640px' }}>
                    {/* Chat header */}
                    <div className="p-4 border-b border-slate-100 bg-gradient-to-r from-purple-50 to-violet-50 rounded-t-2xl flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="relative">
                                <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-violet-600 rounded-xl flex items-center justify-center shadow-sm">
                                    <Brain className="h-5 w-5 text-white" />
                                </div>
                                <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-teal-400 rounded-full border-2 border-white" />
                            </div>
                            <div>
                                <p className="font-bold text-slate-900">MindCare AI</p>
                                <p className="text-xs text-slate-500 flex items-center gap-1">
                                    <span className="w-1.5 h-1.5 bg-teal-400 rounded-full animate-pulse" /> Empathetic · Always Available
                                </p>
                            </div>
                        </div>
                        <div className="text-xs bg-purple-100 text-purple-700 px-2.5 py-1 rounded-full font-semibold">
                            🔒 Confidential
                        </div>
                    </div>

                    {/* Messages */}
                    <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50/50">
                        {/* Quick suggestions */}
                        {messages.length === 1 && (
                            <div className="flex flex-wrap gap-2 mb-2 animate-fade-in">
                                {SUGGESTIONS.map((s, i) => (
                                    <button key={i} onClick={() => { setInput(s); }}
                                        className="text-xs px-3 py-2 bg-white border border-purple-200 text-purple-700 rounded-xl hover:bg-purple-50 transition-colors font-medium">
                                        {s}
                                    </button>
                                ))}
                            </div>
                        )}

                        {messages.map((msg, idx) => (
                            <div key={idx} className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''} animate-slide-up`}>
                                <div className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center shadow-sm text-sm
                                    ${msg.role === 'user' ? 'bg-gradient-to-br from-slate-600 to-slate-800 text-white' : 'bg-gradient-to-br from-purple-500 to-violet-600 text-white'}`}>
                                    {msg.role === 'user' ? '🙋' : <Brain className="h-4 w-4" />}
                                </div>
                                <div className={`max-w-[80%] ${msg.role === 'user' ? 'items-end flex flex-col' : ''}`}>
                                    <div className={
                                        msg.role === 'user' ? 'bg-gradient-to-br from-purple-500 to-violet-600 text-white rounded-2xl rounded-tr-sm px-4 py-3 text-sm shadow-sm'
                                            : msg.error ? 'bg-rose-50 text-rose-700 border border-rose-100 rounded-2xl rounded-tl-sm px-4 py-3 text-sm'
                                                : 'bg-white text-slate-800 rounded-2xl rounded-tl-sm px-4 py-3 text-sm border border-slate-200 shadow-sm'
                                    }>
                                        {msg.content.split('\n').map((line, i) => <span key={i} className="block">{line || <br />}</span>)}
                                    </div>
                                    {msg.note && <p className="text-[10px] text-slate-400 italic mt-1 pl-1">{msg.note}</p>}
                                </div>
                            </div>
                        ))}

                        {chatLoading && (
                            <div className="flex gap-3 animate-fade-in">
                                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-500 to-violet-600 flex items-center justify-center shadow-sm shrink-0">
                                    <Brain className="h-4 w-4 text-white" />
                                </div>
                                <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-1.5 shadow-sm">
                                    {[0, 1, 2].map(i => (
                                        <div key={i} className="w-2 h-2 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Input */}
                    <div className="p-4 border-t border-slate-100 bg-white rounded-b-2xl space-y-2">
                        <form onSubmit={handleChat} className="flex gap-2">
                            <input type="text" value={input} onChange={e => setInput(e.target.value)}
                                placeholder="Talk to MindCare AI..."
                                disabled={chatLoading}
                                className="flex-1 input-field focus:border-purple-400 focus:ring-purple-100" />
                            <button type="submit" disabled={!input.trim() || chatLoading}
                                className="p-3 bg-gradient-to-br from-purple-500 to-violet-600 text-white rounded-xl hover:opacity-90 disabled:opacity-50 transition-all shadow-sm">
                                <Send className="h-4 w-4" />
                            </button>
                        </form>
                        <div className="flex items-center gap-2 justify-center">
                            <Phone className="h-3 w-3 text-slate-400" />
                            <p className="text-[10px] text-slate-400">
                                Crisis support: <a href="tel:9152987821" className="font-bold text-purple-600 hover:underline">iCall 9152987821</a> · Mon-Sat 8am-10pm
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
