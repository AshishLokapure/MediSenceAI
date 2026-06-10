from fastapi import APIRouter, File, UploadFile, Form
from fastapi.responses import JSONResponse
from models.schemas import DiagnosticResult
from services.diagnostic_service import analyze_diagnostic_image
from services.mri_service import analyze_brain_mri
from services.alzheimer_service import analyze_alzheimer_mri

router = APIRouter()

@router.post("/api/diagnostics/analyze", response_model=DiagnosticResult)
async def analyze_image(
    file: UploadFile = File(...),
    image_type: str = Form("chest")
):
    """
    Simulates CNN diagnostic inference using a robust backend mock.
    """
    content = await file.read()
    results = analyze_diagnostic_image(content, image_type)
    return DiagnosticResult(**results)


@router.post("/api/diagnostics/analyze-mri")
async def analyze_mri(
    file: UploadFile = File(...),
    scan_type: str = Form("tumor")
):
    """
    Analyze brain MRI images using real deep learning models.
    
    scan_type: 'tumor' for brain tumor detection, 'alzheimer' for Alzheimer's detection
    """
    content = await file.read()

    if scan_type == "tumor":
        results = analyze_brain_mri(content)
        return JSONResponse(content=results)

    elif scan_type == "alzheimer":
        results = analyze_alzheimer_mri(content)
        return JSONResponse(content=results)

    else:
        return JSONResponse(
            status_code=400,
            content={"error": f"Unknown scan type: {scan_type}"}
        )
