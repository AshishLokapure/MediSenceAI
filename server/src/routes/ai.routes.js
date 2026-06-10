const express = require('express');
const axios = require('axios');
const { auth } = require('../middleware/auth.middleware');

const router = express.Router();
const ML_URL = process.env.ML_SERVICE_URL || 'http://localhost:8000';

// POST /api/ai/diagnostic — proxy to FastAPI
router.post('/diagnostic', auth, async (req, res) => {
    try {
        const FormData = require('form-data');
        const form = new FormData();
        if (req.body.imageBase64) {
            const buf = Buffer.from(req.body.imageBase64.split(',')[1] || req.body.imageBase64, 'base64');
            form.append('file', buf, { filename: 'scan.jpg', contentType: 'image/jpeg' });
        }
        form.append('image_type', req.body.imageType || 'chest');

        const response = await axios.post(`${ML_URL}/diagnostic/analyze`, form, {
            headers: form.getHeaders(),
        });
        res.json(response.data);
    } catch (err) {
        // Fallback mock if ML service is down
        res.json({
            disease: 'Pneumonia (Demo Mode)',
            confidence: 0.78,
            severity: 'moderate',
            findings: ['Increased opacity in left lower lobe', 'Consolidation pattern visible', 'No pleural effusion detected'],
            recommendations: ['Consult pulmonologist', 'Antibiotic course recommended', 'Follow-up X-ray in 2 weeks'],
            heatmap: null,
            note: 'ML service unavailable — showing demo result',
        });
    }
});

// POST /api/ai/multimodal — proxy to FastAPI
router.post('/multimodal', auth, async (req, res) => {
    try {
        const FormData = require('form-data');
        const form = new FormData();

        if (req.body.imageBase64) {
            const buf = Buffer.from(req.body.imageBase64.split(',')[1] || req.body.imageBase64, 'base64');
            form.append('image', buf, { filename: 'scan.jpg', contentType: 'image/jpeg' });
        }
        if (req.body.audioBase64) {
            const audioBuf = Buffer.from(req.body.audioBase64.split(',')[1] || req.body.audioBase64, 'base64');
            form.append('audio', audioBuf, { filename: 'audio.wav', contentType: 'audio/wav' });
        } else {
            // Mock empty audio if none provided so fastapi doesn't complain
            form.append('audio', Buffer.from('mock'), { filename: 'mock.wav', contentType: 'audio/wav' });
        }
        form.append('symptoms_text', req.body.symptoms_text || 'None reported');

        const response = await axios.post(`${ML_URL}/api/multimodal/analyze`, form, {
            headers: form.getHeaders(),
        });
        res.json(response.data);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: true, message: 'Multimodal analysis failed. backend down?' });
    }
});

// POST /api/ai/progression — proxy to FastAPI
router.post('/progression', auth, async (req, res) => {
    try {
        const FormData = require('form-data');
        const form = new FormData();

        if (req.body.scan1Base64) {
            const buf1 = Buffer.from(req.body.scan1Base64.split(',')[1] || req.body.scan1Base64, 'base64');
            form.append('scan1', buf1, { filename: 'scan1.jpg', contentType: 'image/jpeg' });
        }
        if (req.body.scan2Base64) {
            const buf2 = Buffer.from(req.body.scan2Base64.split(',')[1] || req.body.scan2Base64, 'base64');
            form.append('scan2', buf2, { filename: 'scan2.jpg', contentType: 'image/jpeg' });
        }

        const response = await axios.post(`${ML_URL}/api/progression/analyze`, form, {
            headers: form.getHeaders(),
        });
        res.json(response.data);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: true, message: 'Progression analysis failed.' });
    }
});

// POST /api/ai/report/generate — proxy to FastAPI
router.post('/report/generate', auth, async (req, res) => {
    try {
        const response = await axios.post(`${ML_URL}/api/report/generate`, req.body);
        res.json(response.data);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: true, message: 'Report generation failed.' });
    }
});

// PATCH /api/ai/report/:id/approve — proxy to FastAPI
router.patch('/report/:id/approve', auth, async (req, res) => {
    try {
        const response = await axios.patch(`${ML_URL}/api/report/${req.params.id}/approve`, req.body);
        res.json(response.data);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: true, message: 'Report approval failed.' });
    }
});

// POST /api/ai/news/process — proxy to FastAPI News Intelligence
router.post('/news/process', auth, async (req, res) => {
    try {
        const response = await axios.post(`${ML_URL}/api/news/process`, req.body);
        res.json(response.data);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: true, message: 'News intelligence processing failed.' });
    }
});

