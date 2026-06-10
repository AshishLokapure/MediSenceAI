from fastapi import APIRouter, HTTPException, BackgroundTasks, UploadFile, File, Form
from fastapi.responses import StreamingResponse
from models.schemas import DietPlanRequest
from services.diet_service import diet_service
import traceback

router = APIRouter()

@router.post("/analyze-blood")
async def analyze_blood_report(
    file: UploadFile = File(...),
    gender: str = Form("male"),
):
    try:
        content = await file.read()
        return diet_service.extract_biomarkers(content, file.filename, gender)
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/generate")
async def generate_diet_plan(req: DietPlanRequest):
    try:
        plan = diet_service.generate_plan(req)
        return plan
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/generate-pdf")
async def generate_diet_pdf(plan_data: dict):
    try:
        pdf_buffer = diet_service.generate_pdf(plan_data)
        
        # Return as streaming response
        return StreamingResponse(
            pdf_buffer, 
            media_type="application/pdf",
            headers={
                "Content-Disposition": f"attachment; filename=MediSense_Plan.pdf"
            }
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/food-database")
async def get_food_database(category: str = None, search: str = None, limit: int = 50):
    """Browse all 528 ICMR Indian foods. Filter by category or search by name."""
    try:
        from services.diet_service import FOOD_DB
        foods = FOOD_DB
        if category:
            foods = [f for f in foods if category.lower() in f.get('category','').lower()]
        if search:
            foods = [f for f in foods if search.lower() in f.get('food_name','').lower()]
        return {
            'total': len(foods),
            'foods': foods[:limit],
            'source': 'Indian Food Composition Tables 2017 — NIN/ICMR Hyderabad'
        }
    except Exception as e:
        return {"error": str(e)}

@router.get("/model-info")
async def model_info():
    """Returns info about the trained model"""
    try:
        from services.diet_service import META
        return {
            'model_type':      META.get('model', 'Random Forest'),
            'training_samples': META.get('n_samples', 0),
            'accuracy':        META.get('overall_accuracy', '99%'),
            'dataset':         META.get('dataset', 'ICMR'),
            'foods_in_db':     META.get('n_foods_in_db', 528),
            'features':        META.get('feature_cols', []),
            'predictions':     list(META.get('food_labels', {}).keys()),
        }
    except Exception as e:
        return {"error": str(e)}
