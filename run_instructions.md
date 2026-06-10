# How to Run MediSense AI

This guide provides step-by-step instructions to set up and run all three components of the MediSense AI project: the MongoDB Database, the Node.js Backend Server, the Python ML Service, and the React Frontend.

## Prerequisites
Before you begin, ensure you have the following installed on your machine:
- **Node.js** (v18 or higher recommended)
- **Python** (v3.10 or higher recommended)
- **Git** (optional, for version control)

---

## Step 1: Set up the Python ML Service
The ML service uses FastAPI and Python to process machine learning tasks. It runs on port `8000`.

1. **Open a terminal** and navigate to the ML service directory:
   ```bash
   cd "d:\4th sem CSE(AI)\EDI\MediSenceAi\ml_service"
   ```
2. **Create a virtual environment** to keep dependencies isolated:
   ```bash
   python -m venv venv
   ```
3. **Activate the virtual environment**:
   - On Windows:
     ```bash.\venv\Scripts\activate
     
     ```
   - On macOS/Linux:
     ```bash
     source venv/bin/activate
     ```
4. **Install the required dependencies**:
   ```bash
   pip install -r requirements.txt
   ```
5. **Set up Environment Variables**:
   Ensure the [.env](file:///d:/4th%20sem%20CSE%28AI%29/EDI/MediSenceAi/server/.env) file in [ml_service/.env](file:///d:/4th%20sem%20CSE%28AI%29/EDI/MediSenceAi/ml_service/.env) contains your Gemini API key:
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   ```
6. **Run the ML Service**:
   ```bash
   uvicorn main:app --reload
   ```
   *(The ML service will now be running at http://localhost:8000)*

---

## Step 2: Set up the Node.js Backend Server
The backend server uses Express and MongoDB. It runs on port `5000`.

1. **Open a new terminal window/tab** and navigate to the server directory:
   ```bash
   cd "d:\4th sem CSE(AI)\EDI\MediSenceAi\server"
   ```
2. **Install Node.js dependencies**:
   ```bash
   npm install
   ```
3. **Set up Environment Variables**:
   Ensure the [.env](file:///d:/4th%20sem%20CSE%28AI%29/EDI/MediSenceAi/server/.env) file in [server/.env](file:///d:/4th%20sem%20CSE%28AI%29/EDI/MediSenceAi/server/.env) is properly configured. It should look like this (already set in your project):
   ```env
   PORT=5000
   MONGODB_URI=mongodb://ashishlokapure19_db_user:...[your-mongodb-uri]...
   JWT_SECRET=medisense_jwt_secret_key_2024_very_long_and_secure
   JWT_REFRESH_SECRET=medisense_refresh_secret_2024
   ML_SERVICE_URL=http://localhost:8000
   CLIENT_URL=http://localhost:5173
   NODE_ENV=development
   ```
4. **Run the Backend Server**:
   ```bash
   npm run dev
   ```
   *(The server will now be running at http://localhost:5000)*

---

## Step 3: Set up the React Frontend
The frontend uses React and Vite. It runs on port `5173`.

1. **Open a third terminal window/tab** and navigate to the client directory:
   ```bash
   cd "d:\4th sem CSE(AI)\EDI\MediSenceAi\ml_service\client"
   ```
2. **Install Node.js dependencies**:
   ```bash
   npm install
   ```
3. **Run the React Development Server**:
   ```bash
   npm run dev
   ```
   *(The frontend will now be accessible at http://localhost:5173)*

---

## Summary of Running Services
To use the application fully, you must have all three terminals running simultaneously:
1. **ML Service**: http://localhost:8000
2. **Backend Server**: http://localhost:5000
3. **Frontend App**: http://localhost:5173

Visit `http://localhost:5173` in your browser to start using MediSense AI!
