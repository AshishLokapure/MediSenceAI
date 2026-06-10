const express = require('express');
const { auth, requireRole } = require('../middleware/auth.middleware');
const { createVitals, getPatientVitals, getPatientReports } = require('../db');

const router = express.Router();

let PatientProfileModel = null;
let VitalsLogModel = null;
let ReportModel = null;
try {
    PatientProfileModel = require('../models/PatientProfile');
    VitalsLogModel = require('../models/VitalsLog');
    ReportModel = require('../models/Report');
} catch (_) { }

router.get('/profile', auth, requireRole('patient'), async (req, res) => {
    if (PatientProfileModel) {
        try {
            const profile = await PatientProfileModel.findOne({ userId: req.user._id });
            if (profile) return res.json({ profile });
        } catch (_) { }
    }
    res.json({ profile: { userId: req.user._id, ...req.user } });
});

router.put('/profile', auth, requireRole('patient'), async (req, res) => {
    if (PatientProfileModel) {
        try {
            const profile = await PatientProfileModel.findOneAndUpdate(
                { userId: req.user._id },
                req.body,
                { new: true, upsert: true }
            );
            return res.json({ profile });
        } catch (_) { }
    }
    res.json({ profile: req.body });
});

router.post('/vitals', auth, requireRole('patient'), async (req, res) => {
    try {
        const { bloodPressureSystolic, heartRate, bloodSugar, spo2 } = req.body;
        const alerts = [];
        if (bloodSugar > 200) alerts.push('High blood sugar detected (>200 mg/dL)');
        if (heartRate > 100) alerts.push('Elevated heart rate (>100 bpm)');
        if (heartRate < 50) alerts.push('Low heart rate (<50 bpm)');
        if (bloodPressureSystolic > 140) alerts.push('High blood pressure (systolic >140)');
        if (spo2 < 94) alerts.push('Low SpO2 (<94%) - seek immediate medical attention');

        if (VitalsLogModel) {
            try {
                const log = await VitalsLogModel.create({ patientId: req.user._id, ...req.body, alerts });
                return res.status(201).json({ log, alerts });
            } catch (_) { }
        }

        const log = createVitals({ patientId: req.user._id, ...req.body, alerts });
        res.status(201).json({ log, alerts });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

router.get('/vitals', auth, requireRole('patient'), async (req, res) => {
    if (VitalsLogModel) {
        try {
            const logs = await VitalsLogModel.find({ patientId: req.user._id }).sort({ createdAt: -1 }).limit(30);
            return res.json({ logs });
        } catch (_) { }
    }
    res.json({ logs: getPatientVitals(req.user._id) });
});

router.get('/reports', auth, requireRole('patient'), async (req, res) => {
    if (ReportModel) {
        try {
            const reports = await ReportModel.find({ patientId: req.user._id }).sort({ reportDate: -1, createdAt: -1 });
            return res.json({ reports });
        } catch (_) { }
    }
    res.json({ reports: getPatientReports(req.user._id) });
});

module.exports = router;
