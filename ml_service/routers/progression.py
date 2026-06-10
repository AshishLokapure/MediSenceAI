from fastapi import APIRouter, File, UploadFile
from models.schemas import ProgressionResult
from services.progression_service import analyze_progression

router = APIRouter()

@router.post("/analyze", response_model=ProgressionResult)
async def analyze_progression_endpoint(
    scan1: UploadFile = File(...),
    scan2: UploadFile = File(...)
):
    """
    Analyzes historical and current scans to track disease progression.
    Returns delta heatmap indicating worsened, improved, or stable conditions.
    """
    scan1_bytes = await scan1.read()
    scan2_bytes = await scan2.read()
    
    return analyze_progression(scan1_bytes, scan2_bytes)
