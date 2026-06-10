import os
import joblib
import pandas as pd
import numpy as np
import logging

logger = logging.getLogger(__name__)

# Paths
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL_PATH = os.path.join(BASE_DIR, "models", "diet_model.pkl")
SCALER_PATH = os.path.join(BASE_DIR, "models", "scaler.pkl")

# Load models safely
model = None
scaler = None
try:
    if os.path.exists(MODEL_PATH) and os.path.exists(SCALER_PATH):
        model = joblib.load(MODEL_PATH)
        scaler = joblib.load(SCALER_PATH)
        logger.info("Loaded Diet ML Model and Scaler successfully.")
    else:
        logger.warning("ML Models (diet_model.pkl, scaler.pkl) not found in ml_service/models/")
except Exception as e:
    logger.error(f"Error loading ML models: {e}")

FOOD_MODELS_ORDER = [
    "rec_ragi", "rec_palak", "rec_oats", "rec_bajra", "rec_methi", 
    "rec_flaxseed", "rec_karela", "rec_amla", "rec_rajma", "rec_sesame", 
    "rec_walnuts", "rec_curd", "rec_drumstick", "rec_amaranth", "rec_horsegram",
    "avoid_rice", "avoid_maida", "avoid_fried", "avoid_red_meat", "avoid_sugar"
]

def map_gender(g):
    g = str(g).lower()
    return 1 if g == 'male' else 0

def get_diet_inference(patient_data: dict, biomarkers: list = None) -> dict:
    """"
     patient_data requires:
       age, gender, weight_kg, height_cm, activity_level, health_goals, diet_type, medical_conditions, bmi
    """
    if model is None or scaler is None:
        logger.warning("ML Model not loaded, returning empty flags")
        return { "add_foods": [], "avoid_foods": [] }
        
    # Default Indian Biomarker Values
    bm_dict = {
        "hemoglobin": 14.0 if map_gender(patient_data.get('gender')) == 1 else 12.5,
        "hba1c": 5.4,
        "vitamin_d": 20.0,
        "vitamin_b12": 350.0,
        "ferritin": 45.0,
        "tsh": 2.0,
        "ldl": 100.0,
        "hdl": 45.0 if map_gender(patient_data.get('gender')) == 1 else 52.0,
        "uric_acid": 5.0,
        "calcium": 9.0
    }
    
    # Override with actual biomarkers if present
    if biomarkers:
        for b in biomarkers:
            name = b.get('name', '').lower().replace(' ', '_')
            try:
                # Strip letters to convert "12.5 ng/mL" -> 12.5
                val = float(''.join(c for c in str(b.get('value', '0')) if c.isdigit() or c == '.'))
                if "hemoglobin" in name: bm_dict["hemoglobin"] = val
                elif "hba1c" in name: bm_dict["hba1c"] = val
                elif "vitamin_d" in name or "vit d" in name: bm_dict["vitamin_d"] = val
                elif "b12" in name: bm_dict["vitamin_b12"] = val
                elif "ferritin" in name: bm_dict["ferritin"] = val
                elif "tsh" in name: bm_dict["tsh"] = val
                elif "ldl" in name: bm_dict["ldl"] = val
                elif "hdl" in name: bm_dict["hdl"] = val
                elif "uric" in name: bm_dict["uric_acid"] = val
                elif "calcium" in name: bm_dict["calcium"] = val
            except:
                pass

    age = patient_data.get('age', 30)
    gender = map_gender(patient_data.get('gender'))
    bmi = patient_data.get('bmi', 22.0)
    
    act = patient_data.get('activity_level', 'moderate').lower()
    act_sed = 1 if act == 'sedentary' else 0
    act_light = 1 if act == 'light' else 0
    act_mod = 1 if act == 'moderate' else 0
    act_active = 1 if act == 'active' else 0
    
    goals = [g.lower() for g in patient_data.get('health_goals', [])]
    goal_weight_loss = 1 if 'weight loss' in goals else 0
    goal_muscle = 1 if 'muscle gain' in goals else 0
    goal_heart = 1 if 'heart health' in goals else 0
    goal_diabetes = 1 if 'manage diabetes' in goals else 0
    
    dt = patient_data.get('diet_type', 'vegetarian').lower()
    diet_veg = 1 if dt == 'vegetarian' else 0
    diet_nonveg = 1 if dt == 'non-veg' or dt == 'nonveg' else 0
    diet_vegan = 1 if dt == 'vegan' else 0
    
    conds = [c.lower() for c in patient_data.get('medical_conditions', [])]
    has_diabetes = 1 if 'diabetes' in conds else 0
    has_htn = 1 if 'hypertension' in conds else 0
    has_thyroid = 1 if 'thyroid' in conds else 0
    has_pcod = 1 if 'pcod' in conds or 'pcos' in conds else 0
    
    # Construct exact 28 feature vector
    input_vector = [
        age, gender, bmi,
        act_sed, act_light, act_mod, act_active,
        bm_dict["hemoglobin"], bm_dict["hba1c"], bm_dict["vitamin_d"], bm_dict["vitamin_b12"],
        bm_dict["ferritin"], bm_dict["tsh"], bm_dict["ldl"], bm_dict["hdl"], bm_dict["uric_acid"], bm_dict["calcium"],
        goal_weight_loss, goal_muscle, goal_heart, goal_diabetes,
        diet_veg, diet_nonveg, diet_vegan,
        has_diabetes, has_htn, has_thyroid, has_pcod
    ]
    
    try:
        # Scale
        warnings_suppressed = True # Assume valid format
        input_scaled = scaler.transform([input_vector])
        
        # Predict
        predictions = model.predict(input_scaled)[0] # Array of 20
        
        add_foods = []
        avoid_foods = []
        
        # Map 1s and 0s back to words
        for i, val in enumerate(predictions):
            if val == 1:
                label = FOOD_MODELS_ORDER[i]
                item_name = label.replace("rec_", "").replace("avoid_", "").replace("_", " ").title()
                if label.startswith("rec_"):
                    add_foods.append(item_name)
                elif label.startswith("avoid_"):
                    avoid_foods.append(item_name)
                    
        return {
            "add_foods": add_foods,
            "avoid_foods": avoid_foods,
            "raw_predictions": predictions.tolist()
        }
    except Exception as e:
        logger.error(f"Inference error: {e}")
        return { "add_foods": [], "avoid_foods": [] }
