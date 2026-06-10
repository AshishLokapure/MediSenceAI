require('dotenv').config();
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const mongoose = require('mongoose');

const { seedPatients } = require('./db');
seedPatients();

const uploadsDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const authRoutes = require('./routes/auth.routes');
const patientRoutes = require('./routes/patient.routes');
const reportRoutes = require('./routes/report.routes');
const aiRoutes = require('./routes/ai.routes');
const adminRoutes = require('./routes/admin.routes');
const pharmacyRoutes = require('./routes/pharmacy.routes');
const { router: medicineRoutes, seedPharmaciesIfEmpty } = require('./routes/medicine.routes');

const app = express();

app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(morgan('dev'));
app.use(cors({
  origin: [process.env.CLIENT_URL || 'http://localhost:5173', 'http://localhost:5174'],
  credentials: true,
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

app.use('/uploads', express.static(uploadsDir));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'MediSense API', timestamp: new Date() });
});

app.use('/api/auth', authRoutes);
app.use('/api/patient', patientRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/pharmacy', pharmacyRoutes);
app.use('/api/medicine', medicineRoutes);

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(err.status || 500).json({
    message: err.message || 'Internal Server Error',
    error: process.env.NODE_ENV === 'development' ? err.stack : undefined,
  });
});

const cleanupRetiredTelemedicineData = async () => {
  const db = mongoose.connection.db;

  const runIfCollectionExists = async (name, task) => {
    const collections = await db.listCollections({ name }).toArray();
    if (collections.length > 0) {
      await task(db.collection(name));
    }
  };

  await Promise.all([
    runIfCollectionExists('doctors', (collection) => collection.deleteMany({})),
    runIfCollectionExists('appointments', (collection) => collection.deleteMany({})),
    runIfCollectionExists('prescriptions', (collection) => collection.deleteMany({})),
    runIfCollectionExists('patientprofiles', (collection) => collection.updateMany({}, { $unset: { assignedDoctorId: '' } })),
    runIfCollectionExists('reports', async (collection) => {
      await collection.updateMany({}, { $unset: { doctorNotes: '' } });
      await collection.updateMany({ status: 'reviewed' }, { $set: { status: 'analyzed' } });
    }),
  ]);

  console.log('Retired telemedicine data cleaned from MongoDB');
};

const PORT = process.env.PORT || 5001;
mongoose
  .connect(process.env.MONGODB_URI)
  .then(async () => {
    console.log('MongoDB connected');
    await cleanupRetiredTelemedicineData();
    await seedPharmaciesIfEmpty();
    app.listen(PORT, () => {
      console.log(`MediSense Server running on http://localhost:${PORT}`);
      console.log(`Health: http://localhost:${PORT}/api/health`);
    });
  })
  .catch((err) => {
    console.error('MongoDB connection failed:', err.message);
    console.log('Running with in-memory data store');
    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  });

module.exports = app;
