const express = require('express');
const router = express.Router();
const axios = require('axios');
const multer = require('multer');
const { auth } = require('../middleware/auth.middleware');
const { memDb, seedPharmacies } = require('../db');
const PHARMACY_SEED = require('../data/punePharmacySeed');

const ML_URL = process.env.ML_SERVICE_URL || 'http://localhost:8000';

// Multer — store in memory so we can forward as base64
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith('image/') || file.mimetype === 'application/pdf') {
            cb(null, true);
        } else {
            cb(new Error('Only images and PDFs are supported'));
        }
    },
});

// Try Mongoose model (optional — works without MongoDB too)
let PharmacyModel = null;
try { PharmacyModel = require('../models/Pharmacy'); } catch (_) { }

// ─── VIT Bibewadi, Pune Pharmacy Database ─────────────────────────────────────
// Coordinates centred on VIT Pune: 18.4590° N, 73.8477° E
const SEED_PHARMACIES = [
    {
        name: 'Sahyadri Medical Store',
        address: 'Near VIT Gate, Bibewadi, Pune – 411037',
        location: { lat: 18.4605, lng: 73.8490 },
        maps_url: 'https://www.google.com/maps?q=18.4605,73.8490',
        rating: 4.4, phone: '+91-20-2421-1122', isOpen: true,
        openHours: '8am – 10pm',
        medicines: [
            { name: 'Paracetamol',   brand: 'Crocin 500',    price: 18,  available: true,  stock_count: 220 },
            { name: 'Ibuprofen',     brand: 'Brufen 400',    price: 26,  available: true,  stock_count: 150 },
            { name: 'Azithromycin',  brand: 'Azee 500',      price: 85,  available: true,  stock_count: 40  },
            { name: 'Pantoprazole',  brand: 'Pan-40',        price: 36,  available: true,  stock_count: 80  },
            { name: 'Cetirizine',    brand: 'Cetzine',       price: 14,  available: true,  stock_count: 180 },
            { name: 'Amoxicillin',   brand: 'Mox 500',       price: 62,  available: true,  stock_count: 55  },
            { name: 'Metformin',     brand: 'Glycomet 500',  price: 40,  available: true,  stock_count: 70  },
            { name: 'Aspirin',       brand: 'Disprin',       price: 19,  available: true,  stock_count: 200 },
            { name: 'Vitamin D3',    brand: 'D-Rise 60K',    price: 270, available: true,  stock_count: 20  },
            { name: 'Vitamin B12',   brand: 'Neurobion',     price: 90,  available: true,  stock_count: 15  },
        ],
    },
    {
        name: 'MedPlus Pharmacy — Bibewadi',
        address: 'Bibewadi Chowk, Pune – 411037',
        location: { lat: 18.4580, lng: 73.8462 },
        maps_url: 'https://www.google.com/maps?q=18.4580,73.8462',
        rating: 4.2, phone: '+91-20-6601-4455', isOpen: true,
        openHours: '7am – 11pm',
        medicines: [
            { name: 'Paracetamol',   brand: 'Dolo 650',      price: 22,  available: true,  stock_count: 400 },
            { name: 'Ibuprofen',     brand: 'Advil 400',     price: 30,  available: true,  stock_count: 100 },
            { name: 'Azithromycin',  brand: 'Azithral 500',  price: 92,  available: true,  stock_count: 25  },
            { name: 'Pantoprazole',  brand: 'Pantocid',      price: 42,  available: true,  stock_count: 60  },
            { name: 'Cetirizine',    brand: 'Alerid',        price: 16,  available: true,  stock_count: 200 },
            { name: 'Amoxicillin',   brand: 'Amoxil 500',    price: 70,  available: true,  stock_count: 30  },
            { name: 'Metformin',     brand: 'Glucophage',    price: 48,  available: true,  stock_count: 50  },
            { name: 'Amlodipine',    brand: 'Stamlo 5',      price: 55,  available: true,  stock_count: 35  },
            { name: 'Doxycycline',   brand: 'Doxy 100',      price: 58,  available: true,  stock_count: 28  },
            { name: 'Montelukast',   brand: 'Montec LC',     price: 78,  available: true,  stock_count: 40  },
        ],
    },
    {
        name: 'Apollo Pharmacy — Swargate',
        address: 'Swargate Bus Stand Rd, Pune – 411042',
        location: { lat: 18.4655, lng: 73.8520 },
        maps_url: 'https://www.google.com/maps?q=18.4655,73.8520',
        rating: 4.5, phone: '+91-20-2446-7890', isOpen: true,
        openHours: '8am – 10pm',
        medicines: [
            { name: 'Paracetamol',   brand: 'Crocin Advance',price: 25,  available: true,  stock_count: 300 },
            { name: 'Ibuprofen',     brand: 'Nurofen',       price: 34,  available: true,  stock_count: 80  },
            { name: 'Azithromycin',  brand: 'Z-Pack 500',    price: 98,  available: true,  stock_count: 20  },
            { name: 'Pantoprazole',  brand: 'Pan-D',         price: 44,  available: true,  stock_count: 55  },
            { name: 'Cetirizine',    brand: 'Alerid 10mg',   price: 18,  available: true,  stock_count: 160 },
            { name: 'Amoxicillin',   brand: 'Mox 250',       price: 50,  available: true,  stock_count: 45  },
            { name: 'Metformin',     brand: 'Gluconorm',     price: 45,  available: true,  stock_count: 60  },
            { name: 'Amlodipine',    brand: 'Amlodac 5',     price: 52,  available: true,  stock_count: 40  },
            { name: 'Vitamin D3',    brand: 'Calcirol',      price: 285, available: true,  stock_count: 18  },
            { name: 'Aspirin',       brand: 'Ecosprin',      price: 22,  available: true,  stock_count: 120 },
        ],
    },
    {
        name: 'Jan Aushadhi Store — Bibewadi',
        address: 'Near Bibewadi Police Chowki, Pune – 411037',
        location: { lat: 18.4570, lng: 73.8445 },
        maps_url: 'https://www.google.com/maps?q=18.4570,73.8445',
        rating: 4.0, phone: '+91-20-2421-3399', isOpen: true,
        openHours: '9am – 9pm',
        medicines: [
            { name: 'Paracetamol',   brand: 'Generic Paracetamol', price: 8,   available: true,  stock_count: 500 },
            { name: 'Ibuprofen',     brand: 'Generic Ibuprofen',   price: 12,  available: true,  stock_count: 300 },
            { name: 'Azithromycin',  brand: 'Generic Azithromycin',price: 55,  available: true,  stock_count: 60  },
            { name: 'Pantoprazole',  brand: 'Generic Pantoprazole',price: 18,  available: true,  stock_count: 120 },
            { name: 'Cetirizine',    brand: 'Generic Cetirizine',  price: 6,   available: true,  stock_count: 400 },
            { name: 'Amoxicillin',   brand: 'Generic Amoxicillin', price: 30,  available: true,  stock_count: 100 },
            { name: 'Metformin',     brand: 'Generic Metformin',   price: 22,  available: true,  stock_count: 90  },
            { name: 'Aspirin',       brand: 'Generic Aspirin',     price: 10,  available: true,  stock_count: 250 },
            { name: 'Amlodipine',    brand: 'Generic Amlodipine',  price: 28,  available: true,  stock_count: 80  },
            { name: 'Vitamin B12',   brand: 'Generic B12',         price: 45,  available: true,  stock_count: 40  },
        ],
    },
    {
        name: 'Wellness Forever — Katraj',
        address: 'Katraj Market, Pune – 411046',
        location: { lat: 18.4460, lng: 73.8500 },
        maps_url: 'https://www.google.com/maps?q=18.4460,73.8500',
        rating: 3.9, phone: '+91-20-2432-5566', isOpen: true,
        openHours: '8:30am – 9:30pm',
        medicines: [
            { name: 'Paracetamol',   brand: 'Calpol 500',    price: 20,  available: true,  stock_count: 180 },
            { name: 'Ibuprofen',     brand: 'Brufen 600',    price: 28,  available: true,  stock_count: 90  },
            { name: 'Amoxicillin',   brand: 'Novamox',       price: 65,  available: true,  stock_count: 38  },
            { name: 'Metformin',     brand: 'Glycomet GP',   price: 44,  available: true,  stock_count: 65  },
            { name: 'Cetirizine',    brand: 'Cetzine Plus',  price: 15,  available: true,  stock_count: 140 },
            { name: 'Aspirin',       brand: 'Disprin Plus',  price: 21,  available: true,  stock_count: 110 },
            { name: 'Pantoprazole',  brand: 'Aciloc',        price: 38,  available: false, stock_count: 0   },
            { name: 'Doxycycline',   brand: 'Doxy-1',        price: 60,  available: true,  stock_count: 22  },
            { name: 'Vitamin D3',    brand: 'D-Cal',         price: 260, available: true,  stock_count: 15  },
            { name: 'Montelukast',   brand: 'Singulair',     price: 82,  available: true,  stock_count: 30  },
        ],
    },
    {
        name: 'Pharmeasy Store — Parvati',
        address: 'Parvati Paytha, Pune – 411009',
        location: { lat: 18.4900, lng: 73.8440 },
        maps_url: 'https://www.google.com/maps?q=18.4900,73.8440',
        rating: 4.1, phone: '+91-20-6712-3344', isOpen: true,
        openHours: '9am – 10pm',
        medicines: [
            { name: 'Paracetamol',   brand: 'Dolo 500',      price: 17,  available: true,  stock_count: 350 },
            { name: 'Azithromycin',  brand: 'Azee 250',      price: 80,  available: true,  stock_count: 35  },
            { name: 'Pantoprazole',  brand: 'Pantop 40',     price: 35,  available: true,  stock_count: 90  },
            { name: 'Cetirizine',    brand: 'Cetzine 10',    price: 12,  available: true,  stock_count: 220 },
            { name: 'Amoxicillin',   brand: 'Mox 500mg',     price: 60,  available: true,  stock_count: 50  },
            { name: 'Vitamin B12',   brand: 'Methycobal',    price: 88,  available: true,  stock_count: 18  },
            { name: 'Amlodipine',    brand: 'Amcard 5',      price: 50,  available: true,  stock_count: 45  },
            { name: 'Ibuprofen',     brand: 'Ibugesic Plus', price: 24,  available: true,  stock_count: 120 },
            { name: 'Doxycycline',   brand: 'Doxt-SL',       price: 56,  available: true,  stock_count: 32  },
            { name: 'Aspirin',       brand: 'Ecosprin 75',   price: 16,  available: true,  stock_count: 200 },
        ],
    },
    {
        name: 'Sai Medical Store — Sadashiv Peth',
        address: 'Sadashiv Peth Main Rd, Pune – 411030',
        location: { lat: 18.5095, lng: 73.8510 },
        maps_url: 'https://www.google.com/maps?q=18.5095,73.8510',
        rating: 4.3, phone: '+91-20-2445-6677', isOpen: true,
        openHours: '8am – 11pm',
        medicines: [
            { name: 'Paracetamol',   brand: 'Crocin 650',    price: 20,  available: true,  stock_count: 260 },
            { name: 'Ibuprofen',     brand: 'Brufen Spas',   price: 28,  available: true,  stock_count: 110 },
            { name: 'Azithromycin',  brand: 'Azilide 500',   price: 88,  available: true,  stock_count: 30  },
            { name: 'Pantoprazole',  brand: 'Pantop-D',      price: 40,  available: true,  stock_count: 75  },
            { name: 'Metformin',     brand: 'Glyciphage SR', price: 42,  available: true,  stock_count: 65  },
            { name: 'Amlodipine',    brand: 'Stamlo Beta',   price: 58,  available: true,  stock_count: 30  },
            { name: 'Cetirizine',    brand: 'Cetrine',       price: 14,  available: true,  stock_count: 190 },
            { name: 'Vitamin D3',    brand: 'Uprise D3',     price: 275, available: true,  stock_count: 20  },
            { name: 'Doxycycline',   brand: 'Doxy-100',      price: 52,  available: true,  stock_count: 40  },
            { name: 'Montelukast',   brand: 'Montair LC',    price: 76,  available: true,  stock_count: 35  },
        ],
    },
    {
        name: 'Shree Pharmacy — Satara Road',
        address: 'Satara Road, Near Pune Station, Pune – 411043',
        location: { lat: 18.4730, lng: 73.8400 },
        maps_url: 'https://www.google.com/maps?q=18.4730,73.8400',
        rating: 3.8, phone: '+91-20-2437-8890', isOpen: true,
        openHours: '9am – 9pm',
        medicines: [
            { name: 'Paracetamol',   brand: 'Febrinil',      price: 16,  available: true,  stock_count: 200 },
            { name: 'Ibuprofen',     brand: 'Ibugesic',      price: 22,  available: true,  stock_count: 130 },
            { name: 'Amoxicillin',   brand: 'Mox 250mg',     price: 55,  available: true,  stock_count: 42  },
            { name: 'Cetirizine',    brand: 'Okacet',        price: 13,  available: true,  stock_count: 160 },
            { name: 'Aspirin',       brand: 'Loprin',        price: 18,  available: true,  stock_count: 140 },
            { name: 'Pantoprazole',  brand: 'Nexpro 40',     price: 38,  available: true,  stock_count: 65  },
            { name: 'Metformin',     brand: 'Walaphage',     price: 38,  available: true,  stock_count: 70  },
            { name: 'Vitamin B12',   brand: 'Methylpath',    price: 85,  available: true,  stock_count: 22  },
            { name: 'Amlodipine',    brand: 'Amlosafe 5',    price: 48,  available: true,  stock_count: 38  },
            { name: 'Doxycycline',   brand: 'Doxiford',      price: 54,  available: false, stock_count: 0   },
        ],
    },
    {
        name: 'Netmeds Store — Kondhwa',
        address: 'Kondhwa Main Road, Pune – 411048',
        location: { lat: 18.4720, lng: 73.8870 },
        maps_url: 'https://www.google.com/maps?q=18.4720,73.8870',
        rating: 4.2, phone: '+91-20-6789-0011', isOpen: true,
        openHours: '8am – 10pm',
        medicines: [
            { name: 'Paracetamol',   brand: 'Calpol',        price: 15,  available: true,  stock_count: 300 },
            { name: 'Ibuprofen',     brand: 'Brufen 400',    price: 23,  available: true,  stock_count: 140 },
            { name: 'Azithromycin',  brand: 'Azee 250',      price: 76,  available: true,  stock_count: 50  },
            { name: 'Pantoprazole',  brand: 'Pentastar',     price: 34,  available: true,  stock_count: 85  },
            { name: 'Cetirizine',    brand: 'Cetzine 5',     price: 11,  available: true,  stock_count: 250 },
            { name: 'Amoxicillin',   brand: 'Biomox',        price: 58,  available: true,  stock_count: 48  },
            { name: 'Metformin',     brand: 'Obimet SR',     price: 36,  available: true,  stock_count: 78  },
            { name: 'Aspirin',       brand: 'Aspirin 75',    price: 14,  available: true,  stock_count: 220 },
            { name: 'Vitamin D3',    brand: 'Arachitol 6L',  price: 255, available: true,  stock_count: 25  },
            { name: 'Montelukast',   brand: 'Montek LC',     price: 72,  available: true,  stock_count: 42  },
        ],
    },
    {
        name: 'Ram Medical Stores — Wanawadi',
        address: 'Wanawadi Market, Pune – 411040',
        location: { lat: 18.4820, lng: 73.8700 },
        maps_url: 'https://www.google.com/maps?q=18.4820,73.8700',
        rating: 4.0, phone: '+91-20-2683-2244', isOpen: true,
        openHours: '9am – 9:30pm',
        medicines: [
            { name: 'Paracetamol',   brand: 'Pyrigesic',     price: 16,  available: true,  stock_count: 220 },
            { name: 'Ibuprofen',     brand: 'Combiflam',     price: 30,  available: true,  stock_count: 100 },
            { name: 'Azithromycin',  brand: 'ATM 500',       price: 82,  available: true,  stock_count: 35  },
            { name: 'Cetirizine',    brand: 'Rcet',          price: 13,  available: true,  stock_count: 175 },
            { name: 'Amoxicillin',   brand: 'Amoxil',        price: 65,  available: true,  stock_count: 40  },
            { name: 'Pantoprazole',  brand: 'Rantac D',      price: 37,  available: true,  stock_count: 68  },
            { name: 'Amlodipine',    brand: 'Amlodac',       price: 50,  available: true,  stock_count: 42  },
            { name: 'Vitamin B12',   brand: 'Nervup OD',     price: 92,  available: true,  stock_count: 16  },
            { name: 'Aspirin',       brand: 'Cardace',       price: 20,  available: true,  stock_count: 130 },
            { name: 'Doxycycline',   brand: 'Doxiford-100',  price: 57,  available: true,  stock_count: 26  },
        ],
    },
    {
        name: 'Durga Medical — Market Yard',
        address: 'Market Yard, Gultekdi, Pune – 411037',
        location: { lat: 18.4630, lng: 73.8390 },
        maps_url: 'https://www.google.com/maps?q=18.4630,73.8390',
        rating: 4.1, phone: '+91-20-2421-0099', isOpen: true,
        openHours: '8am – 10pm',
        medicines: [
            { name: 'Paracetamol',   brand: 'Metacin',       price: 16,  available: true,  stock_count: 260 },
            { name: 'Ibuprofen',     brand: 'Brufen-SR',     price: 27,  available: true,  stock_count: 120 },
            { name: 'Azithromycin',  brand: 'Zithrox 500',   price: 84,  available: true,  stock_count: 38  },
            { name: 'Pantoprazole',  brand: 'Protonix 40',   price: 39,  available: true,  stock_count: 70  },
            { name: 'Cetirizine',    brand: 'Cetsafe',       price: 12,  available: true,  stock_count: 210 },
            { name: 'Amoxicillin',   brand: 'Himox',         price: 62,  available: true,  stock_count: 52  },
            { name: 'Metformin',     brand: 'Glycomet Trio', price: 46,  available: true,  stock_count: 55  },
            { name: 'Vitamin D3',    brand: 'Biomax D3',     price: 265, available: true,  stock_count: 18  },
            { name: 'Aspirin',       brand: 'Ecosprin AV',   price: 21,  available: true,  stock_count: 140 },
            { name: 'Montelukast',   brand: 'Romilast LC',   price: 74,  available: true,  stock_count: 38  },
        ],
    },
    {
        name: '1mg Partner Store — Dhankawadi',
        address: 'Dhankawadi, Pune – 411043',
        location: { lat: 18.4510, lng: 73.8560 },
        maps_url: 'https://www.google.com/maps?q=18.4510,73.8560',
        rating: 4.3, phone: '+91-20-6601-7788', isOpen: true,
        openHours: '9am – 11pm',
        medicines: [
            { name: 'Paracetamol',   brand: 'Dolo 650',      price: 19,  available: true,  stock_count: 380 },
            { name: 'Ibuprofen',     brand: 'Ibugesic Plus', price: 25,  available: true,  stock_count: 145 },
            { name: 'Azithromycin',  brand: 'Azilide 250',   price: 79,  available: true,  stock_count: 45  },
            { name: 'Pantoprazole',  brand: 'Pantowin 40',   price: 35,  available: true,  stock_count: 95  },
            { name: 'Cetirizine',    brand: 'Cetcip',        price: 12,  available: true,  stock_count: 230 },
            { name: 'Amoxicillin',   brand: 'Amoxyclav',     price: 68,  available: true,  stock_count: 36  },
            { name: 'Metformin',     brand: 'Glucored',      price: 41,  available: true,  stock_count: 72  },
            { name: 'Amlodipine',    brand: 'Amlopin',       price: 54,  available: true,  stock_count: 38  },
            { name: 'Vitamin B12',   brand: 'Cobadex CZS',   price: 95,  available: true,  stock_count: 20  },
            { name: 'Doxycycline',   brand: 'Doxylab',       price: 55,  available: true,  stock_count: 28  },
        ],
    },
    {
        name: 'Life Pharmacy — Narhe',
        address: 'Narhe Ambegaon Rd, Pune – 411041',
        location: { lat: 18.4380, lng: 73.8340 },
        maps_url: 'https://www.google.com/maps?q=18.4380,73.8340',
        rating: 3.7, phone: '+91-20-6745-8800', isOpen: false,
        openHours: '9am – 8pm',
        medicines: [
            { name: 'Paracetamol',   brand: 'Paracip',       price: 14,  available: true,  stock_count: 180 },
            { name: 'Cetirizine',    brand: 'Allercet',      price: 11,  available: true,  stock_count: 160 },
            { name: 'Amoxicillin',   brand: 'Cipmox',        price: 58,  available: true,  stock_count: 42  },
            { name: 'Ibuprofen',     brand: 'Ibuact',        price: 22,  available: true,  stock_count: 100 },
            { name: 'Metformin',     brand: 'Walaphage SR',  price: 35,  available: true,  stock_count: 62  },
            { name: 'Aspirin',       brand: 'Aspicot',       price: 17,  available: true,  stock_count: 150 },
            { name: 'Pantoprazole',  brand: 'Izra 40',       price: 33,  available: true,  stock_count: 72  },
            { name: 'Vitamin D3',    brand: 'Calcitas D',    price: 248, available: true,  stock_count: 14  },
        ],
    },
    {
        name: 'Ganesh Medical — Padmavathi Colony',
        address: 'Padmavathi Colony, Bibewadi, Pune – 411037',
        location: { lat: 18.4552, lng: 73.8425 },
        maps_url: 'https://www.google.com/maps?q=18.4552,73.8425',
        rating: 4.0, phone: '+91-20-2421-6677', isOpen: true,
        openHours: '8:30am – 9:30pm',
        medicines: [
            { name: 'Paracetamol',   brand: 'Crocin Pain',   price: 17,  available: true,  stock_count: 200 },
            { name: 'Ibuprofen',     brand: 'Brunat',        price: 24,  available: true,  stock_count: 110 },
            { name: 'Azithromycin',  brand: 'Macrozit 500',  price: 83,  available: true,  stock_count: 28  },
            { name: 'Pantoprazole',  brand: 'Peptonorm',     price: 36,  available: true,  stock_count: 80  },
            { name: 'Cetirizine',    brand: 'Cetzine Plus',  price: 13,  available: true,  stock_count: 190 },
            { name: 'Vitamin D3',    brand: 'D3 Must',       price: 258, available: true,  stock_count: 20  },
            { name: 'Aspirin',       brand: 'Aspiroyd',      price: 18,  available: true,  stock_count: 135 },
            { name: 'Metformin',     brand: 'Dibomet SR',    price: 39,  available: true,  stock_count: 68  },
            { name: 'Montelukast',   brand: 'Nucoxia M',     price: 70,  available: true,  stock_count: 38  },
            { name: 'Doxycycline',   brand: 'NovaDox',       price: 53,  available: true,  stock_count: 32  },
        ],
    },
    {
        name: 'Health First Pharmacy — Sahakarnagar',
        address: 'Sahakarnagar No.1, Pune – 411009',
        location: { lat: 18.5020, lng: 73.8560 },
        maps_url: 'https://www.google.com/maps?q=18.5020,73.8560',
        rating: 4.2, phone: '+91-20-2541-1133', isOpen: true,
        openHours: '8am – 10:30pm',
        medicines: [
            { name: 'Paracetamol',   brand: 'Dolo 500mg',    price: 18,  available: true,  stock_count: 240 },
            { name: 'Ibuprofen',     brand: 'Numol-Plus',    price: 26,  available: true,  stock_count: 130 },
            { name: 'Azithromycin',  brand: 'Zithrox 250',   price: 77,  available: true,  stock_count: 42  },
            { name: 'Pantoprazole',  brand: 'Pantocare 40',  price: 37,  available: true,  stock_count: 75  },
            { name: 'Cetirizine',    brand: 'Cetralean',     price: 13,  available: true,  stock_count: 200 },
            { name: 'Amoxicillin',   brand: 'Wymox 500',     price: 64,  available: true,  stock_count: 44  },
            { name: 'Metformin',     brand: 'Metlong SR',    price: 43,  available: true,  stock_count: 60  },
            { name: 'Amlodipine',    brand: 'Amlopres Z',    price: 56,  available: true,  stock_count: 36  },
            { name: 'Vitamin B12',   brand: 'Meva 1500',     price: 88,  available: true,  stock_count: 18  },
            { name: 'Aspirin',       brand: 'Clopilet A',    price: 24,  available: true,  stock_count: 110 },
        ],
    },
    {
        name: 'Swaroop Medical Store — Warje',
        address: 'Warje Bridge Road, Pune – 411058',
        location: { lat: 18.4880, lng: 73.8160 },
        maps_url: 'https://www.google.com/maps?q=18.4880,73.8160',
        rating: 3.9, phone: '+91-20-6601-9922', isOpen: true,
        openHours: '9am – 9pm',
        medicines: [
            { name: 'Paracetamol',   brand: 'Kalpol 500',    price: 15,  available: true,  stock_count: 210 },
            { name: 'Ibuprofen',     brand: 'Brufen-400',    price: 23,  available: true,  stock_count: 125 },
            { name: 'Cetirizine',    brand: 'Cetgel',        price: 11,  available: true,  stock_count: 180 },
            { name: 'Amoxicillin',   brand: 'Amopen 500',    price: 60,  available: true,  stock_count: 45  },
            { name: 'Pantoprazole',  brand: 'Gastropan',     price: 34,  available: true,  stock_count: 78  },
            { name: 'Metformin',     brand: 'Formet SR',     price: 37,  available: true,  stock_count: 66  },
            { name: 'Aspirin',       brand: 'Tinsprin',      price: 17,  available: true,  stock_count: 145 },
            { name: 'Vitamin D3',    brand: 'D3 Now',        price: 252, available: true,  stock_count: 16  },
            { name: 'Doxycycline',   brand: 'Doxin',         price: 51,  available: false, stock_count: 0   },
            { name: 'Montelukast',   brand: 'Montair 10',    price: 73,  available: true,  stock_count: 34  },
        ],
    },
    {
        name: 'City Pharmacy — Balaji Nagar',
        address: 'Balaji Nagar, Bibewadi, Pune – 411037',
        location: { lat: 18.4618, lng: 73.8508 },
        maps_url: 'https://www.google.com/maps?q=18.4618,73.8508',
        rating: 4.2, phone: '+91-20-2421-5544', isOpen: true,
        openHours: '8am – 11pm',
        medicines: [
            { name: 'Paracetamol',   brand: 'Crocin Act',    price: 19,  available: true,  stock_count: 280 },
            { name: 'Ibuprofen',     brand: 'Combiflam Plus',price: 29,  available: true,  stock_count: 115 },
            { name: 'Azithromycin',  brand: 'Z-pac 500',     price: 87,  available: true,  stock_count: 32  },
            { name: 'Pantoprazole',  brand: 'Pan-D 40mg',    price: 41,  available: true,  stock_count: 65  },
            { name: 'Cetirizine',    brand: 'Cetzine 10mg',  price: 14,  available: true,  stock_count: 215 },
            { name: 'Amoxicillin',   brand: 'Clavam 625',    price: 72,  available: true,  stock_count: 30  },
            { name: 'Metformin',     brand: 'Glycinorm-M',   price: 44,  available: true,  stock_count: 58  },
            { name: 'Amlodipine',    brand: 'Exforge',       price: 58,  available: true,  stock_count: 32  },
            { name: 'Vitamin B12',   brand: 'Pregastar',     price: 96,  available: true,  stock_count: 16  },
            { name: 'Montelukast',   brand: 'Romilast',      price: 75,  available: true,  stock_count: 36  },
        ],
    },
    {
        name: 'Medico World — Pune Station Road',
        address: 'Station Road, Pune – 411001',
        location: { lat: 18.5297, lng: 73.8742 },
        maps_url: 'https://www.google.com/maps?q=18.5297,73.8742',
        rating: 4.4, phone: '+91-20-2612-4455', isOpen: true,
        openHours: '7:30am – 11pm',
        medicines: [
            { name: 'Paracetamol',   brand: 'Dolo 1g',       price: 23,  available: true,  stock_count: 400 },
            { name: 'Ibuprofen',     brand: 'Advil 400',     price: 32,  available: true,  stock_count: 90  },
            { name: 'Azithromycin',  brand: 'Zithrocin 500', price: 94,  available: true,  stock_count: 28  },
            { name: 'Pantoprazole',  brand: 'Pantac 40',     price: 43,  available: true,  stock_count: 55  },
            { name: 'Cetirizine',    brand: 'Cetlor',        price: 16,  available: true,  stock_count: 240 },
            { name: 'Amoxicillin',   brand: 'Amoxyclav 625', price: 75,  available: true,  stock_count: 26  },
            { name: 'Metformin',     brand: 'Gluconorm SR',  price: 47,  available: true,  stock_count: 54  },
            { name: 'Amlodipine',    brand: 'Amlvas 5',      price: 57,  available: true,  stock_count: 34  },
            { name: 'Vitamin D3',    brand: 'Tayo 60K',      price: 290, available: true,  stock_count: 22  },
            { name: 'Vitamin B12',   brand: 'Cobalmin Plus', price: 98,  available: true,  stock_count: 12  },
        ],
    },
];

