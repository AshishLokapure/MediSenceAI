const jwt = require('jsonwebtoken');
const { findUserById } = require('../db');

let PatientModel;
try {
    PatientModel = require('../models/Patient');
} catch (_) {
    PatientModel = null;
}

const auth = async (req, res, next) => {
    try {
        const token = req.header('Authorization')?.replace('Bearer ', '');
        if (!token) return res.status(401).json({ message: 'No token provided' });

        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        let user = null;

        if (PatientModel) {
            try {
                user = await PatientModel.findById(decoded.id);
            } catch (_) {
                user = null;
            }
        }

        if (!user) {
            user = findUserById(decoded.id);
        }

        if (!user) return res.status(401).json({ message: 'Invalid token' });

        req.user = user;
        next();
    } catch (_) {
        res.status(401).json({ message: 'Token expired or invalid' });
    }
};

const requireRole = (...roles) => (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
        return res.status(403).json({ message: `Access denied. Required roles: ${roles.join(', ')}` });
    }
    next();
};

module.exports = { auth, requireRole };
