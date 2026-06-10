"""
Brain Tumor MRI Analysis Service
Uses EfficientNetB3 model trained on brain tumor MRI dataset.
Classes (alphabetical from flow_from_directory): glioma, meningioma, notumor, pituitary
"""

import os
import io
import base64
import logging
import numpy as np
from PIL import Image

logger = logging.getLogger(__name__)

# ── Model singleton ──────────────────────────────────────────────────────────
_model = None
_grad_model = None

IMG_SIZE = 300
LAST_CONV_LAYER = "top_conv"

# Class names in alphabetical order (matching flow_from_directory sorting)
CLASS_NAMES = ["Glioma Tumor", "Meningioma Tumor", "No Tumor", "Pituitary Tumor"]
CLASS_KEYS  = ["glioma", "meningioma", "notumor", "pituitary"]

# Model path — loaded from environment variable or default
MODEL_PATH = os.environ.get(
    "BRAIN_TUMOR_MODEL_PATH",
    r"D:\4th sem CSE(AI)\EDI\AI Diagnose\Brain MRI\tumor MRI\brain_tumor_efficientnetb3_final.h5"
)

# ── Disease info mapping ─────────────────────────────────────────────────────
DISEASE_INFO = {
    "glioma": {
        "findings": [
            "Irregular mass detected in cerebral region",
            "Diffuse infiltration pattern observed",
            "Signal intensity abnormality in white matter",
            "Possible edema surrounding the lesion"
        ],
        "severity": "severe",
        "recommendations": [
            "Immediate neurosurgical consultation required",
            "Recommend contrast-enhanced MRI for detailed assessment",
            "Consider biopsy for histological grading",
            "Discuss treatment options: surgery, radiation, chemotherapy"
        ]
    },
    "meningioma": {
        "findings": [
            "Well-defined extra-axial mass detected",
            "Dural tail sign observed",
            "Homogeneous enhancement pattern",
            "Possible compression of adjacent brain tissue"
        ],
        "severity": "moderate",
        "recommendations": [
            "Neurosurgical consultation recommended",
            "Monitor growth with follow-up MRI in 3-6 months",
            "Evaluate for surgical resection if symptomatic",
            "Consider stereotactic radiosurgery for small tumors"
        ]
    },
    "notumor": {
        "findings": [
            "No abnormal mass or lesion detected",
            "Normal brain parenchyma morphology",
            "Ventricles appear normal in size and shape",
            "No midline shift or edema observed"
        ],
        "severity": "normal",
        "recommendations": [
            "No immediate action required",
            "Continue routine health monitoring",
            "Repeat MRI if symptoms persist or worsen"
        ]
    },
    "pituitary": {
        "findings": [
            "Abnormality detected in sellar/parasellar region",
            "Pituitary gland enlargement observed",
            "Possible mass effect on optic chiasm",
            "Evaluate for hormonal dysfunction"
        ],
        "severity": "moderate",
        "recommendations": [
            "Endocrinology consultation recommended",
            "Hormonal panel blood work required",
            "Consider dedicated pituitary MRI protocol",
            "Evaluate visual fields for optic chiasm compression"
        ]
    }
}


def _load_model():
    """Load the TensorFlow model (singleton pattern)."""
    global _model, _grad_model

    if _model is not None:
        return _model

    try:
        import tensorflow as tf

        if not os.path.exists(MODEL_PATH):
            logger.error(f"Model file not found: {MODEL_PATH}")
            return None

        logger.info(f"Loading brain tumor model from: {MODEL_PATH}")
        _model = tf.keras.models.load_model(MODEL_PATH, compile=False)
        logger.info("Brain tumor model loaded successfully.")

        # Build Grad-CAM model
        _grad_model = tf.keras.models.Model(
            inputs=_model.inputs,
            outputs=[_model.get_layer(LAST_CONV_LAYER).output, _model.output]
        )
        logger.info("Grad-CAM model ready.")

        return _model

    except Exception as e:
        logger.error(f"Failed to load brain tumor model: {e}")
        _model = None
        _grad_model = None
        return None


