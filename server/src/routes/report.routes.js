const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { auth } = require('../middleware/auth.middleware');
const { createReport, getPatientReports } = require('../db');

const router = express.Router();

// Ensure uploads dir exists
const uploadsDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
    console.log('📁 Created uploads/ directory');
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname.replace(/\s/g, '_')}`),
});
const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } }); // 20MB

// Try Mongoose model
let ReportModel = null;
try { ReportModel = require('../models/Report'); } catch (_) { }

// ─── POST /api/reports/upload ─────────────────────────────────────────────────
router.post('/upload', auth, upload.single('file'), async (req, res) => {
    try {
        const { type, title, reportDate } = req.body;
        const fileUrl = req.file ? `/uploads/${req.file.filename}` : req.body.fileUrl;
        const fileType = req.file?.mimetype;

        // Try MongoDB
        if (ReportModel) {
            try {
                const report = await ReportModel.create({
                    patientId: req.user._id,
                    uploadedBy: req.user._id,
                    type: type || 'other',
                    title: title || req.file?.originalname || 'Report',
                    reportDate: reportDate ? new Date(reportDate) : new Date(),
                    fileUrl,
                    fileType,
                    status: 'pending',
                });
                return res.status(201).json({ report });
            } catch (dbErr) {
                if (dbErr.code !== 'ECONNREFUSED' && !dbErr.message?.includes('buffering')) throw dbErr;
            }
        }

        // In-memory fallback
        const report = createReport({
            patientId: req.user._id,
            type: type || (fileType?.includes('pdf') ? 'lab' : 'xray'),
            title: title || req.file?.originalname || 'Report',
            reportDate,
            fileUrl,
            fileType,
        });
        res.status(201).json({ report });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// ─── GET /api/reports ─────────────────────────────────────────────────────────
router.get('/', auth, async (req, res) => {
    if (ReportModel) {
        try {
            const query = req.user.role === 'patient' ? { patientId: req.user._id } : {};
            const reports = await ReportModel.find(query).sort({ reportDate: -1, createdAt: -1 });
            return res.json({ reports });
        } catch (_) { }
    }
    const reports = getPatientReports(req.user._id);
    res.json({ reports });
});

// ─── GET /api/reports/:id ─────────────────────────────────────────────────────
router.get('/:id', auth, async (req, res) => {
    if (ReportModel) {
        try {
            const report = await ReportModel.findById(req.params.id);
            if (report) return res.json({ report });
        } catch (_) { }
    }
    const { memDb } = require('../db');
    const report = memDb.reports.find(r => r._id === req.params.id);
    if (!report) return res.status(404).json({ message: 'Report not found' });
    res.json({ report });
});

// ─── DELETE /api/reports/:id ──────────────────────────────────────────────────
router.delete('/:id', auth, async (req, res) => {
    if (ReportModel) {
        try {
            const report = await ReportModel.findByIdAndDelete(req.params.id);
            if (report?.fileUrl) {
                const filepath = path.join(uploadsDir, path.basename(report.fileUrl));
                if (fs.existsSync(filepath)) fs.unlinkSync(filepath);
            }
            return res.json({ message: 'Deleted' });
        } catch (_) { }
    }
    const { memDb } = require('../db');
    const report = memDb.reports.find(r => r._id === req.params.id);
    if (report?.fileUrl) {
        const filepath = path.join(uploadsDir, path.basename(report.fileUrl));
        if (fs.existsSync(filepath)) fs.unlinkSync(filepath);
    }
    memDb.reports = memDb.reports.filter(r => r._id !== req.params.id);
    res.json({ message: 'Deleted' });
});

// ─── PUT /api/reports/:id/share ───────────────────────────────────────────────
router.put('/:id/share', auth, async (req, res) => {
    if (ReportModel) {
        try {
            const report = await ReportModel.findByIdAndUpdate(req.params.id, { isShared: req.body.isShared }, { new: true });
            if (report) return res.json({ report });
        } catch (_) { }
    }
    const { memDb } = require('../db');
    const report = memDb.reports.find(r => r._id === req.params.id);
    if (report) { report.isShared = req.body.isShared; return res.json({ report }); }
    res.status(404).json({ message: 'Not found' });
});

module.exports = router;
