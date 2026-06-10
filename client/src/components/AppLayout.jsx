import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
    LayoutDashboard, Activity, ShieldAlert, MessageSquare, Brain,
    Pill, FileText, LogOut, ChevronRight, Bell, Search,
    Menu, X, Heart, Users, BarChart3, Lock, Loader2, Key, CheckCircle, Eye, EyeOff, Building2
} from 'lucide-react';
import axios from 'axios';

const PATIENT_NAV = [
    { name: 'Dashboard', path: '/patient', icon: LayoutDashboard, desc: 'Health Overview' },
    { name: 'AI Diagnostics', path: '/diagnostic', icon: Activity, desc: 'Image Analysis' },
    { name: 'Risk Analyzer', path: '/risk', icon: ShieldAlert, desc: 'Disease Prediction' },
    { name: 'MediBot', path: '/medibot', icon: MessageSquare, desc: 'AI Doctor Chat' },
    { name: 'Diet & Exercise', path: '/diet-exercise', icon: Activity, desc: 'Wellness Planner' },
    { name: 'Medicine Finder', path: '/medicine', icon: Pill, desc: 'Nearby Pharmacies' },
    { name: 'Health Records', path: '/records', icon: FileText, desc: 'Your Documents' },
];

const ADMIN_NAV = [
    { name: 'Dashboard', path: '/admin', icon: LayoutDashboard, desc: 'Overview' },
    { name: 'Users', path: '/admin/users', icon: Users, desc: 'User Management' },
    { name: 'System Stats', path: '/admin/stats', icon: BarChart3, desc: 'Analytics' },
];

const PHARMACY_NAV = [
    { name: 'Dashboard', path: '/pharmacy', icon: Building2, desc: 'Store profile & inventory' },
];

const BASE_DASHBOARD_PATHS = ['/patient', '/admin', '/pharmacy'];

const NAV_MAP = { patient: PATIENT_NAV, admin: ADMIN_NAV, pharmacy: PHARMACY_NAV };

