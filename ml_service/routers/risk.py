from fastapi import APIRouter
from pydantic import BaseModel
from typing import List
import random

router = APIRouter()

class VitalsInput(BaseModel):
    age: int
    glucose: float
    bmi: float
    blood_pressure: float
    family_history: bool
    cholesterol: float = None

class ShapValue(BaseModel):
    feature: str
    value: float
    direction: str # 'risk' | 'protective'

class RiskResult(BaseModel):
    risk_level: str # 'High' | 'Moderate' | 'Low'
    probability: float
    shap_values: List[ShapValue]
    recommendations: List[str]

@router.post("/predict", response_model=RiskResult)
async def predict_risk(vitals: VitalsInput):
    """
    Simulates ML tabular risk prediction (e.g., XGBoost for Diabetes/Heart Disease).
    Returns explainable AI (SHAP-style) feature importance.
    """
    # Calculate a mock risk score
    base_risk = 0.1
    
    risk_factors = 0
    shap_vals = []
    
    # Age
    if vitals.age > 50:
        risk_factors += 0.15
        val = round(0.1 + random.uniform(0, 0.05), 2)
        shap_vals.append(ShapValue(feature="Age", value=val, direction="risk"))
    else:
        val = round(0.02 + random.uniform(0, 0.03), 2)
        shap_vals.append(ShapValue(feature="Age", value=val, direction="protective"))
        
    # Glucose
    if vitals.glucose > 140:
        risk_factors += 0.25
        val = round(0.2 + random.uniform(0, 0.08), 2)
        shap_vals.append(ShapValue(feature="Fasting Glucose", value=val, direction="risk"))
    else:
        val = round(0.05 + random.uniform(0, 0.05), 2)
        shap_vals.append(ShapValue(feature="Fasting Glucose", value=val, direction="protective"))
        
    # BMI
    if vitals.bmi > 30:
        risk_factors += 0.2
        val = round(0.15 + random.uniform(0, 0.05), 2)
        shap_vals.append(ShapValue(feature="BMI", value=val, direction="risk"))
    else:
        val = round(0.03 + random.uniform(0, 0.02), 2)
        shap_vals.append(ShapValue(feature="BMI", value=val, direction="protective"))
        
    # Family History
    if vitals.family_history:
        risk_factors += 0.1
        val = round(0.08 + random.uniform(0, 0.03), 2)
        shap_vals.append(ShapValue(feature="Family History", value=val, direction="risk"))
    else:
        val = round(0.01 + random.uniform(0, 0.02), 2)
        shap_vals.append(ShapValue(feature="Family History", value=val, direction="protective"))

    final_risk = min(0.95, base_risk + risk_factors + random.uniform(-0.05, 0.05))
    
    # Determine level and recommendations
    if final_risk > 0.6:
        level = "High"
        recs = [
            "Consult an endocrinologist within 1 week",
            "Start daily blood sugar monitoring",
            "Implement a low-carb diet",
            "30 mins of moderate exercise daily"
        ]
    elif final_risk > 0.3:
        level = "Moderate"
        recs = [
            "Schedule a routine checkup in 1 month",
            "Reduce refined sugar intake",
            "Increase physical activity",
            "Monitor weight"
        ]
    else:
        level = "Low"
        recs = [
            "Maintain current healthy lifestyle",
            "Continue routine annual checkups"
        ]
        
    return RiskResult(
        risk_level=level,
        probability=round(final_risk, 2),
        shap_values=shap_vals,
        recommendations=recs
    )
