import random

# ── MOCK: Replace this with real model code
# import torch
# import torchvision.transforms as transforms
# from .model import CNN_Diagnoser

def analyze_diagnostic_image(image_bytes: bytes, image_type: str) -> dict:
    """
    Simulates CNN diagnostic inference.
    """
    # ── MOCK: In a real app:
    # 1. img = preprocess(image_bytes)
    # 2. preds = model(img)
    # 3. heatmap = generate_gradcam(model, img)
    # 4. return results

    if image_type == "chest":
        diseases = ["Pneumonia", "Tuberculosis", "Normal", "Cardiomegaly"]
        disease = random.choices(diseases, weights=[0.4, 0.2, 0.3, 0.1])[0]
        
        if disease == "Normal":
            findings = ["Clear lungs", "Normal heart size"]
            severity = "normal"
            recommendations = ["No action required"]
        else:
            findings = ["Patchy opacities in lower lobes", "Consolidation"]
            severity = random.choice(["mild", "moderate", "severe"])
            recommendations = ["Consult pulmonologist", "Follow up"]
            
    elif image_type == "skin":
        diseases = ["Melanoma", "Basal Cell Carcinoma", "Benign Nevus"]
        disease = random.choices(diseases, weights=[0.2, 0.3, 0.5])[0]
        
        if disease == "Benign Nevus":
            findings = ["Regular borders", "Even pigmentation"]
            severity = "normal"
            recommendations = ["Monitor for changes", "Use sunscreen"]
        else:
            findings = ["Irregular borders", "Color variation"]
            severity = random.choice(["moderate", "severe"])
            recommendations = ["Urgent dermatology consult", "Biopsy"]
            
    else:
        disease = "Unknown Scan Type"
        findings = ["Cannot analyze this image format reliably"]
        severity = "normal"
        recommendations = ["Please upload a valid image"]

    confidence = round(random.uniform(0.75, 0.99), 2) if disease != "Normal" else round(random.uniform(0.90, 0.99), 2)
    
    return {
        "disease": disease,
        "confidence": confidence,
        "findings": findings,
        "severity": severity,
        "recommendations": recommendations,
        "heatmap_base64": None
    }
