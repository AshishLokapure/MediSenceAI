from fastapi import APIRouter, Body
from models.schemas import ReportRequest, ReportResponse, ReportApproval
from services.report_service import generate_radiology_report, approve_report

router = APIRouter()

@router.post("/generate", response_model=ReportResponse)
async def generate_report_endpoint(request: ReportRequest):
    """
    Uses LLM/GenAI to auto-write a full radiology-style clinical report 
    based on the findings and diagnosis.
    """
    return generate_radiology_report(request)

@router.patch("/{report_id}/approve", response_model=ReportResponse)
async def approve_report_endpoint(report_id: str, approval: ReportApproval = Body(...)):
    """
    Allows the doctor to review, edit, and formally approve the AI-generated report.
    """
    return approve_report(report_id, approval)
