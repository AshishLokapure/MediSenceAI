# 🏥 MediSenseAI

### AI-Powered Smart Healthcare & Medical Intelligence Platform

MediSenseAI is an intelligent healthcare platform that integrates **AI-based disease diagnosis, personalized wellness recommendations, medicine discovery, chatbot assistance, and health record management** into a single ecosystem.

The project combines **Computer Vision, Machine Learning, NLP, OCR, and Recommendation Systems** to provide smarter and more accessible healthcare services.

---

# 🚀 Features

- 🧠 Brain Tumor MRI Detection
- 🩺 Alzheimer Disease Detection
- 🫁 Chest X-ray Disease Detection
- 🤖 MediBot (Gemini-powered Healthcare Chatbot)
- 🍎 Personalized Diet Recommendation
- 🏋️ Personalized Exercise Recommendation
- 💊 Smart Medicine Finder
- 📄 OCR-based Prescription Analysis
- 🧾 NER-based Medicine Extraction
- 📂 Health Records Management
- 📊 Interactive Dashboard
- 🔥 Explainable AI using Grad-CAM

---

# 🧠 AI Diagnostic Module

## 1. Brain Tumor Detection

- Model: **EfficientNetB3 + Transfer Learning**
- Dataset: Brain MRI Dataset
- Accuracy: **~96.43%**
- Features:
  - Multi-class tumor classification
  - Grad-CAM visualization
  - MRI image analysis

---

## 2. Alzheimer Detection

- Model: **DenseNet121 + Fine Tuning**
- Dataset: OASIS MRI Dataset
- Features:
  - Alzheimer stage classification
  - MRI-based prediction
  - Transfer learning architecture

---

## 3. Chest X-ray Disease Detection

- Model: **DenseNet121**
- Dataset: NIH Chest X-ray Dataset
- Features:
  - Multi-disease prediction
  - X-ray analysis
  - Medical image classification

---

# 🤖 MediBot

MediBot is a healthcare chatbot powered by the **Gemini API**.

### Features

- Health-related Q&A
- Basic symptom guidance
- AI-powered conversation
- Smart healthcare assistance

---

# 🍎 Diet Recommendation System

### Model

- Multi-Output Random Forest

### Dataset

- ICMR Indian Food Composition Dataset

### Features

- Personalized food recommendations
- Blood report-based analysis
- Nutritional planning
- Indian food database integration

---

# 🏋️ Exercise Recommendation System

### Model

- Random Forest Classifier

### Features

- Personalized exercise plans
- Clinical safety-based recommendations
- Health condition-aware exercise generation

---

# 💊 Medicine Finder Module

The Medicine Finder module recommends:

- Lowest-cost medicines
- Nearby pharmacies
- Medicine availability

### Workflow

Prescription Upload
⬇
Google Cloud Vision API (OCR)
⬇
Text Extraction
⬇
NER-based Medicine Extraction
⬇
Database Search
⬇
Location + Price Analysis
⬇
Best Pharmacy Recommendation

---

# 📂 Health Records Module

Users can:

- Upload MRI scans
- Upload X-rays
- Store prescriptions
- Manage lab reports
- Download/Delete records
- Maintain centralized medical history

---

# 🛠️ Tech Stack

## Frontend

- React.js
- Tailwind CSS

## Backend

- Node.js
- Express
- FastAPI (ML service)

## AI / ML

- TensorFlow / Keras
- Scikit-learn
- OpenCV

## APIs & NLP

- Gemini API
- Google Cloud Vision API
- NER

## Database

- MongoDB

## Tools

- Google Colab
- Kaggle
- GitHub
- VS Code

---

# 📊 Model Comparison

| Module | Model Used | Accuracy |
| --- | --- | --- |
| Brain Tumor Detection | EfficientNetB3 | 96.43% |
| Alzheimer Detection | DenseNet121 | 97–99% |
| Chest X-ray Detection | DenseNet121 | 75–85% |
| Diet Recommendation | Random Forest | 99.9% |
| Exercise Recommendation | Random Forest | 99.7% |

---

# 🏗️ System Architecture

```text
User
   ↓
Frontend Dashboard
   ↓
Backend APIs
   ↓
AI Diagnostic Module
   ├── Brain Tumor Model
   ├── Alzheimer Model
   └── Chest X-ray Model

Diet & Exercise Module
Medicine Finder Module
MediBot Chatbot
Health Records Module
   ↓
MongoDB Database
```

---

# 📸 Screenshots

> Add your dashboard screenshots here

![Dashboard](images/dashboard.png)
![Health Records](images/health-records.png)
![Medicine Finder](images/medicine-finder.png)

---

# ⚙️ Installation

## Clone Repository

```bash
git clone https://github.com/AshishLokapure/MediSenceAI.git
cd MediSenceAI
```

---

## Frontend Setup

```bash
cd client
npm install
npm run dev
```

---

## Backend Setup

### Node.js Backend

```bash
cd server
npm install
npm run dev
```

### Python ML Service

```bash
cd ml_service
python -m venv venv
# Windows
.\venv\Scripts\activate
# macOS / Linux
# source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload
```

---

# 📁 Project Structure

```text
MediSenseAI/
│
├── client/
├── server/
├── ml_service/
│   ├── models/
│   ├── routers/
│   ├── services/
│   └── requirements.txt
├── requirements.txt
├── run_instructions.md
└── README.md
```

---

# 🔮 Future Scope

- Real-time doctor consultation
- AI-based report summarization
- Voice-enabled healthcare assistant
- Cloud deployment
- Mobile application
- Wearable device integration

---

# 📚 References

- NIH Chest X-ray Dataset
- OASIS Alzheimer Dataset
- Brain MRI Dataset
- ICMR Food Composition Dataset
- TensorFlow Documentation
- Google Cloud Vision API
- Gemini API Documentation

---

# 👨‍💻 Contributors

- Ashish Lokapure
- Team MediSenseAI

---

# 📄 License

This project is developed for educational and research purposes.
