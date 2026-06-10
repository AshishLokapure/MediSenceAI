const { v4: uuidv4 } = (() => {
    try {
        return require('uuid');
    } catch {
        return { v4: () => `id_${Date.now()}_${Math.random().toString(36).slice(2)}` };
    }
})();
const bcrypt = require('bcryptjs');

const memDb = {
    patients: [],
    reports: [],
    pharmacies: [],
    vitals: [],
};

function seedPatients() {
    if (memDb.patients.some((user) => user.email === 'test@example.com')) return;

    memDb.patients.push({
        _id: `user_${uuidv4()}`,
        name: 'Test Patient',
        email: 'test@example.com',
        password: bcrypt.hashSync('password123', 10),
        role: 'patient',
        phone: '+91-9876543210',
        createdAt: new Date(),
        lastLogin: new Date(),
    });

    console.log('Demo patient seeded (in-memory): test@example.com / password123');
}

function seedPharmacies(pharmacyData) {
    if (memDb.pharmacies.length === 0) {
        memDb.pharmacies = pharmacyData.map((pharmacy, index) => ({
            ...pharmacy,
            _id: `ph_${index}`,
            id: `ph_${index}`,
        }));
        console.log('Pharmacy data seeded (in-memory)');
    }
}

function sanitizeUser(user) {
    const { password: _password, ...safeUser } = user;
    return safeUser;
}

async function findUserByEmail(email, role) {
    const normalizedEmail = email.toLowerCase().trim();

    if (role) {
        return memDb.patients.find((user) => user.email === normalizedEmail && user.role === role) || null;
    }

    return memDb.patients.find((user) => user.email === normalizedEmail) || null;
}

async function createUser({ name, email, password, role = 'patient', phone }) {
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = {
        _id: `user_${uuidv4()}`,
        name,
        email: email.toLowerCase().trim(),
        password: hashedPassword,
        role,
        phone: phone || '',
        createdAt: new Date(),
        lastLogin: new Date(),
    };

    memDb.patients.push(user);
    return user;
}

async function comparePassword(user, password) {
    return bcrypt.compare(password, user.password);
}

function findUserById(id) {
    return memDb.patients.find((user) => user._id === id) || null;
}

function createReport({ patientId, type, title, fileUrl, fileType, reportDate }) {
    const report = {
        _id: `rep_${uuidv4()}`,
        patientId,
        uploadedBy: patientId,
        type: type || 'other',
        title: title || 'Report',
        reportDate: reportDate ? new Date(reportDate) : new Date(),
        fileUrl,
        fileType,
        status: 'pending',
        createdAt: new Date(),
    };

    memDb.reports.push(report);
    return report;
}

function getPatientReports(patientId) {
    return memDb.reports
        .filter((report) => report.patientId === patientId)
        .sort((a, b) => new Date(b.reportDate || b.createdAt) - new Date(a.reportDate || a.createdAt));
}

function createVitals({ patientId, ...data }) {
    const log = { _id: `vit_${uuidv4()}`, patientId, ...data, createdAt: new Date() };
    memDb.vitals.push(log);
    return log;
}

function getPatientVitals(patientId) {
    return memDb.vitals
        .filter((log) => log.patientId === patientId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 30);
}

module.exports = {
    memDb,
    seedPatients,
    seedPharmacies,
    sanitizeUser,
    findUserByEmail,
    createUser,
    comparePassword,
    findUserById,
    createReport,
    getPatientReports,
    createVitals,
    getPatientVitals,
};
