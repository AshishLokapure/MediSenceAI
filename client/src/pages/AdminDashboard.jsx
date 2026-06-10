import { useState, useEffect } from 'react';
import { Users, ShieldCheck, Activity, Search, Edit2 } from 'lucide-react';
import axios from 'axios';

const API_URL = 'http://localhost:5000/api';

export const AdminDashboard = () => {
    const [stats, setStats] = useState(null);
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchAdminData = async () => {
            try {
                const token = localStorage.getItem('token');
                const headers = { Authorization: `Bearer ${token}` };

                const [statsRes, usersRes] = await Promise.all([
                    axios.get(`${API_URL}/admin/stats`, { headers }),
                    axios.get(`${API_URL}/admin/users`, { headers })
                ]);

                setStats(statsRes.data);
                setUsers(usersRes.data.users);
            } catch (err) {
                console.error("Failed to fetch admin data", err);
            } finally {
                setLoading(false);
            }
        };

        fetchAdminData();
    }, []);

    const toggleUserStatus = async (userId, currentStatus) => {
        try {
            const token = localStorage.getItem('token');
            await axios.put(`${API_URL}/admin/users/${userId}/toggle`, {}, {
                headers: { Authorization: `Bearer ${token}` }
            });

            // Update local state
            setUsers(users.map(u => u._id === userId ? { ...u, isActive: !currentStatus } : u));
        } catch (err) {
            alert('Failed to update user status');
        }
    };

    if (loading) return <div className="p-8 text-slate-500 animate-pulse">Loading Platform Statistics...</div>;

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl font-bold text-slate-900">Platform Administration</h1>
                <p className="text-slate-500">System overview and user management.</p>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="card border-l-4 border-l-brand-500 p-5">
                    <p className="text-sm font-medium text-slate-500 mb-1">Total Users</p>
                    <h3 className="text-3xl font-black text-slate-900">{stats?.users || 0}</h3>
                </div>
                <div className="card border-l-4 border-l-blue-500 p-5">
                    <p className="text-sm font-medium text-slate-500 mb-1">Patient Accounts</p>
                    <h3 className="text-3xl font-black text-slate-900">{stats?.patients || 0}</h3>
                </div>
                <div className="card border-l-4 border-l-rose-500 p-5">
                    <p className="text-sm font-medium text-slate-500 mb-1">Medical Stores</p>
                    <h3 className="text-3xl font-black text-slate-900">{stats?.pharmacies || 0}</h3>
                </div>
                <div className="card border-l-4 border-l-teal-500 p-5">
                    <p className="text-sm font-medium text-slate-500 mb-1">Reports Processed</p>
                    <h3 className="text-3xl font-black text-slate-900">{stats?.reports || 0}</h3>
                </div>
            </div>

            {/* User Management */}
            <div className="card">
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-lg font-bold text-slate-900">User Directory</h2>

                    <div className="relative w-64">
                        <Search className="absolute left-3 top-2h-4 w-4 text-slate-400 mt-2.5" />
                        <input
                            type="text"
                            placeholder="Search users..."
                            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:bg-white focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none"
                        />
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm text-slate-600">
                        <thead className="text-xs uppercase bg-slate-50 text-slate-500 border-y border-slate-200">
                            <tr>
                                <th className="px-4 py-3 font-semibold">User</th>
                                <th className="px-4 py-3 font-semibold">Role</th>
                                <th className="px-4 py-3 font-semibold">Joined At</th>
                                <th className="px-4 py-3 font-semibold text-center">Status</th>
                                <th className="px-4 py-3 font-semibold text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {users.map(u => (
                                <tr key={u._id} className="hover:bg-slate-50">
                                    <td className="px-4 py-3">
                                        <div className="font-medium text-slate-900">{u.name}</div>
                                        <div className="text-xs text-slate-500">{u.email}</div>
                                    </td>
                                    <td className="px-4 py-3">
                                        <span className={`px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider ${u.role === 'admin' ? 'bg-purple-100 text-purple-700' :
                                                u.role === 'pharmacy' ? 'bg-blue-100 text-blue-700' :
                                                    'bg-slate-100 text-slate-700'
                                            }`}>
                                            {u.role}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3 text-slate-500">
                                        {new Date(u.createdAt).toLocaleDateString()}
                                    </td>
                                    <td className="px-4 py-3 text-center">
                                        <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-bold uppercase ${u.isActive ? 'text-teal-700 bg-teal-50' : 'text-slate-500 bg-slate-100'
                                            }`}>
                                            <span className={`w-1.5 h-1.5 rounded-full ${u.isActive ? 'bg-teal-500' : 'bg-slate-400'}`}></span>
                                            {u.isActive ? 'Active' : 'Inactive'}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                        <button
                                            onClick={() => toggleUserStatus(u._id, u.isActive)}
                                            className={`text-xs font-medium px-3 py-1.5 rounded border transition-colors ${u.isActive
                                                    ? 'border-slate-200 text-slate-600 hover:bg-red-50 hover:text-red-700 hover:border-red-200'
                                                    : 'border-slate-200 text-slate-600 hover:bg-teal-50 hover:text-teal-700 hover:border-teal-200'
                                                }`}
                                        >
                                            {u.isActive ? 'Deactivate' : 'Activate'}
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};
