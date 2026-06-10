from fastapi import APIRouter

router = APIRouter()

@router.post("/ocr-summary")
async def extract_and_summarize_report():
    return {
        "extracted_text": "MOCK OCR TEXT...",
        "summary": "This is a mock summary of the uploaded report."
    }
