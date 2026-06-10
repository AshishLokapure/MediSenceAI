from pathlib import Path
import logging

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / ".env")  # Load ml_service/.env

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routers import diagnostic, risk, medibot, records, medicine, progression, multimodal, report, diet

logger = logging.getLogger(__name__)

app = FastAPI(
    title="MediSense AI Microservice",
    description="AI/ML backend for the MediSense platform (Diagnostics, Risk, NLP)",
    version="1.0.0"
)

# Allow CORS for Node backend & React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from routers import news

app.include_router(diagnostic.router, prefix="/diagnostic", tags=["Diagnostic"])
app.include_router(risk.router, prefix="/risk", tags=["Risk"])
app.include_router(medibot.router, prefix="/medibot", tags=["MediBot"])
app.include_router(records.router, prefix="/records", tags=["Records"])
app.include_router(medicine.router, prefix="/medicine", tags=["Medicine Finder"])
app.include_router(progression.router, prefix="/api/progression", tags=["Progression"])
app.include_router(multimodal.router, prefix="/api/multimodal", tags=["Multimodal Fusion"])
app.include_router(report.router, prefix="/api/report", tags=["Clinical Report"])
app.include_router(diet.router, prefix="/api/diet", tags=["Diet Planner"])
app.include_router(news.router, prefix="/api/news", tags=["News Intelligence"])


@app.on_event("startup")
async def preload_models():
    """Pre-load heavy ML models on startup so first request is fast."""
    try:
        from services.mri_service import _load_model as load_tumor_model, _is_tf_available
        if _is_tf_available():
            logger.info("Pre-loading brain tumor model...")
            model = load_tumor_model()
            if model:
                logger.info("✅ Brain tumor model pre-loaded successfully!")
            else:
                logger.warning("⚠ Brain tumor model could not be loaded")

            # Pre-load Alzheimer model
            from services.alzheimer_service import _load_model as load_alzheimer_model
            logger.info("Pre-loading Alzheimer model...")
            alz_model = load_alzheimer_model()
            if alz_model:
                logger.info("✅ Alzheimer model pre-loaded successfully!")
            else:
                logger.warning("⚠ Alzheimer model could not be loaded")
        else:
            logger.info("TensorFlow not installed — models will use demo mode")
    except Exception as e:
        logger.warning(f"Model pre-loading skipped: {e}")


@app.get("/")
def read_root():
    return {"status": "ok", "service": "MediSense AI ML Service"}