// Seed in-memory store at module load
seedPharmacies(PHARMACY_SEED);

async function seedPharmaciesIfEmpty() {
    if (PharmacyModel) {
        try {
            const count = await PharmacyModel.countDocuments();
            const oldDemoCount = await PharmacyModel.countDocuments({
                address: /Bengaluru|Koramangala|Indiranagar|Whitefield|HSR|MG Road/i,
            });

            if (count === 0 || (count <= 5 && oldDemoCount === count)) {
                if (count > 0) {
                    await PharmacyModel.deleteMany({});
                }
                await PharmacyModel.insertMany(PHARMACY_SEED);
                console.log(`💊 Seeded ${PHARMACY_SEED.length} Pune pharmacies into MongoDB`);
            }
        } catch (_) { /* DB offline — in-memory already seeded */ }
    }
}

// ─── Helper: convert pharmacy doc → payload ──────────────────────────────────
function toPayload(p) {
    return {
        id:       p._id?.toString() || p.id,
        name:     p.name,
        address:  p.address,
        location: p.location,
        rating:   p.rating,
        phone:    p.phone,
        is_open:  p.isOpen ?? p.is_open ?? true,
        maps_url: p.maps_url || `https://www.google.com/maps?q=${p.location.lat},${p.location.lng}`,
        open_hours: p.openHours || p.open_hours || '',
        medicines: (p.medicines || []).map(m => ({
            name:        m.name,
            brand:       m.brand,
            price:       m.price,
            available:   m.available,
            stock_count: m.stock_count,
        })),
    };
}

