import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Heart, Mail, Lock, Loader2, ArrowRight, Eye, EyeOff, User, Building2 } from 'lucide-react';
import axios from 'axios';

const API_URL = 'http://localhost:5000/api';

export const Login = () => {
    const [formData, setFormData] = useState({ email: '', password: '', role: 'patient' });
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const { login } = useAuth();
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setIsLoading(true);
        try {
            const { data } = await axios.post(`${API_URL}/auth/login`, formData);
            login(data.user, data.accessToken);
            const redirects = { patient: '/patient', admin: '/admin', pharmacy: '/pharmacy' };
            navigate(redirects[data.user.role] || '/');
        } catch (err) {
            setError(err.response?.data?.message || 'Invalid email or password');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 via-teal-50/30 to-blue-50/20 flex items-center justify-center p-4">
            {/* Background decoration */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-96 h-96 bg-teal-100 rounded-full blur-3xl opacity-30 pointer-events-none" />

            <div className="w-full max-w-md relative">
                {/* Logo */}
                <div className="text-center mb-8">
                    <Link to="/" className="inline-flex items-center gap-2.5 mb-6">
                        <div className="w-10 h-10 bg-gradient-to-br from-teal-400 to-teal-600 rounded-xl flex items-center justify-center shadow-lg shadow-teal-200">
                            <Heart className="h-5 w-5 text-white" />
                        </div>
                        <span className="font-bold text-slate-900 text-xl">MediSense <span className="text-teal-600">AI</span></span>
                    </Link>
                    <h1 className="text-2xl font-extrabold text-slate-900">Welcome back</h1>
                    <p className="text-slate-500 text-sm mt-1">Sign in to your healthcare dashboard</p>
                </div>

                {/* Card */}
                <div className="bg-white border border-slate-200 rounded-3xl shadow-xl shadow-slate-200/50 p-8">
                    {error && (
                        <div className="mb-5 p-3.5 bg-rose-50 text-rose-700 text-sm rounded-xl border border-rose-200 flex items-center gap-2">
                            <span className="text-rose-500 shrink-0">⚠️</span> {error}
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-5">
                        {/* Role Selector */}
                        <div>
                            <label className="label">I am a</label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {[
                                    { value: 'patient', label: 'Patient', icon: User, desc: 'Personal health management' },
                                    { value: 'pharmacy', label: 'Medical Store', icon: Building2, desc: 'Manage store inventory' },
                                ].map(r => (
                                    <button
                                        key={r.value} type="button"
                                        onClick={() => setFormData({ ...formData, role: r.value })}
                                        className={`p-3.5 rounded-xl border-2 text-left transition-all duration-200 ${formData.role === r.value
                                            ? 'border-teal-400 bg-teal-50'
                                            : 'border-slate-200 hover:border-slate-300'}`}
                                    >
                                        <r.icon className={`h-4.5 w-4.5 mb-1.5 ${formData.role === r.value ? 'text-teal-600' : 'text-slate-400'}`} />
                                        <p className={`font-semibold text-sm ${formData.role === r.value ? 'text-teal-700' : 'text-slate-700'}`}>{r.label}</p>
                                        <p className="text-[10px] text-slate-400 mt-0.5 leading-tight">{r.desc}</p>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div>
                            <label className="label">Email Address</label>
                            <div className="relative">
                                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                <input
                                    type="email" required autoComplete="email"
                                    className="input-field pl-10"
                                    placeholder="you@example.com"
                                    value={formData.email}
                                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                />
                            </div>
                        </div>

                        <div>
                            <div className="flex justify-between items-center mb-2">
                                <label className="label mb-0">Password</label>
                                <button type="button" className="text-xs font-semibold text-teal-600 hover:text-teal-700">
                                    Forgot Password?
                                </button>
                            </div>
                            <div className="relative">
                                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                <input
                                    type={showPassword ? 'text' : 'password'} required autoComplete="current-password"
                                    className="input-field pl-10 pr-10"
                                    placeholder="••••••••"
                                    value={formData.password}
                                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none"
                                >
                                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                </button>
                            </div>
                        </div>

                        <div className="pt-2">
                            <button
                                type="submit" disabled={isLoading}
                                className="w-full py-3 bg-gradient-to-r from-teal-500 to-teal-600 text-white font-bold rounded-xl flex items-center justify-center gap-2 hover:opacity-90 transition-opacity shadow-sm hover:shadow-teal-200 hover:shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {isLoading ? (
                                    <><Loader2 className="h-4 w-4 animate-spin" /> Signing in...</>
                                ) : (
                                    <>Sign In <ArrowRight className="h-4 w-4" /></>
                                )}
                            </button>
                        </div>
                    </form>

                    <p className="mt-6 text-center text-sm text-slate-500">
                        Don't have an account?{' '}
                        <Link to="/signup" className="font-semibold text-teal-600 hover:text-teal-700">
                            Create free account →
                        </Link>
                    </p>
                </div>

                <p className="text-center text-xs text-slate-400 mt-6">
                    By signing in, you agree to our terms and privacy policy.
                </p>
            </div>
        </div>
    );
};
