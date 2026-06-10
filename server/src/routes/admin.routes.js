const express = require('express');
const { auth, requireRole } = require('../middleware/auth.middleware');
const Patient = require('../models/Patient');
const Report = require('../models/Report');
const VitalsLog = require('../models/VitalsLog');

const router = express.Router();

router.get('/stats', auth, requireRole('admin'), async (req, res) => {
    try {
        const [users, patients, pharmacies, reports, vitals] = await Promise.all([
            Patient.countDocuments(),
            Patient.countDocuments({ role: 'patient' }),
            Patient.countDocuments({ role: 'pharmacy' }),
            Report.countDocuments(),
            VitalsLog.countDocuments(),
        ]);

        res.json({ users, patients, pharmacies, reports, vitals });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

router.get('/users', auth, requireRole('admin'), async (req, res) => {
    try {
        const users = await Patient.find().sort({ createdAt: -1 });
        res.json({ users });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

router.put('/users/:id/toggle', auth, requireRole('admin'), async (req, res) => {
    try {
        const user = await Patient.findById(req.params.id);
        if (!user) return res.status(404).json({ message: 'User not found' });

        user.isActive = !user.isActive;
        await user.save();

        res.json({ user });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

module.exports = router;
