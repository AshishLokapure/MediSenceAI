const express = require('express');
const mongoose = require('mongoose');
const { body, validationResult } = require('express-validator');
const { auth, requireRole } = require('../middleware/auth.middleware');
const { memDb } = require('../db');

let PharmacyModel = null;
try { PharmacyModel = require('../models/Pharmacy'); } catch (_) { }

const router = express.Router();

const DEFAULT_MEDICINES = [
    { name: 'Paracetamol', brand: 'Dolo 650', price: 22, available: true, stock_count: 50 },
    { name: 'Metformin', brand: 'Glycomet 500', price: 42, available: true, stock_count: 40 },
    { name: 'Amlodipine', brand: 'Stamlo 5', price: 52, available: true, stock_count: 35 },
    { name: 'Telmisartan', brand: 'Telma 40', price: 92, available: true, stock_count: 25 },
    { name: 'Pantoprazole', brand: 'Pan 40', price: 38, available: true, stock_count: 30 },
];

function userId(req) {
    return req.user?._id?.toString?.() || req.user?.id?.toString?.() || String(req.user?._id || req.user?.id || '');
}

function makeMapsUrl(location) {
    return location?.lat && location?.lng ? `https://www.google.com/maps?q=${location.lat},${location.lng}` : '';
}

function normalizePharmacy(payload, ownerId) {
    const lat = Number(payload.location?.lat ?? payload.lat);
    const lng = Number(payload.location?.lng ?? payload.lng);
    return {
        ownerId,
        name: String(payload.name || '').trim(),
        address: String(payload.address || '').trim(),
        phone: String(payload.phone || '').trim(),
        licenseNumber: String(payload.licenseNumber || '').trim(),
        openHours: String(payload.openHours || '8am - 10pm').trim(),
        isOpen: payload.isOpen ?? true,
        location: { lat, lng },
        maps_url: payload.maps_url || makeMapsUrl({ lat, lng }),
        medicines: payload.medicines || DEFAULT_MEDICINES,
        last_updated: new Date(),
    };
}

function toPayload(pharmacy) {
    const p = pharmacy?.toObject ? pharmacy.toObject() : pharmacy;
    if (!p) return null;
    return {
        id: p._id?.toString?.() || p.id,
        ownerId: p.ownerId?.toString?.() || p.ownerId || '',
        name: p.name,
        address: p.address,
        phone: p.phone || '',
        licenseNumber: p.licenseNumber || '',
        location: p.location,
        maps_url: p.maps_url || makeMapsUrl(p.location),
        openHours: p.openHours || p.open_hours || '',
        isOpen: p.isOpen ?? p.is_open ?? true,
        verified: Boolean(p.verified),
        rating: p.rating || 4,
        medicines: (p.medicines || []).map((m, index) => ({
            id: m._id?.toString?.() || m.id || String(index),
            name: m.name,
            brand: m.brand || '',
            price: Number(m.price || 0),
            available: m.available !== false,
            stock_count: Number(m.stock_count || 0),
            last_updated: m.last_updated || p.last_updated,
        })),
    };
}

async function findOwnedPharmacy(ownerId) {
    if (PharmacyModel && mongoose.connection.readyState === 1) {
        const found = await PharmacyModel.findOne({ ownerId });
        if (found) return found;
    }
    return memDb.pharmacies.find(p => String(p.ownerId || '') === String(ownerId)) || null;
}

router.get('/profile', auth, requireRole('pharmacy', 'admin'), async (req, res) => {
    const pharmacy = await findOwnedPharmacy(userId(req));
    res.json({ pharmacy: toPayload(pharmacy) });
});