// ─── POST /api/medicine/extract  (multipart prescription image) ───────────────
router.post('/extract', auth, upload.single('prescription'), async (req, res) => {
    try {
        let image_base64 = null;
        let text = req.body.text || '';

        if (req.file) {
            image_base64 = req.file.buffer.toString('base64');
        } else if (req.body.image_base64) {
            image_base64 = req.body.image_base64;
        }

        if (!text && !image_base64) {
            return res.status(400).json({ message: 'Provide prescription image or text' });
        }

        const { data } = await axios.post(`${ML_URL}/medicine/extract`, {
            text,
            image_base64: image_base64 || null,
        });
        res.json(data);
    } catch (err) {
        console.error('Extract error:', err.response?.data || err.message);
        res.status(500).json({ message: 'Medicine extraction failed', error: err.message });
    }
});

// ─── GET /api/medicine/pharmacies ────────────────────────────────────────────
router.get('/pharmacies', auth, async (req, res) => {
    if (PharmacyModel) {
        try {
            const pharmacies = await PharmacyModel.find({});
            if (pharmacies.length > 0) {
                return res.json({ pharmacies: pharmacies.map(toPayload), total: pharmacies.length });
            }
        } catch (_) { }
    }
    res.json({ pharmacies: memDb.pharmacies.map(toPayload), total: memDb.pharmacies.length });
});