def _preprocess_image(image_bytes: bytes) -> tuple:
    """
    Preprocess image bytes for EfficientNetB3.
    Returns (preprocessed_batch, original_rgb_array)
    """
    import tensorflow as tf
    from tensorflow.keras.applications.efficientnet import preprocess_input

    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    img_resized = img.resize((IMG_SIZE, IMG_SIZE), Image.LANCZOS)
    img_array = np.array(img_resized, dtype=np.float32)  # (300, 300, 3)
    original_array = img_array.copy()

    # Apply EfficientNet-specific preprocessing
    batch = preprocess_input(np.expand_dims(img_array, axis=0))  # (1, 300, 300, 3)

    return batch, original_array


def _generate_gradcam(batch: np.ndarray, pred_index: int) -> np.ndarray:
    """Generate Grad-CAM heatmap for the predicted class."""
    import tensorflow as tf

    if _grad_model is None:
        return None

    try:
        batch_tensor = tf.constant(batch, dtype=tf.float32)
        with tf.GradientTape() as tape:
            tape.watch(batch_tensor)
            conv_outputs, preds = _grad_model(batch_tensor)
            class_score = preds[:, pred_index]

        grads = tape.gradient(class_score, conv_outputs)
        pooled_grads = tf.reduce_mean(grads, axis=(0, 1, 2))
        conv_out = conv_outputs[0]
        heatmap = conv_out @ pooled_grads[..., tf.newaxis]
        heatmap = tf.squeeze(heatmap)
        heatmap = tf.maximum(heatmap, 0)
        heatmap = heatmap / (tf.reduce_max(heatmap) + 1e-8)
        return heatmap.numpy()

    except Exception as e:
        logger.error(f"Grad-CAM generation failed: {e}")
        return None


def _create_heatmap_overlay(original_array: np.ndarray, heatmap: np.ndarray) -> str:
    """Create a heatmap overlay image and return as base64 string."""
    import cv2

    heatmap_resized = cv2.resize(heatmap, (IMG_SIZE, IMG_SIZE))
    heatmap_colored = cv2.applyColorMap(np.uint8(255 * heatmap_resized), cv2.COLORMAP_JET)
    heatmap_colored = cv2.cvtColor(heatmap_colored, cv2.COLOR_BGR2RGB)

    superimposed = heatmap_colored * 0.4 + original_array
    superimposed = np.clip(superimposed, 0, 255).astype("uint8")

    # Encode to base64 PNG
    img = Image.fromarray(superimposed)
    buffer = io.BytesIO()
    img.save(buffer, format="PNG")
    buffer.seek(0)
    return base64.b64encode(buffer.read()).decode("utf-8")


def _create_raw_heatmap_base64(heatmap: np.ndarray) -> str:
    """Create a standalone heatmap image as base64 (no overlay)."""
    import cv2

    heatmap_resized = cv2.resize(heatmap, (IMG_SIZE, IMG_SIZE))
    heatmap_colored = cv2.applyColorMap(np.uint8(255 * heatmap_resized), cv2.COLORMAP_JET)
    heatmap_colored = cv2.cvtColor(heatmap_colored, cv2.COLOR_BGR2RGB)

    img = Image.fromarray(heatmap_colored)
    buffer = io.BytesIO()
    img.save(buffer, format="PNG")
    buffer.seek(0)
    return base64.b64encode(buffer.read()).decode("utf-8")


def _is_tf_available():
    """Check if TensorFlow is installed."""
    try:
        import tensorflow
        return True
    except ImportError:
        return False


