import { useEffect, useState } from 'react';
import {
    Building2, MapPin, Phone, FileBadge, Clock3, Save, Loader2,
    Package2, Plus, Trash2, PencilLine, ShieldCheck, IndianRupee, Pill
} from 'lucide-react';
import api from '../utils/axiosInstance';

const emptyProfile = {
    name: '',
    address: '',
    phone: '',
    licenseNumber: '',
    openHours: '8am - 10pm',
    isOpen: true,
    location: { lat: '', lng: '' },
};

const emptyMedicine = {
    name: '',
    brand: '',
    price: '',
    stock_count: '',
    available: true,
};

export const PharmacyDashboard = () => {
    const [profile, setProfile] = useState(emptyProfile);
    const [medicines, setMedicines] = useState([]);
    const [draft, setDraft] = useState(emptyMedicine);
    const [loading, setLoading] = useState(true);
    const [savingProfile, setSavingProfile] = useState(false);
    const [savingMedicine, setSavingMedicine] = useState(false);
    const [savingRow, setSavingRow] = useState(null);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        const load = async () => {
            try {
                const { data } = await api.get('/api/pharmacy/profile');
                if (data.pharmacy) {
                    setProfile({
                        name: data.pharmacy.name || '',
                        address: data.pharmacy.address || '',
                        phone: data.pharmacy.phone || '',
                        licenseNumber: data.pharmacy.licenseNumber || '',
                        openHours: data.pharmacy.openHours || '8am - 10pm',
                        isOpen: data.pharmacy.isOpen ?? true,
                        location: {
                            lat: data.pharmacy.location?.lat ?? '',
                            lng: data.pharmacy.location?.lng ?? '',
                        },
                    });
                    setMedicines(data.pharmacy.medicines || []);
                }
            } catch (err) {
                setError(err.response?.data?.message || 'Could not load medical store profile.');
            } finally {
                setLoading(false);
            }
        };
        load();
    }, []);

    const refreshFromProfile = (pharmacy) => {
        if (!pharmacy) return;
        setProfile({
            name: pharmacy.name || '',
            address: pharmacy.address || '',
            phone: pharmacy.phone || '',
            licenseNumber: pharmacy.licenseNumber || '',
            openHours: pharmacy.openHours || '8am - 10pm',
            isOpen: pharmacy.isOpen ?? true,
            location: {
                lat: pharmacy.location?.lat ?? '',
                lng: pharmacy.location?.lng ?? '',
            },
        });
        setMedicines(pharmacy.medicines || []);
    };

    const handleUseCurrentLocation = () => {
        setError('');
        navigator.geolocation.getCurrentPosition(
            (position) => {
                setProfile((prev) => ({
                    ...prev,
                    location: {
                        lat: position.coords.latitude.toFixed(6),
                        lng: position.coords.longitude.toFixed(6),
                    },
                }));
            },
            () => setError('Unable to fetch your current location. Please enter coordinates manually.'),
            { timeout: 8000, enableHighAccuracy: true }
        );
    };

    const handleSaveProfile = async (e) => {
        e.preventDefault();
        setSavingProfile(true);
        setError('');
        setMessage('');
        try {
            const payload = {
                ...profile,
                location: {
                    lat: Number(profile.location.lat),
                    lng: Number(profile.location.lng),
                },
            };
            const { data } = await api.put('/api/pharmacy/profile', payload);
            refreshFromProfile(data.pharmacy);
            setMessage(data.message || 'Medical store profile saved.');
        } catch (err) {
            setError(err.response?.data?.message || 'Could not save store profile.');
        } finally {
            setSavingProfile(false);
        }
    };

    const handleAddMedicine = async (e) => {
        e.preventDefault();
        setSavingMedicine(true);
        setError('');
        setMessage('');
        try {
            const { data } = await api.post('/api/pharmacy/inventory', {
                ...draft,
                price: Number(draft.price),
                stock_count: Number(draft.stock_count || 0),
            });
            refreshFromProfile(data.pharmacy);
            setDraft(emptyMedicine);
            setMessage(data.message || 'Medicine added.');
        } catch (err) {
            setError(err.response?.data?.message || 'Could not add medicine.');
        } finally {
            setSavingMedicine(false);
        }
    };

    const updateMedicineField = (index, field, value) => {
        setMedicines((prev) => prev.map((item, i) => (i === index ? { ...item, [field]: value } : item)));
    };

    const handleSaveMedicine = async (index) => {
        setSavingRow(index);
        setError('');
        setMessage('');
        try {
            const item = medicines[index];
            const { data } = await api.patch(`/api/pharmacy/inventory/${index}`, {
                ...item,
                price: Number(item.price),
                stock_count: Number(item.stock_count || 0),
            });
            refreshFromProfile(data.pharmacy);
            setMessage(data.message || 'Medicine updated.');
        } catch (err) {
            setError(err.response?.data?.message || 'Could not update medicine.');
        } finally {
            setSavingRow(null);
        }
    };

    const handleDeleteMedicine = async (index) => {
        setError('');
        setMessage('');
        try {
            const { data } = await api.delete(`/api/pharmacy/inventory/${index}`);
            refreshFromProfile(data.pharmacy);
            setMessage(data.message || 'Medicine removed.');
        } catch (err) {
            setError(err.response?.data?.message || 'Could not remove medicine.');
        }
    };

    if (loading) {
        return <div className="flex items-center justify-center p-12"><Loader2 className="h-7 w-7 animate-spin text-teal-600" /></div>;
    }

    const totalAvailable = medicines.filter((item) => item.available).length;

    return (
        <div className="space-y-6">
            <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                    <div className="flex items-center gap-3 mb-1">
                        <div className="p-2.5 bg-gradient-to-br from-teal-500 to-cyan-600 rounded-xl shadow-sm shadow-teal-200">
                            <Building2 className="h-5 w-5 text-white" />
                        </div>
                        <h1 className="section-title">Medical Store Dashboard</h1>
                    </div>
                    <p className="section-sub">Register your store, save coordinates, and keep medicine prices updated for patient recommendations.</p>
                </div>
                <div className="flex items-center gap-2 text-xs font-semibold px-3 py-2 rounded-xl bg-teal-50 border border-teal-200 text-teal-700">
                    <ShieldCheck className="h-4 w-4" />
                    {profile.name ? 'Store profile ready' : 'Set up your store profile'}
                </div>
            </div>

            {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
            {message && <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-700">{message}</div>}

            <div className="grid lg:grid-cols-3 gap-4">
                <div className="card">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Inventory</p>
                    <p className="mt-2 text-3xl font-extrabold text-slate-900">{medicines.length}</p>
                    <p className="text-sm text-slate-500 mt-1">Medicines listed in your store.</p>
                </div>
                <div className="card">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Available Now</p>
                    <p className="mt-2 text-3xl font-extrabold text-slate-900">{totalAvailable}</p>
                    <p className="text-sm text-slate-500 mt-1">Visible to nearby patients.</p>
                </div>
                <div className="card">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Coordinates</p>
                    <p className="mt-2 text-lg font-bold text-slate-900">{profile.location.lat || '--'}, {profile.location.lng || '--'}</p>
                    <p className="text-sm text-slate-500 mt-1">Used to rank your store for nearby searches.</p>
                </div>
            </div>

            <div className="grid xl:grid-cols-5 gap-6">
                <div className="xl:col-span-2 card">
                    <div className="flex items-center gap-2 mb-4">
                        <MapPin className="h-4 w-4 text-teal-600" />
                        <h2 className="font-bold text-slate-900">Store Profile</h2>
                    </div>
                    <form className="space-y-4" onSubmit={handleSaveProfile}>
                        <div>
                            <label className="label">Medical Store Name</label>
                            <div className="relative">
                                <Building2 className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                <input className="input-field pl-10" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} required />
                            </div>
                        </div>
                        <div>
                            <label className="label">Address</label>
                            <textarea className="input-field min-h-[88px]" value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} required />
                        </div>
                        <div className="grid sm:grid-cols-2 gap-3">
                            <div>
                                <label className="label">Phone</label>
                                <div className="relative">
                                    <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                    <input className="input-field pl-10" value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
                                </div>
                            </div>
                            <div>
                                <label className="label">License Number</label>
                                <div className="relative">
                                    <FileBadge className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                    <input className="input-field pl-10" value={profile.licenseNumber} onChange={(e) => setProfile({ ...profile, licenseNumber: e.target.value })} />
                                </div>
                            </div>
                        </div>
                        <div className="grid sm:grid-cols-2 gap-3">
                            <div>
                                <label className="label">Latitude</label>
                                <input className="input-field" value={profile.location.lat} onChange={(e) => setProfile({ ...profile, location: { ...profile.location, lat: e.target.value } })} required />
                            </div>
                            <div>
                                <label className="label">Longitude</label>
                                <input className="input-field" value={profile.location.lng} onChange={(e) => setProfile({ ...profile, location: { ...profile.location, lng: e.target.value } })} required />
                            </div>
                        </div>
                        <div className="grid sm:grid-cols-2 gap-3">
                            <div>
                                <label className="label">Opening Hours</label>
                                <div className="relative">
                                    <Clock3 className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                    <input className="input-field pl-10" value={profile.openHours} onChange={(e) => setProfile({ ...profile, openHours: e.target.value })} />
                                </div>
                            </div>
                            <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 mt-7">
                                <input type="checkbox" checked={profile.isOpen} onChange={(e) => setProfile({ ...profile, isOpen: e.target.checked })} className="accent-teal-600" />
                                <span className="text-sm font-semibold text-slate-700">Store currently open</span>
                            </label>
                        </div>
                        <div className="flex gap-3 flex-wrap pt-1">
                            <button type="button" onClick={handleUseCurrentLocation} className="px-4 py-2.5 rounded-xl border border-teal-200 bg-teal-50 text-teal-700 font-semibold text-sm hover:bg-teal-100 transition-colors">
                                Use Current Coordinates
                            </button>
                            <button type="submit" disabled={savingProfile} className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-teal-600 text-white font-semibold text-sm flex items-center gap-2 disabled:opacity-60">
                                {savingProfile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                Save Store Profile
                            </button>
                        </div>
                    </form>
                </div>

                <div className="xl:col-span-3 space-y-6">
                    <div className="card">
                        <div className="flex items-center gap-2 mb-4">
                            <Plus className="h-4 w-4 text-amber-600" />
                            <h2 className="font-bold text-slate-900">Add Medicine</h2>
                        </div>
                        <form className="grid md:grid-cols-2 xl:grid-cols-5 gap-3" onSubmit={handleAddMedicine}>
                            <input className="input-field" placeholder="Medicine name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} required />
                            <input className="input-field" placeholder="Brand" value={draft.brand} onChange={(e) => setDraft({ ...draft, brand: e.target.value })} />
                            <input className="input-field" placeholder="Price" type="number" min="0" step="0.01" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} required />
                            <input className="input-field" placeholder="Stock count" type="number" min="0" value={draft.stock_count} onChange={(e) => setDraft({ ...draft, stock_count: e.target.value })} />
                            <div className="flex items-center gap-3">
                                <label className="flex items-center gap-2 text-sm text-slate-600">
                                    <input type="checkbox" checked={draft.available} onChange={(e) => setDraft({ ...draft, available: e.target.checked })} className="accent-teal-600" />
                                    Available
                                </label>
                                <button type="submit" disabled={savingMedicine} className="ml-auto px-4 py-2.5 rounded-xl bg-amber-500 text-white font-semibold text-sm flex items-center gap-2 disabled:opacity-60">
                                    {savingMedicine ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                                    Add
                                </button>
                            </div>
                        </form>
                    </div>

                    <div className="card">
                        <div className="flex items-center gap-2 mb-4">
                            <Package2 className="h-4 w-4 text-teal-600" />
                            <h2 className="font-bold text-slate-900">Inventory Manager</h2>
                        </div>

                        {medicines.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-slate-500">
                                Add your first medicine to start appearing in nearby patient searches.
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {medicines.map((item, index) => (
                                    <div key={`${item.name}-${index}`} className="grid xl:grid-cols-[1.2fr_1fr_0.7fr_0.7fr_auto] gap-3 rounded-2xl border border-slate-200 p-4 bg-slate-50">
                                        <div>
                                            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Medicine</label>
                                            <div className="relative mt-1">
                                                <Pill className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                                <input className="input-field pl-10" value={item.name} onChange={(e) => updateMedicineField(index, 'name', e.target.value)} />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Brand</label>
                                            <input className="input-field mt-1" value={item.brand || ''} onChange={(e) => updateMedicineField(index, 'brand', e.target.value)} />
                                        </div>
                                        <div>
                                            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Price</label>
                                            <div className="relative mt-1">
                                                <IndianRupee className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                                <input className="input-field pl-10" type="number" min="0" step="0.01" value={item.price} onChange={(e) => updateMedicineField(index, 'price', e.target.value)} />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Stock</label>
                                            <input className="input-field mt-1" type="number" min="0" value={item.stock_count} onChange={(e) => updateMedicineField(index, 'stock_count', e.target.value)} />
                                        </div>
                                        <div className="flex flex-col justify-end gap-2">
                                            <label className="flex items-center gap-2 text-sm text-slate-600">
                                                <input type="checkbox" checked={item.available !== false} onChange={(e) => updateMedicineField(index, 'available', e.target.checked)} className="accent-teal-600" />
                                                Available
                                            </label>
                                            <div className="flex gap-2">
                                                <button type="button" onClick={() => handleSaveMedicine(index)} disabled={savingRow === index} className="px-3 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold flex items-center gap-2 disabled:opacity-60">
                                                    {savingRow === index ? <Loader2 className="h-4 w-4 animate-spin" /> : <PencilLine className="h-4 w-4" />}
                                                    Save
                                                </button>
                                                <button type="button" onClick={() => handleDeleteMedicine(index)} className="px-3 py-2 rounded-xl bg-rose-50 text-rose-600 text-sm font-semibold border border-rose-200 flex items-center gap-2">
                                                    <Trash2 className="h-4 w-4" />
                                                    Delete
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
