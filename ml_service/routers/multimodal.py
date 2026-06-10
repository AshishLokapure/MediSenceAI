from fastapi import APIRouter, File, UploadFile, Form
from models.schemas import MultimodalResult
from services.multimodal_service import analyze_multimodal

router = APIRouter()

@router.post("/analyze", response_model=MultimodalResult)
async def analyze_multimodal_endpoint(
    symptoms_text: str = Form(...),
    image: UploadFile = File(...),
    audio: UploadFile = File(...)
):
    """
    Fuses insights from Image (X-ray), Audio (Coughs) and Text (Symptoms) 
    for highly accurate multimodal diagnosis.
    """
    image_bytes = await image.read()
    audio_bytes = await audio.read()
    
    return analyze_multimodal(image_bytes, audio_bytes, symptoms_text)