def _generate_demo_result(image_bytes: bytes) -> dict:
    """Generate a realistic simulated result when TF is not installed."""
    import random

    # Use image hash as seed for consistent results per image
    seed = hash(image_bytes[:1000]) % 10000
    random.seed(seed)

    # Pick a random class weighted toward tumors for demo impact
    idx = random.choices([0, 1, 2, 3], weights=[0.3, 0.25, 0.15, 0.3])[0]
    disease_key = CLASS_KEYS[idx]
    disease_name = CLASS_NAMES[idx]
    info = DISEASE_INFO[disease_key]

    confidence = round(random.uniform(0.82, 0.97), 4) if idx != 2 else round(random.uniform(0.90, 0.99), 4)

    # Generate fake probabilities that sum roughly to 100
    probs = [round(random.uniform(2, 12), 2) for _ in range(4)]
    probs[idx] = round(confidence * 100, 2)
    total = sum(probs)
    all_predictions = {
        CLASS_NAMES[i]: round(probs[i] / total * 100, 2)
        for i in range(4)
    }

    return {
        "disease": disease_name,
        "confidence": confidence,
        "findings": info["findings"],
        "severity": info["severity"],
        "recommendations": info["recommendations"],
        "heatmap_base64": None,
        "raw_heatmap_base64": None,
        "all_predictions": all_predictions,
        "demo_mode": True,
        "note": "TensorFlow not installed — showing simulated result. Run: pip install tensorflow"
    }


def analyze_brain_mri(image_bytes: bytes) -> dict:
    """
    Analyze a brain MRI image for tumor detection.

    Returns dict with:
        - disease: predicted class name
        - confidence: prediction confidence (0-1)
        - findings: list of clinical finding strings
        - severity: 'normal', 'moderate', or 'severe'
        - recommendations: list of recommendation strings
        - heatmap_base64: base64-encoded Grad-CAM overlay image
        - raw_heatmap_base64: base64-encoded raw heatmap image
        - all_predictions: dict of all class probabilities
    """
    # Check if TensorFlow is available
    if not _is_tf_available():
        logger.warning("TensorFlow not installed — returning demo result")
        return _generate_demo_result(image_bytes)

    model = _load_model()

    if model is None:
        return {
            "disease": "Model Unavailable",
            "confidence": 0.0,
            "findings": ["Brain tumor model could not be loaded. Check server logs."],
            "severity": "normal",
            "recommendations": ["Please contact system administrator."],
            "heatmap_base64": None,
            "raw_heatmap_base64": None,
            "all_predictions": {}
        }

    try:
        # Preprocess
        batch, original_array = _preprocess_image(image_bytes)

        # Predict
        preds = model.predict(batch, verbose=0)[0]
        pred_index = int(np.argmax(preds))
        confidence = float(preds[pred_index])

        disease_key = CLASS_KEYS[pred_index]
        disease_name = CLASS_NAMES[pred_index]
        info = DISEASE_INFO[disease_key]

        # Generate Grad-CAM
        heatmap = _generate_gradcam(batch, pred_index)
        heatmap_b64 = None
        raw_heatmap_b64 = None

        if heatmap is not None:
            heatmap_b64 = _create_heatmap_overlay(original_array, heatmap)
            raw_heatmap_b64 = _create_raw_heatmap_base64(heatmap)

        # All predictions
        all_predictions = {
            CLASS_NAMES[i]: round(float(preds[i]) * 100, 2)
            for i in range(len(CLASS_NAMES))
        }

        return {
            "disease": disease_name,
            "confidence": round(confidence, 4),
            "findings": info["findings"],
            "severity": info["severity"],
            "recommendations": info["recommendations"],
            "heatmap_base64": heatmap_b64,
            "raw_heatmap_base64": raw_heatmap_b64,
            "all_predictions": all_predictions
        }

    except Exception as e:
        logger.error(f"Brain MRI analysis failed: {e}", exc_info=True)
        return {
            "disease": "Analysis Error",
            "confidence": 0.0,
            "findings": [f"An error occurred during analysis: {str(e)}"],
            "severity": "normal",
            "recommendations": ["Please try again with a different image."],
            "heatmap_base64": None,
            "raw_heatmap_base64": None,
            "all_predictions": {}
        }

