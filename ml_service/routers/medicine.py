from fastapi import APIRouter
from pydantic import BaseModel
from typing import List, Optional
import math
import base64

from services.medicine_ner_service import extract_from_image_base64, extract_from_text

router = APIRouter()

# ─── Pydantic Models ────────────────────────────────────────────────────────

class PrescriptionInput(BaseModel):
    text: str
    image_base64: Optional[str] = None

class ExtractedMedicine(BaseModel):
    name: str
    dosage: Optional[str] = None
    quantity: int = 1
    frequency: Optional[str] = None

class MedicineExtractResult(BaseModel):
    medicines: List[ExtractedMedicine]
    raw_text: str
    confidence: float

class PharmacyLocation(BaseModel):
    lat: float
    lng: float

class PharmacyMedicine(BaseModel):
    name: str
    brand: Optional[str] = None
    price: float
    available: bool
    stock_count: int = 0

class PharmacyInput(BaseModel):
    id: str
    name: str
    address: str
    location: PharmacyLocation
    rating: float
    phone: Optional[str] = None
    is_open: bool = True
    maps_url: Optional[str] = None
    open_hours: Optional[str] = None
    medicines: List[PharmacyMedicine]

class RankRequest(BaseModel):
    user_location: PharmacyLocation
    medicines_needed: List[str]
    pharmacies: List[PharmacyInput]

class RankedMedicine(BaseModel):
    name: str
    price: Optional[float]
    available: bool
    brand: Optional[str] = None

class RankedPharmacy(BaseModel):
    id: str
    name: str
    address: str
    location: PharmacyLocation
    rating: float
    phone: Optional[str]
    is_open: bool
    maps_url: Optional[str]
    open_hours: Optional[str]
    distance_km: float
    score: float
    medicines_found: int
    medicines_total: int
    total_cost: float
    ranked_medicines: List[RankedMedicine]

# ─── Medicine Keyword Database removed — now handled by PKL NER model ────────
# See services/medicine_ner_service.py

# ----------- placeholder to keep line references intact -----------
_PLACEHOLDER = {
    # Analgesics / Antipyretics
    "paracetamol":   {"aliases": ["acetaminophen", "crocin", "dolo", "calpol", "dolo 650", "metacin", "febrinil", "paracip", "kalpol"]},
    "ibuprofen":     {"aliases": ["brufen", "advil", "nurofen", "ibugesic", "combiflam", "numol"]},
    "aspirin":       {"aliases": ["disprin", "ecosprin", "loprin", "tinsprin", "aspicot"]},
    "diclofenac":    {"aliases": ["voveran", "voltaren"]},
    # Antibiotics
    "azithromycin":  {"aliases": ["zithromax", "azee", "azithral", "zithrox", "azilide", "macrozit"]},
    "amoxicillin":   {"aliases": ["mox", "amoxil", "cipmox", "himox", "biomox", "novamox", "amopen", "wymox", "clavam", "amoxyclav"]},
    "ciprofloxacin": {"aliases": ["cifran", "ciplox"]},
    "doxycycline":   {"aliases": ["doxy", "doxt", "doxylab", "doxiford", "nuvadox"]},
    "metronidazole": {"aliases": ["flagyl", "metrogyl"]},
    # GI
    "pantoprazole":  {"aliases": ["pantop", "pan40", "pantocid", "pan-d", "nexpro", "pantac", "peptonorm", "protonix", "gastropan"]},
    "omeprazole":    {"aliases": ["omez", "omesec"]},
    "ondansetron":   {"aliases": ["emeset", "ondaz"]},
    # Antihistamines
    "cetirizine":    {"aliases": ["cetzine", "alerid", "okacet", "cetcip", "allercet", "rcet", "cetralean", "cetlor", "cetgel"]},
    "loratadine":    {"aliases": ["claritin"]},
    "levocetrizine": {"aliases": ["levocet", "xyzal"]},
    # Vitamins / Supplements
    "vitamin d3":    {"aliases": ["calcirol", "d-rise", "arachitol", "uprise d3", "tayo", "calcitas", "d3 must", "biomax d3"]},
    "vitamin b12":   {"aliases": ["methylcobalamin", "neurobion", "nervup", "cobadex", "methycobal", "cobalmin"]},
    "calcium":       {"aliases": ["shelcal", "calcimax"]},
    # Antidiabetics
    "metformin":     {"aliases": ["glucophage", "glycomet", "gluconorm", "glucored", "obimet", "walaphage", "glyciphage", "dibomet", "formet", "glycinorm"]},
    "glimepiride":   {"aliases": ["amaryl"]},
    # Antihypertensives
    "amlodipine":    {"aliases": ["stamlo", "amlokind", "amlodac", "amcard", "amlosafe", "amlopin", "amlvas", "exforge", "amlopres"]},
    "telmisartan":   {"aliases": ["telma", "telmikind"]},
    "atenolol":      {"aliases": ["tenormin", "aten"]},
    # Respiratory
    "salbutamol":    {"aliases": ["asthalin", "ventolin"]},
    "montelukast":   {"aliases": ["montec", "singulair", "montair", "romilast", "montek", "nucoxia"]},
    # Steroids
    "prednisolone":  {"aliases": ["wysolone"]},
    "dexamethasone": {"aliases": ["decadron"]},
}




# ─── Haversine Distance ─────────────────────────────────────────────────────

def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    R = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


# ─── Pharmacy Scoring Algorithm ─────────────────────────────────────────────