// POST /api/ai/diet/analyze-blood — proxy to FastAPI
router.post('/diet/analyze-blood', auth, async (req, res) => {
    try {
        const FormData = require('form-data');
        const form = new FormData();

        if (req.body.imageBase64) {
            const rawBase64 = req.body.imageBase64.split(',')[1] || req.body.imageBase64;
            const mimeMatch = req.body.imageBase64.match(/^data:(.*?);base64,/);
            const contentType = mimeMatch?.[1] || 'image/jpeg';
            const fallbackExt = contentType.includes('pdf') ? 'pdf' : 'jpg';
            const filename = req.body.fileName || `report.${fallbackExt}`;
            const buf = Buffer.from(rawBase64, 'base64');
            form.append('file', buf, { filename, contentType });
        } else {
            form.append('file', Buffer.from('mock'), { filename: 'mock.pdf', contentType: 'application/pdf' });
        }
        form.append('gender', req.body.gender || 'male');

        const response = await axios.post(`${ML_URL}/api/diet/analyze-blood`, form, {
            headers: form.getHeaders(),
        });
        res.json(response.data);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: true, message: 'Blood report analysis failed.' });
    }
});

// POST /api/ai/diet/generate — proxy to FastAPI
router.post('/diet/generate', auth, async (req, res) => {
    try {
        const response = await axios.post(`${ML_URL}/api/diet/generate`, req.body);
        res.json(response.data);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: true, message: 'Diet plan generation failed.' });
    }
});

// POST /api/ai/diet/generate-pdf — proxy to FastAPI
router.post('/diet/generate-pdf', auth, async (req, res) => {
    try {
        const response = await axios.post(`${ML_URL}/api/diet/generate-pdf`, req.body, { responseType: 'stream' });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="MediSense_Plan.pdf"');
        response.data.pipe(res);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: true, message: 'Diet PDF generation failed.' });
    }
});

// POST /api/ai/risk — proxy to FastAPI
router.post('/risk', auth, async (req, res) => {
    try {
        const response = await axios.post(`${ML_URL}/risk/predict`, req.body);
        res.json(response.data);
    } catch (err) {
        // Fallback mock
        const vitals = req.body;
        const riskScore = Math.min(0.95, (
            (vitals.age > 50 ? 0.2 : 0) +
            (vitals.glucose > 140 ? 0.25 : 0) +
            (vitals.bmi > 30 ? 0.15 : 0) +
            (vitals.blood_pressure > 130 ? 0.15 : 0) +
            (vitals.family_history ? 0.1 : 0)
        ) + Math.random() * 0.1);

        res.json({
            risk_level: riskScore > 0.6 ? 'High' : riskScore > 0.3 ? 'Moderate' : 'Low',
            probability: riskScore.toFixed(2),
            shap_values: [
                { feature: 'Glucose Level', value: vitals.glucose > 140 ? 0.25 : 0.05, direction: vitals.glucose > 140 ? 'risk' : 'protective' },
                { feature: 'BMI', value: vitals.bmi > 30 ? 0.18 : 0.03, direction: vitals.bmi > 30 ? 'risk' : 'protective' },
                { feature: 'Age', value: vitals.age > 50 ? 0.15 : 0.02, direction: vitals.age > 50 ? 'risk' : 'protective' },
                { feature: 'Blood Pressure', value: vitals.blood_pressure > 130 ? 0.12 : 0.02, direction: vitals.blood_pressure > 130 ? 'risk' : 'protective' },
                { feature: 'Family History', value: vitals.family_history ? 0.10 : 0.01, direction: vitals.family_history ? 'risk' : 'protective' },
            ],
            recommendations: riskScore > 0.6
                ? ['Consult your doctor immediately', 'Monitor blood sugar daily', 'Follow a low-glycemic diet', 'Increase physical activity to 30 min/day']
                : ['Maintain healthy diet', 'Regular 30-min exercise recommended', 'Annual health checkup advised'],
            note: 'ML service unavailable — showing calculated estimate',
        });
    }
});

// POST /api/ai/medibot — proxy to FastAPI
router.post('/medibot', auth, async (req, res) => {
    try {
        const response = await axios.post(`${ML_URL}/medibot/chat`, req.body);
        res.json(response.data);
    } catch (err) {
        // Fallback mock
        const { message, language = 'English' } = req.body;
        const replies = {
            English: `I understand you mentioned: "${message}". Based on common symptoms, this could relate to various conditions. Please consult a qualified doctor for proper diagnosis. Remember: I'm an AI assistant and cannot replace professional medical advice.`,
            Hindi: `मैं समझता हूं कि आपने "${message}" का उल्लेख किया है। कृपया सही निदान के लिए एक योग्य डॉक्टर से परामर्श करें।`,
            Marathi: `मला समजले की तुम्ही "${message}" बद्दल सांगितले. योग्य निदानासाठी कृपया डॉक्टरांचा सल्ला घ्या।`,
        };
        res.json({
            reply: replies[language] || replies['English'],
            sources: ['WHO Medical Guidelines', 'ICMR Health Resources'],
            note: 'Running in demo mode',
        });
    }
});

module.exports = router;
