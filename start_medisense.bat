@echo off
echo ==============================================
echo        Starting MediSense AI Services
echo ==============================================

echo [1/3] Starting Python ML Service on Port 8000...
start "MediSense ML Service" cmd /k "cd ml_service && .\venv\Scripts\activate && uvicorn main:app --reload"

echo [2/3] Starting Node.js Backend Server on Port 5000...
start "MediSense Backend Server" cmd /k "cd server && npm run dev"

echo [3/3] Starting React Frontend on Port 5173...
start "MediSense Frontend" cmd /k "cd client && npm run dev"

echo.
echo All services are launching in separate windows!
echo It may take a few seconds for the frontend to become available.
echo.
echo View the app at: http://localhost:5173/
echo.
pause