def _score_pharmacy(pharmacy: PharmacyInput, user_lat: float, user_lng: float,
                    medicines_needed: List[str]) -> dict:
    distance_km = _haversine_km(user_lat, user_lng,
                                pharmacy.location.lat, pharmacy.location.lng)

    # Distance score: 40% weight (max 5 km optimal)
    distance_score = max(0.0, 40.0 - (distance_km * 8.0))

    # Availability / price matching
    meds_lower = [m.lower() for m in medicines_needed]
    pharmacy_meds = {m.name.lower(): m for m in pharmacy.medicines}

    found_meds = []
    available_count = 0
    for needed in meds_lower:
        for pmed_name, pmed in pharmacy_meds.items():
            if needed in pmed_name or pmed_name in needed:
                found_meds.append(RankedMedicine(
                    name=pmed.name,
                    price=pmed.price if pmed.available else None,
                    available=pmed.available,
                    brand=pmed.brand
                ))
                if pmed.available:
                    available_count += 1
                break

    # Availability score: 15%
    availability_score = (15.0 * available_count / max(1, len(meds_lower)))

    # Price score: 35%
    prices = [m.price for m in found_meds if m.available and m.price]
    total_cost = round(sum(prices), 2) if prices else 0.0
    if prices:
        avg_price = sum(prices) / len(prices)
        market_avg = 45.0
        price_ratio = avg_price / market_avg
        price_score = min(35.0, 35.0 * (1.0 / max(0.5, price_ratio)))
    else:
        price_score = 0.0

    # Rating score: 10%
    rating_score = (pharmacy.rating / 5.0) * 10.0

    total = round(distance_score + price_score + availability_score + rating_score, 1)

    return {
        "distance_km": round(distance_km, 2),
        "score": min(100.0, total),
        "medicines_found": available_count,
        "medicines_total": len(meds_lower),
        "total_cost": total_cost,
        "ranked_medicines": found_meds,
    }


# ─── API Endpoints ───────────────────────────────────────────────────────────

@router.post("/extract")
async def extract_medicines(data: PrescriptionInput):
    """
    Extracts medicines from a prescription using the trained PKL NER model.

    Pipeline:
        • If image_base64 provided → Gemini/Tesseract OCR → PKL NER → use_model fallback
        • If text provided         → PKL NER → use_model fallback
    """
    if data.image_base64 and len((data.text or "").strip()) < 10:
        result = await extract_from_image_base64(data.image_base64)
    else:
        result = await extract_from_text(data.text or "")

    ocr_failed = data.image_base64 and not result.get("raw_text", "").strip() and not result["medicines"]
    ocr_error = result.get("ocr_error", "")

    error_hint = None
    if ocr_failed:
        if "BILLING_DISABLED" in ocr_error or "billing to be enabled" in ocr_error.lower():
            error_hint = (
                "Google Cloud Vision billing is disabled for project 19828050708. "
                "Enable billing in Google Cloud Console and try again."
            )
        elif ocr_error:
            error_hint = f"Cloud Vision extraction failed: {ocr_error}"
        else:
            error_hint = (
                "Cloud Vision could not read the prescription. "
                "Please type the medicine names manually below."
            )

    response = {
        "medicines":  result["medicines"],
        "raw_text":   result["raw_text"],
        "confidence": result["confidence"],
        "ocr_method": result.get("ocr_method", "text_input"),
        "ocr_error": result.get("ocr_error", ""),
        "fallback_used": result.get("fallback_used", False),
        "ocr_failed": ocr_failed,
    }

    if ocr_failed:
        response["error_hint"] = error_hint

    return response


@router.post("/rank-pharmacies")
async def rank_pharmacies(data: RankRequest):
    """
    AI Scoring: ranks pharmacies by distance (40%), price (35%),
    availability (15%), and rating (10%).
    Returns ranked list + two spotlight picks:
      - nearest_pharmacy  (lowest distance_km)
      - cheapest_pharmacy (lowest total_cost for needed medicines)
    """
    results = []
    for pharmacy in data.pharmacies:
        scores = _score_pharmacy(
            pharmacy,
            data.user_location.lat,
            data.user_location.lng,
            data.medicines_needed
        )
        results.append(RankedPharmacy(
            id=pharmacy.id,
            name=pharmacy.name,
            address=pharmacy.address,
            location=pharmacy.location,
            rating=pharmacy.rating,
            phone=pharmacy.phone,
            is_open=pharmacy.is_open,
            maps_url=pharmacy.maps_url or f"https://www.google.com/maps?q={pharmacy.location.lat},{pharmacy.location.lng}",
            open_hours=pharmacy.open_hours,
            **scores
        ))

    # Sort by composite score (best overall first)
    results.sort(key=lambda x: x.score, reverse=True)

    ranked_dicts = [r.dict() for r in results]

    # Closest pharmacy (only open ones if possible)
    open_results = [r for r in results if r.is_open] or results
    nearest = min(open_results, key=lambda x: x.distance_km, default=None)

    # Cheapest pharmacy — among those with at least one medicine found
    has_meds = [r for r in open_results if r.medicines_found > 0] or open_results
    cheapest = min(has_meds, key=lambda x: (x.total_cost if x.total_cost > 0 else float('inf')), default=None)

    return {
        "ranked_pharmacies": ranked_dicts,
        "total_pharmacies": len(results),
        "medicines_searched": data.medicines_needed,
        "nearest_pharmacy": nearest.dict() if nearest else None,
        "cheapest_pharmacy": cheapest.dict() if cheapest else None,
    }