router.put('/profile',
    auth,
    requireRole('pharmacy', 'admin'),
    [
        body('name').notEmpty().trim(),
        body('address').notEmpty().trim(),
        body('location.lat').isFloat({ min: -90, max: 90 }),
        body('location.lng').isFloat({ min: -180, max: 180 }),
    ],
    async (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

        const ownerId = userId(req);
        const payload = normalizePharmacy(req.body, ownerId);

        if (PharmacyModel && mongoose.connection.readyState === 1) {
            const pharmacy = await PharmacyModel.findOneAndUpdate(
                { ownerId },
                { $set: payload, $setOnInsert: { rating: 4, verified: false } },
                { new: true, upsert: true }
            );
            return res.json({ pharmacy: toPayload(pharmacy), message: 'Medical store profile saved' });
        }

        let pharmacy = memDb.pharmacies.find(p => String(p.ownerId || '') === String(ownerId));
        if (pharmacy) {
            Object.assign(pharmacy, payload);
        } else {
            pharmacy = { ...payload, _id: `ph_owner_${ownerId}`, id: `ph_owner_${ownerId}`, rating: 4, verified: false };
            memDb.pharmacies.push(pharmacy);
        }
        res.json({ pharmacy: toPayload(pharmacy), message: 'Medical store profile saved' });
    }
);

router.get('/inventory', auth, requireRole('pharmacy', 'admin'), async (req, res) => {
    const pharmacy = await findOwnedPharmacy(userId(req));
    res.json({ medicines: toPayload(pharmacy)?.medicines || [] });
});

router.post('/inventory',
    auth,
    requireRole('pharmacy', 'admin'),
    [
        body('name').notEmpty().trim(),
        body('price').isFloat({ min: 0 }),
        body('stock_count').optional().isInt({ min: 0 }),
    ],
    async (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

        const ownerId = userId(req);
        const medicine = {
            name: req.body.name.trim(),
            brand: (req.body.brand || '').trim(),
            price: Number(req.body.price),
            available: req.body.available ?? true,
            stock_count: Number(req.body.stock_count || 0),
            last_updated: new Date(),
        };

        const pharmacy = await findOwnedPharmacy(ownerId);
        if (!pharmacy) return res.status(404).json({ message: 'Create your medical store profile first' });

        pharmacy.medicines = pharmacy.medicines || [];
        pharmacy.medicines.push(medicine);
        pharmacy.last_updated = new Date();

        if (pharmacy.save) await pharmacy.save();
        res.status(201).json({ pharmacy: toPayload(pharmacy), message: 'Medicine added' });
    }
);

router.patch('/inventory/:index',
    auth,
    requireRole('pharmacy', 'admin'),
    async (req, res) => {
        const pharmacy = await findOwnedPharmacy(userId(req));
        if (!pharmacy) return res.status(404).json({ message: 'Create your medical store profile first' });

        const index = Number(req.params.index);
        if (!Number.isInteger(index) || index < 0 || index >= (pharmacy.medicines || []).length) {
            return res.status(404).json({ message: 'Medicine not found' });
        }

        const current = pharmacy.medicines[index];
        current.name = req.body.name ?? current.name;
        current.brand = req.body.brand ?? current.brand;
        current.price = req.body.price != null ? Number(req.body.price) : current.price;
        current.available = req.body.available != null ? Boolean(req.body.available) : current.available;
        current.stock_count = req.body.stock_count != null ? Number(req.body.stock_count) : current.stock_count;
        current.last_updated = new Date();
        pharmacy.last_updated = new Date();

        if (pharmacy.markModified) pharmacy.markModified('medicines');
        if (pharmacy.save) await pharmacy.save();
        res.json({ pharmacy: toPayload(pharmacy), message: 'Medicine updated' });
    }
);

router.delete('/inventory/:index', auth, requireRole('pharmacy', 'admin'), async (req, res) => {
    const pharmacy = await findOwnedPharmacy(userId(req));
    if (!pharmacy) return res.status(404).json({ message: 'Create your medical store profile first' });

    const index = Number(req.params.index);
    if (!Number.isInteger(index) || index < 0 || index >= (pharmacy.medicines || []).length) {
        return res.status(404).json({ message: 'Medicine not found' });
    }

    pharmacy.medicines.splice(index, 1);
    pharmacy.last_updated = new Date();
    if (pharmacy.markModified) pharmacy.markModified('medicines');
    if (pharmacy.save) await pharmacy.save();
    res.json({ pharmacy: toPayload(pharmacy), message: 'Medicine removed' });
});

module.exports = router;
