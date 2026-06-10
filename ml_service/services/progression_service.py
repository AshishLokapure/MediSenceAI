import random
from models.schemas import ProgressionResult

def analyze_progression(scan1_bytes: bytes, scan2_bytes: bytes) -> ProgressionResult:
    """
    Compares two scans over time to generate a Delta Heatmap.
    """
    # ── MOCK: Replace with real progression model
    # 1. img1 = preprocess(scan1_bytes)
    # 2. img2 = preprocess(scan2_bytes)
    # 3. delta, trend = progression_model(img1, img2)
    # 4. delta_heatmap = generate_delta_heatmap(delta)
    
    trends = ["Progressing", "Improving", "Stable"]
    trend = random.choice(trends)
    
    if trend == "Progressing":
        clinical_summary = "Disease appears to be progressing with increased opacities compared to previous scan."
        severity_change = "Worsened by ~15%"
    elif trend == "Improving":
        clinical_summary = "Positive response to treatment. Consolidation has decreased."
        severity_change = "Improved by ~25%"
    else:
        clinical_summary = "No significant changes detected between the two visits."
        severity_change = "Stable (0% change)"
        
    return ProgressionResult(
        trend=trend,
        severity_change=severity_change,
        clinical_summary=clinical_summary,
        delta_heatmap_base64=None  # MOCK: this would be the actual image overlay
    )