const Sidebar = ({ user, currentPath, isOpen, onClose }) => {
    const { logout } = useAuth();
    const navigate = useNavigate();
    const items = NAV_MAP[user?.role] || PATIENT_NAV;

    const handleLogout = () => { logout(); navigate('/'); };

    return (
        <>
            {/* Mobile overlay */}
            {isOpen && (
                <div className="fixed inset-0 bg-black/50 z-30 lg:hidden" onClick={onClose} />
            )}

            <aside className={`
                fixed top-0 left-0 h-full z-40 w-64 sidebar-bg flex flex-col
                transition-transform duration-300 ease-in-out
                ${isOpen ? 'translate-x-0' : '-translate-x-full'}
                lg:translate-x-0 lg:static lg:z-auto
            `}>
                {/* Logo */}
                <div className="p-5 border-b border-white/10">
                    <Link to="/" className="flex items-center gap-2.5" onClick={onClose}>
                        <div className="w-8 h-8 bg-gradient-to-br from-teal-400 to-teal-600 rounded-xl flex items-center justify-center shadow-lg shadow-teal-500/30">
                            <Heart className="h-4.5 w-4.5 text-white" strokeWidth={2.5} />
                        </div>
                        <div>
                            <span className="text-white font-bold text-lg tracking-tight">MediSense</span>
                            <span className="text-teal-400 font-bold text-lg ml-0.5">AI</span>
                        </div>
                    </Link>
                </div>

                {/* User pill */}
                <div className="px-4 py-4 border-b border-white/10">
                    <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/5 border border-white/10">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-400 to-cyan-500 flex items-center justify-center text-white font-bold text-sm shadow-sm shrink-0">
                            {user?.name?.[0]?.toUpperCase() || 'U'}
                        </div>
                        <div className="min-w-0">
                            <p className="text-white text-sm font-semibold truncate">{user?.name || 'User'}</p>
                            <p className="text-teal-400 text-xs capitalize">{user?.role || 'patient'}</p>
                        </div>
                    </div>
                </div>

                {/* Navigation */}
                <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
                    <p className="text-white/30 text-[10px] font-bold uppercase tracking-wider px-3 mb-3">Navigation</p>
                    {items.map((item) => {
                        const Icon = item.icon;
                        const isActive = currentPath === item.path ||
                            (!BASE_DASHBOARD_PATHS.includes(item.path) && currentPath.startsWith(item.path));
                        return (
                            <Link
                                key={item.path}
                                to={item.path}
                                onClick={onClose}
                                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 group ${isActive
                                    ? 'bg-gradient-to-r from-teal-500 to-teal-600 text-white shadow-sm shadow-teal-500/30'
                                    : 'text-white/60 hover:text-white hover:bg-white/8'
                                    }`}
                                style={!isActive ? { '--tw-bg-opacity': 0.08 } : {}}
                            >
                                <Icon className={`h-4.5 w-4.5 shrink-0 ${isActive ? 'text-white' : 'text-white/50 group-hover:text-white'}`} />
                                <div className="flex-1 min-w-0">
                                    <span className="block">{item.name}</span>
                                    {!isActive && (
                                        <span className="text-[10px] text-white/30 group-hover:text-white/50">{item.desc}</span>
                                    )}
                                </div>
                                {isActive && <ChevronRight className="h-3.5 w-3.5 text-white/70 shrink-0" />}
                            </Link>
                        );
                    })}
                </nav>

                {/* Bottom actions */}
                <div className="p-4 border-t border-white/10 space-y-1">
                    <button
                        onClick={handleLogout}
                        className="flex items-center gap-3 px-3 py-2.5 w-full rounded-xl text-sm font-medium text-white/50 hover:text-rose-400 hover:bg-rose-500/10 transition-all duration-200"
                    >
                        <LogOut className="h-4.5 w-4.5" />
                        Sign Out
                    </button>
                </div>
            </aside>
        </>
    );
};

const UpdatePasswordModal = ({ isOpen, onClose }) => {
    const { user } = useAuth();
    const [formData, setFormData] = useState({ email: '', oldPassword: '', newPassword: '', confirmPassword: '' });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [showPassword, setShowPassword] = useState(false);

    if (!isOpen) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError(''); setSuccess('');

        if (formData.email !== user?.email) {
            return setError('Email does not match your account');
        }
        if (formData.newPassword !== formData.confirmPassword) {
            return setError('New passwords do not match');
        }
        if (formData.newPassword.length < 6) {
            return setError('Password must be at least 6 characters');
        }

        setLoading(true);
        try {
            const token = localStorage.getItem('token');
            await axios.post('http://localhost:5000/api/auth/update-password',
                { oldPassword: formData.oldPassword, newPassword: formData.newPassword },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            setSuccess('Password updated successfully!');
            setTimeout(() => {
                onClose();
                setFormData({ email: '', oldPassword: '', newPassword: '', confirmPassword: '' });
                setSuccess('');
            }, 2000);
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to update password');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
            <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden">
                <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-teal-100 rounded-xl text-teal-600">
                            <Key className="h-5 w-5" />
                        </div>
                        <h2 className="font-bold text-slate-900 text-lg">Update Password</h2>
                    </div>
                    <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors">
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="p-6">
                    {error && <div className="mb-4 p-3 bg-rose-50 text-rose-600 text-sm rounded-xl border border-rose-100 flex items-center gap-2"><ShieldAlert className="h-4 w-4 shrink-0" /> {error}</div>}
                    {success && <div className="mb-4 p-3 bg-teal-50 text-teal-600 text-sm rounded-xl border border-teal-100 flex items-center gap-2"><CheckCircle className="h-4 w-4 shrink-0" /> {success}</div>}

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <label className="label">Account Email</label>
                            <input type="email" required className="input-field" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} placeholder="you@example.com" />
                        </div>
                        <div>
                            <label className="label">Current Password</label>
                            <div className="relative">
                                <input type={showPassword ? 'text' : 'password'} required className="input-field pr-10" value={formData.oldPassword} onChange={(e) => setFormData({ ...formData, oldPassword: e.target.value })} placeholder="••••••••" />
                                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                </button>
                            </div>
                        </div>
                        <div>
                            <label className="label">New Password</label>
                            <div className="relative">
                                <input type={showPassword ? 'text' : 'password'} required className="input-field pr-10" value={formData.newPassword} onChange={(e) => setFormData({ ...formData, newPassword: e.target.value })} placeholder="••••••••" />
                            </div>
                        </div>
                        <div>
                            <label className="label">Confirm New Password</label>
                            <div className="relative">
                                <input type={showPassword ? 'text' : 'password'} required className="input-field pr-10" value={formData.confirmPassword} onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })} placeholder="••••••••" />
                            </div>
                        </div>

                        <div className="pt-2 flex gap-3">
                            <button type="button" onClick={onClose} className="flex-1 py-2.5 px-4 bg-white border border-slate-200 text-slate-700 font-semibold rounded-xl hover:bg-slate-50 transition-colors">Cancel</button>
                            <button type="submit" disabled={loading} className="flex-1 py-2.5 px-4 bg-gradient-to-r from-teal-500 to-teal-600 text-white font-semibold rounded-xl hover:opacity-90 transition-opacity flex items-center justify-center gap-2 disabled:opacity-50">
                                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Update'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
};

const TopBar = ({ user, currentPath, onMenuClick }) => {
    const { logout } = useAuth();
    const navigate = useNavigate();
    const [profileOpen, setProfileOpen] = useState(false);
    const [pwdModalOpen, setPwdModalOpen] = useState(false);

    const items = NAV_MAP[user?.role] || PATIENT_NAV;
    const currentItem = items.find(i =>
        currentPath === i.path ||
        (!BASE_DASHBOARD_PATHS.includes(i.path) && currentPath.startsWith(i.path))
    );

    return (
        <>
            <header className="h-16 bg-white border-b border-slate-200/80 flex items-center px-6 gap-4 sticky top-0 z-20 shrink-0">
                {/* Mobile hamburger */}
                <button
                    onClick={onMenuClick}
                    className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-all lg:hidden"
                >
                    <Menu className="h-5 w-5" />
                </button>

                {/* Breadcrumb */}
                <div className="flex-1">
                    <div className="flex items-center gap-2 text-sm">
                        <span className="text-slate-400">MediSense AI</span>
                        <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
                        <span className="font-semibold text-slate-900">{currentItem?.name || 'Dashboard'}</span>
                    </div>
                    <p className="text-xs text-slate-400 leading-none mt-0.5 hidden sm:block">
                        {currentItem?.desc || 'Your health at a glance'}
                    </p>
                </div>

                {/* Search bar */}
                <div className="hidden md:flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 w-56 focus-within:border-teal-400 focus-within:ring-2 focus-within:ring-teal-100 transition-all">
                    <Search className="h-4 w-4 text-slate-400 shrink-0" />
                    <input
                        type="text"
                        placeholder="Search..."
                        className="bg-transparent text-sm text-slate-700 placeholder:text-slate-400 outline-none w-full"
                    />
                </div>

                {/* Notification bell */}
                <button className="relative p-2.5 rounded-xl text-slate-500 hover:text-teal-600 hover:bg-teal-50 transition-all">
                    <Bell className="h-5 w-5" />
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-teal-500 rounded-full border-2 border-white" />
                </button>

                {/* Avatar Dropdown */}
                <div className="relative">
                    <button
                        onClick={() => setProfileOpen(!profileOpen)}
                        className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-400 to-cyan-500 flex items-center justify-center text-white font-bold text-sm shadow-sm hover:shadow-teal-200 hover:shadow-md transition-shadow relative z-10"
                    >
                        {user?.name?.[0]?.toUpperCase() || 'U'}
                    </button>

                    {/* Dropdown Menu */}
                    {profileOpen && (
                        <>
                            <div className="fixed inset-0 z-0" onClick={() => setProfileOpen(false)} />
                            <div className="absolute right-0 mt-2 w-48 bg-white border border-slate-200 rounded-2xl shadow-xl shadow-slate-200/50 py-2 z-20 animate-fade-in-down origin-top-right">
                                <div className="px-4 py-2 border-b border-slate-100 mb-2">
                                    <p className="text-sm font-bold text-slate-900 truncate">{user?.name || 'User'}</p>
                                    <p className="text-xs text-slate-500 truncate">{user?.email || 'user@example.com'}</p>
                                </div>
                                <button
                                    className="w-full text-left px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-teal-600 transition-colors flex items-center gap-2"
                                    onClick={() => {
                                        setPwdModalOpen(true);
                                        setProfileOpen(false);
                                    }}
                                >
                                    <Lock className="h-4 w-4" /> Update Password
                                </button>
                                <button
                                    onClick={() => {
                                        setProfileOpen(false);
                                        logout();
                                        navigate('/');
                                    }}
                                    className="w-full text-left px-4 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-50 transition-colors flex items-center gap-2 mt-1"
                                >
                                    <LogOut className="h-4 w-4" /> Sign Out
                                </button>
                            </div>
                        </>
                    )}
                </div>
            </header>

            <UpdatePasswordModal isOpen={pwdModalOpen} onClose={() => setPwdModalOpen(false)} />
        </>
    );
};

export const AppLayout = ({ children }) => {
    const { user } = useAuth();
    const location = useLocation();
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const isPublicPage = ['/', '/login', '/signup'].includes(location.pathname);

    // Close sidebar on route change
    useEffect(() => { setSidebarOpen(false); }, [location.pathname]);

    if (isPublicPage) {
        return <main className="flex flex-col min-h-screen">{children}</main>;
    }

    return (
        <div className="flex h-screen overflow-hidden bg-slate-50">
            {user && (
                <Sidebar
                    user={user}
                    currentPath={location.pathname}
                    isOpen={sidebarOpen}
                    onClose={() => setSidebarOpen(false)}
                />
            )}

            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
                {user && (
                    <TopBar
                        user={user}
                        currentPath={location.pathname}
                        onMenuClick={() => setSidebarOpen(true)}
                    />
                )}
                <main className="flex-1 overflow-y-auto">
                    <div className="p-6 md:p-8 max-w-7xl mx-auto animate-fade-in">
                        {children}
                    </div>
                </main>
            </div>
        </div>
    );
};
