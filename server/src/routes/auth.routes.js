const express = require('express');
const { body, validationResult } = require('express-validator');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const {
    findUserByEmail, createUser, comparePassword, sanitizeUser, findUserById
} = require('../db');
const mongoose = require('mongoose');

let PatientModel = null;
let PatientProfileModel = null;
try {
    PatientModel = require('../models/Patient');
    PatientProfileModel = require('../models/PatientProfile');
} catch (_) { }

const router = express.Router();

const generateTokens = (payload) => {
    const accessToken = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1d' });
    const refreshToken = jwt.sign(payload, process.env.JWT_REFRESH_SECRET, { expiresIn: '7d' });
    return { accessToken, refreshToken };
};

router.post('/register',
    [
        body('name').notEmpty().trim(),
        body('email').isEmail().normalizeEmail(),
        body('password').isLength({ min: 6 }),
        body('role').optional().isIn(['patient', 'admin', 'lab', 'pharmacy']),
    ],
    async (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

        try {
            const { name, email, password, role = 'patient', phone } = req.body;

            if (PatientModel && mongoose.connection.readyState === 1) {
                try {
                    const existing = await PatientModel.findOne({ email });
                    if (existing) return res.status(409).json({ message: 'Email already registered' });

                    const user = new PatientModel({ name, email, password, role, phone });
                    await user.save();

                    if (role === 'patient' && PatientProfileModel) {
                        await PatientProfileModel.create({ userId: user._id }).catch(() => { });
                    }

                    const { accessToken, refreshToken } = generateTokens({ id: user._id, role: user.role });
                    return res.status(201).json({ user: sanitizeUser(user.toObject()), accessToken, refreshToken });
                } catch (dbErr) {
                    if (dbErr.code !== 'ECONNREFUSED' && !dbErr.message?.includes('buffering')) throw dbErr;
                }
            }

            const existingMem = await findUserByEmail(email, role);
            if (existingMem) return res.status(409).json({ message: 'Email already registered' });

            const user = await createUser({ name, email, password, role, phone });
            const { accessToken, refreshToken } = generateTokens({ id: user._id, role: user.role });
            return res.status(201).json({ user: sanitizeUser(user), accessToken, refreshToken });
        } catch (err) {
            console.error('Registration error:', err);
            res.status(500).json({ message: err.message });
        }
    }
);

router.post('/login',
    [
        body('email').isEmail(),
        body('password').notEmpty(),
        body('role').optional().isIn(['patient', 'admin', 'lab', 'pharmacy']),
    ],
    async (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

        try {
            const { email, password, role = 'patient' } = req.body;

            if (PatientModel && mongoose.connection.readyState === 1) {
                try {
                    const user = await PatientModel.findOne({ email, role }).select('+password');
                    if (!user) return res.status(401).json({ message: 'Invalid credentials' });

                    const isMatch = await user.comparePassword(password);
                    if (!isMatch) return res.status(401).json({ message: 'Invalid credentials' });

                    user.lastLogin = new Date();
                    await user.save();

                    const { accessToken, refreshToken } = generateTokens({ id: user._id, role: user.role });
                    return res.json({ user: sanitizeUser(user.toObject()), accessToken, refreshToken });
                } catch (dbErr) {
                    if (dbErr.code !== 'ECONNREFUSED' && !dbErr.message?.includes('buffering')) throw dbErr;
                }
            }

            const user = await findUserByEmail(email, role);
            if (!user) return res.status(401).json({ message: 'Invalid credentials' });

            const isMatch = await comparePassword(user, password);
            if (!isMatch) return res.status(401).json({ message: 'Invalid credentials' });

            user.lastLogin = new Date();
            const { accessToken, refreshToken } = generateTokens({ id: user._id, role: user.role });
            return res.json({ user: sanitizeUser(user), accessToken, refreshToken });
        } catch (err) {
            res.status(500).json({ message: err.message });
        }
    }
);

router.post('/refresh', async (req, res) => {
    try {
        const { refreshToken } = req.body;
        if (!refreshToken) return res.status(401).json({ message: 'No refresh token' });

        const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
        const tokens = generateTokens({ id: decoded.id, role: decoded.role });
        res.json(tokens);
    } catch (_) {
        res.status(401).json({ message: 'Invalid refresh token' });
    }
});

const { auth } = require('../middleware/auth.middleware');
router.get('/me', auth, (req, res) => {
    res.json({ user: sanitizeUser(req.user) });
});

router.post('/update-password', auth, [
    body('oldPassword').notEmpty(),
    body('newPassword').isLength({ min: 6 }),
], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    try {
        const { oldPassword, newPassword } = req.body;

        let user = null;
        let isDatabaseUser = false;

        if (PatientModel && mongoose.connection.readyState === 1) {
            user = await PatientModel.findById(req.user._id).select('+password');
            isDatabaseUser = Boolean(user);
        }

        if (!user) {
            user = findUserById(req.user._id);
        }

        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        const isMatch = isDatabaseUser
            ? await user.comparePassword(oldPassword)
            : await comparePassword(user, oldPassword);

        if (!isMatch) {
            return res.status(401).json({ message: 'Incorrect current password' });
        }

        if (isDatabaseUser) {
            user.password = newPassword;
            await user.save();
        } else {
            user.password = await bcrypt.hash(newPassword, 10);
        }

        res.json({ message: 'Password updated successfully' });
    } catch (err) {
        console.error('Update password error:', err);
        res.status(500).json({ message: 'Failed to update password' });
    }
});

module.exports = router;
