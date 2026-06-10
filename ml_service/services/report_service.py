import uuid
import random
from models.schemas import ReportResponse, ReportRequest, ReportApproval

def generate_radiology_report(request: ReportRequest) -> ReportResponse:
    """
    Generates a full radiology-style report in plain English using LLM (GPT-4/Gemini).
    """
    # ── MOCK: Replace with real LLM completion call
    # prompt = f"Write a radiology report for {request.diagnosis} given these findings: {request.findings}"
    # response = llm_client.generate(prompt)
    
    patient_context = "adult patient"
    if request.patient_info and "age" in request.patient_info:
        patient_context = f"{request.patient_info['age']}yo patient"

    report_text = (
        f"RADIOLOGY REPORT\n"
        f"INDICATION: {patient_context} presenting for evaluation.\n\n"
        f"FINDINGS: The provided multimodal/image analysis shows: {', '.join(request.findings)}. "
        f"Overall presentation is consistent with {request.diagnosis}.\n\n"
        f"IMPRESSION:\n"
        f"1. {request.diagnosis.upper()}\n"
        f"2. Recommend clinical correlation and appropriate medical management."
    )
    
    report_id = str(uuid.uuid4())
    
    return ReportResponse(
        report_id=report_id,
        report_text=report_text,
        status="draft"
    )

def approve_report(report_id: str, approval: ReportApproval) -> ReportResponse:
    """
    Saves the doctor-approved/edited report to the database.
    """
    # ── MOCK: Replace with DB save operation
    # db.reports.update_one({"_id": report_id}, {"$set": {"text": approval.approved_text, "status": "approved"}})
    
    return ReportResponse(
        report_id=report_id,
        report_text=approval.approved_text,
        status="approved"
    )