// ─── POST /api/medicine/rank ──────────────────────────────────────────────────
router.post('/rank', auth, async (req, res) => {
    try {
        // Accept both frontend field name styles
        const user_location   = req.body.user_location  || req.body.userLocation;
        const medicines_needed = req.body.medicines_needed || req.body.medicines || [];

        if (!user_location || !medicines_needed?.length) {
            return res.status(400).json({ message: 'user_location and medicines_needed are required' });
        }

        let pharmacyList = [];
        if (PharmacyModel) {
            try {
                const docs = await PharmacyModel.find({});
                if (docs.length > 0) pharmacyList = docs;
            } catch (_) { }
        }
        if (pharmacyList.length === 0) pharmacyList = memDb.pharmacies;

        const { data } = await axios.post(`${ML_URL}/medicine/rank-pharmacies`, {
            user_location,
            medicines_needed,
            pharmacies: pharmacyList.map(toPayload),
        });

        res.json(data);
    } catch (err) {
        console.error('Rank error:', err.response?.data || err.message);
        res.status(500).json({ message: 'Pharmacy ranking failed', error: err.message });
    }
});

// ─── POST /api/medicine/seed  (re-seed all Pune pharmacies) ──────────────────
router.post('/seed', async (req, res) => {
    if (PharmacyModel) {
        try {
            await PharmacyModel.deleteMany({});
            await PharmacyModel.insertMany(PHARMACY_SEED);
        } catch (_) { }
    }
    memDb.pharmacies = [];
    memDb.pharmacies = PHARMACY_SEED.map((p, i) => ({ ...p, _id: `ph_${i}`, id: `ph_${i}` }));
    res.json({ message: `Re-seeded ${PHARMACY_SEED.length} Pune pharmacies`, count: PHARMACY_SEED.length });
});

module.exports = { router, seedPharmaciesIfEmpty };
