"""
MediSense AI — Medicine NER Service
=====================================
Extraction cascade (in priority order):
    1. PRIMARY  — Retrained medicine_ner.pkl (RandomForest, sklearn-compatible)
    2. FALLBACK — use_model.MedicineNERModel (original class from medicine finder)

If the primary PKL returns 0 medicines the fallback is automatically tried.
"""

import os
import re
import sys
import pickle
import base64
import logging
from pathlib import Path
from typing import List, Optional

import numpy as np

# Load .env from ml_service root so GEMINI_API_KEY is available
try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).parent.parent / ".env")
except Exception:
    pass

logger = logging.getLogger(__name__)

# ── Paths ──────────────────────────────────────────────────────────────────────
_MODELS_DIR     = Path(__file__).parent.parent / "models"
_MODEL_PATH     = _MODELS_DIR / "medicine_ner.pkl"
_USE_MODEL_PATH = _MODELS_DIR / "use_model.py"

# ── Feature constants (must match training) ───────────────────────────────────
_DRUG_SUFFIXES = [
    "ol", "ine", "am", "ide", "cin", "zole", "oxin", "pril", "artan",
    "statin", "mab", "nib", "mycin", "cillin", "cycline", "azole",
    "dipine", "olol", "oxacin", "triptan", "vir", "tide",
]
_FREQ_TOKENS = {
    "od", "bd", "tds", "qid", "sos", "prn", "ac", "pc", "hs", "stat",
    "1-0-1", "1-1-1", "0-0-1", "1-0-0",
    "tab", "cap", "syp", "inj", "mg", "mcg", "ml", "g", "iu",
    "days", "weeks", "morning", "night", "meals", "after", "before",
    "single", "dose", "apply", "take",
}
_FORM_PREFIX = {
    "tab", "cap", "syp", "syr", "syrup", "inj", "oint", "gel", "drops", "susp",
    "tab.", "cap.", "syp.", "syr.", "inj.",
}
_FORM_PREFIX_NORMALIZED = {_clean for _clean in [
    "tab", "tablet", "cap", "capsule", "syp", "syr", "syrup", "syo", "sys",
    "inj", "injection", "oint", "ointment", "gel", "drops", "drop", "susp",
    "suspension",
]}
_NON_MEDICINE_TOKENS = {
    "rx", "r", "sig", "advice", "patient", "age", "date", "doctor", "dr",
    "hospital", "college", "medical", "prescription", "note", "generic",
    "medicine", "medicines", "available", "full", "name", "dept", "unit",
    "weight", "allergy", "history", "prn", "ipd", "opd", "number", "correctly",
    "substitute", "drug", "dispensed", "signature", "stamp", "junior",
    "resident", "general", "surgery", "reg", "no", "ml", "mg", "mcg", "g",
    "iu", "po", "p", "o", "bd", "od", "tds", "qid", "sos", "stat", "days",
    "day", "morning", "night", "after", "before", "meals", "food", "for",
    "fever", "pain", "cough", "cold", "tablet", "capsule", "syrup",
}
_MEDICINE_ALIASES = {
    "paracetamol": ["acetaminophen", "crocin", "dolo", "calpol", "metacin", "febrinil", "paracip", "kalpol"],
    "ibuprofen": ["brufen", "advil", "nurofen", "ibugesic", "combiflam", "numol"],
    "aspirin": ["disprin", "ecosprin", "loprin", "tinsprin", "aspicot"],
    "diclofenac": ["voveran", "voltaren"],
    "azithromycin": ["zithromax", "azee", "azithral", "zithrox", "azilide", "macrozit"],
    "amoxicillin": ["mox", "amoxil", "cipmox", "himox", "biomox", "novamox", "amopen", "wymox", "clavam", "amoxyclav"],
    "ciprofloxacin": ["cifran", "ciplox"],
    "doxycycline": ["doxy", "doxt", "doxylab", "doxiford", "nuvadox", "novadox", "doxin"],
    "brocef": ["brocef-o", "brocef o", "brocef i-o", "brocef i o"],
    "metronidazole": ["flagyl", "metrogyl"],
    "pantoprazole": ["pantop", "pan40", "pan-40", "pantocid", "pan-d", "nexpro", "pantac", "peptonorm", "protonix", "gastropan", "pantowin"],
    "omeprazole": ["omez", "omesec"],
    "ondansetron": ["emeset", "ondaz"],
    "cetirizine": ["cetzine", "alerid", "okacet", "cetcip", "allercet", "rcet", "cetralean", "cetlor", "cetgel", "cetrine", "cetsafe"],
    "loratadine": ["claritin"],
    "levocetirizine": ["levocet", "xyzal"],
    "vitamin d3": ["calcirol", "d-rise", "arachitol", "uprise d3", "tayo", "calcitas", "d3 must", "biomax d3"],
    "vitamin b12": ["methylcobalamin", "neurobion", "nervup", "cobadex", "methycobal", "cobalmin"],
    "calcium": ["shelcal", "calcimax"],
    "metformin": ["glucophage", "glycomet", "gluconorm", "glucored", "obimet", "walaphage", "glyciphage", "dibomet", "formet", "glycinorm", "metlong"],
    "glimepiride": ["amaryl"],
    "amlodipine": ["stamlo", "amlokind", "amlodac", "amcard", "amlosafe", "amlopin", "amlvas", "exforge", "amlopres"],
    "telmisartan": ["telma", "telmikind"],
    "atenolol": ["tenormin", "aten"],
    "salbutamol": ["asthalin", "ventolin"],
    "montelukast": ["montec", "singulair", "montair", "romilast", "montek", "nucoxia"],
    "prednisolone": ["wysolone"],
    "dexamethasone": ["decadron"],
}


def _lookup_key(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", value.lower())


_MEDICINE_LOOKUP = {
    alias: canonical
    for canonical, aliases in _MEDICINE_ALIASES.items()
    for alias in [canonical, *aliases]
}
_CLEAN_MEDICINE_LOOKUP = {
    _lookup_key(alias): canonical
    for canonical, aliases in _MEDICINE_ALIASES.items()
    for alias in [canonical, *aliases]
}


def _token_features(token: str, prev: str = "", nxt: str = "") -> list:
    t  = token.strip()
    tl = t.lower().rstrip(".")
    return [
        int(t[0].isupper()) if t else 0,          # is_title
        int(t.isupper()),                           # is_upper
        int(t.isalpha()),                           # is_alpha
        len(t),                                    # length
        int(any(c.isdigit() for c in t)),          # has_digit
        int("-" in t),                             # has_hyphen
        int("/" in t),                             # has_slash
        int(tl in _FREQ_TOKENS),                   # is_freq_token
        int(tl in _FORM_PREFIX),                   # is_form_prefix
        int(prev.lower().rstrip(".") in _FORM_PREFIX),  # prev_is_form
        int(any(c.isdigit() for c in nxt)),        # next_has_digit
        int(any(tl.endswith(s) for s in _DRUG_SUFFIXES)),  # drug_suffix
        int(bool(re.match(r"^\d+\.?\d*$", t))),   # is_pure_number
        int(bool(re.match(r"^\d+(mg|mcg|ml|g|iu)$", tl))),  # is_dosage
    ]


def _display_medicine_name(name: str) -> str:
    special = {"d3": "D3", "b12": "B12"}
    return " ".join(special.get(part, part.capitalize()) for part in name.split())


def _clean_token(token: str) -> str:
    return _lookup_key(token)


def _canonical_medicine_name(value: str) -> Optional[str]:
    return _MEDICINE_LOOKUP.get(value.lower()) or _CLEAN_MEDICINE_LOOKUP.get(_clean_token(value))


def _is_form_token(token: str) -> bool:
    return _clean_token(token) in _FORM_PREFIX_NORMALIZED


def _is_dosage_or_frequency_token(token: str) -> bool:
    cleaned = _clean_token(token)
    if cleaned in _NON_MEDICINE_TOKENS or cleaned in _FREQ_TOKENS:
        return True
    return bool(re.match(r"^\d+(?:\.\d+)?(?:mg|mcg|ml|g|iu)?$", cleaned, re.I))


def _is_medicine_candidate_token(token: str) -> bool:
    cleaned = _clean_token(token)
    if len(cleaned) < 3:
        return False
    if cleaned in _NON_MEDICINE_TOKENS or _is_form_token(token):
        return False
    if _is_dosage_or_frequency_token(token):
        return False
    return any(ch.isalpha() for ch in cleaned)


def _display_detected_name(raw_name: str) -> str:
    parts = re.findall(r"[a-z0-9]+", raw_name.lower())
    return " ".join(part.upper() if len(part) <= 2 and any(ch.isdigit() for ch in part) else part.capitalize() for part in parts)


def _alias_pattern(alias: str) -> re.Pattern:
    parts = [re.escape(part) for part in re.findall(r"[a-z0-9]+", alias.lower())]
    return re.compile(r"\b" + r"[\s\-.]*".join(parts) + r"\b", re.I)


def _find_alias_token_index(tokens: list, alias: str) -> Optional[int]:
    alias_parts = [_clean_token(part) for part in re.findall(r"[a-z0-9]+", alias.lower()) if _clean_token(part)]
    if not alias_parts:
        return None

    cleaned = [_clean_token(token) for token in tokens]
    joined_alias = "".join(alias_parts)
    for idx in range(0, len(cleaned) - len(alias_parts) + 1):
        if cleaned[idx: idx + len(alias_parts)] == alias_parts:
            return idx
    for idx in range(len(cleaned)):
        for width in range(1, min(len(alias_parts), len(cleaned) - idx) + 1):
            if "".join(cleaned[idx: idx + width]) == joined_alias:
                return idx
    for idx, value in enumerate(cleaned):
        if value == alias_parts[0]:
            return idx
    return None


def _rule_based_predict(text: str, existing_names: Optional[set] = None) -> List[dict]:
    """
    Deterministic safety net for common generic/brand names.
    OCR often reads brand names correctly, while the lightweight classifier may
    miss them because it was trained mainly on prescription-like token patterns.
    """
    if not text.strip():
        return []

    seen = set(existing_names or set())
    tokens = text.split()
    results = []

    for alias, canonical in sorted(_MEDICINE_LOOKUP.items(), key=lambda item: len(item[0]), reverse=True):
        canonical_key = canonical.lower()
        if canonical_key in seen:
            continue
        if not _alias_pattern(alias).search(text):
            continue

        idx = _find_alias_token_index(tokens, alias)
        results.append({
            "name": _display_medicine_name(canonical),
            "dosage": _extract_dosage(tokens, idx) if idx is not None else None,
            "frequency": _extract_frequency(tokens, idx) if idx is not None else None,
            "confidence": 0.82,
            "quantity": 1,
            "source": "rule_fallback",
            "matched_text": alias,
        })
        seen.add(canonical_key)

    if results:
        logger.info("[MedicineNER] Rule fallback returned %s medicine(s)", len(results))
    return results


def _form_prefix_predict(text: str, existing_names: Optional[set] = None) -> List[dict]:
    """
    Extract likely brand names from prescription patterns such as
    "Syp Brocef 10ml" or "Tab Xyz 500mg" when the exact brand is not known.
    This is intentionally conservative and only triggers immediately after a
    dosage form token.
    """
    if not text.strip():
        return []

    seen = set(existing_names or set())
    results = []

    for line in text.splitlines():
        tokens = line.split()
        for idx, token in enumerate(tokens[:-1]):
            if not _is_form_token(token):
                continue

            name_parts = []
            med_idx = None
            for lookahead in range(idx + 1, min(idx + 4, len(tokens))):
                candidate = tokens[lookahead].strip(".,;:()[]{}")
                if not _is_medicine_candidate_token(candidate):
                    if name_parts:
                        break
                    continue

                name_parts.append(candidate)
                if med_idx is None:
                    med_idx = lookahead

                next_token = tokens[lookahead + 1] if lookahead + 1 < len(tokens) else ""
                if _is_dosage_or_frequency_token(next_token):
                    break

            if not name_parts or med_idx is None:
                continue

            raw_name = " ".join(name_parts)
            canonical = _canonical_medicine_name(raw_name)
            cleaned_name = " ".join(_clean_token(part) for part in name_parts if _clean_token(part))
            seen_key = canonical.lower() if canonical else cleaned_name
            if not cleaned_name or seen_key in seen:
                continue

            results.append({
                "name": _display_medicine_name(canonical) if canonical else _display_detected_name(raw_name),
                "dosage": _extract_dosage(tokens, med_idx),
                "frequency": _extract_frequency(tokens, med_idx),
                "confidence": 0.68,
                "quantity": 1,
                "source": "form_fallback",
                "matched_text": raw_name,
            })
            seen.add(seen_key)

    if results:
        logger.info("[MedicineNER] Form fallback returned %s medicine(s)", len(results))
    return results


# ── Primary model singleton ───────────────────────────────────────────────────
_model = None
_model_version = "unknown"


def _load_model():
    global _model, _model_version
    if _model is not None:
        return _model
    if not _MODEL_PATH.exists():
        raise FileNotFoundError(f"medicine_ner.pkl not found at {_MODEL_PATH}")
    with open(_MODEL_PATH, "rb") as f:
        payload = pickle.load(f)
    _model = payload["model"]
    if hasattr(_model, "n_jobs"):
        _model.n_jobs = 1
    _model_version = payload.get("version", "1.0.0")
    logger.info(f"[MedicineNER] Loaded PRIMARY PKL model v{_model_version}")
    return _model


# ── Fallback singleton (use_model.MedicineNERModel) ──────────────────────────
_fallback_ner = None


def _load_fallback():
    """
    Lazily load MedicineNERModel from use_model.py as a secondary extractor.
    Points to the same retrained PKL so it is always sklearn-compatible.
    """
    global _fallback_ner
    if _fallback_ner is not None:
        return _fallback_ner
    if not _USE_MODEL_PATH.exists():
        logger.warning("[MedicineNER] use_model.py not found — fallback disabled")
        return None
    try:
        # Add models dir to path so `import use_model` works
        if str(_MODELS_DIR) not in sys.path:
            sys.path.insert(0, str(_MODELS_DIR))
        from use_model import MedicineNERModel          # noqa: E402
        _fallback_ner = MedicineNERModel(str(_MODEL_PATH))
        if hasattr(_fallback_ner, "clf") and hasattr(_fallback_ner.clf, "n_jobs"):
            _fallback_ner.clf.n_jobs = 1
        logger.info("[MedicineNER] Fallback use_model.MedicineNERModel loaded OK")
        return _fallback_ner
    except Exception as e:
        logger.warning(f"[MedicineNER] Fallback load failed: {e}")
        return None


def _fallback_predict(text: str) -> List[dict]:
    """
    Run MedicineNERModel from use_model.py on text.
    Only called when the primary PKL returns 0 medicines.
    Returns results in the same dict format as predict_multiline().
    """
    fb = _load_fallback()
    if fb is None:
        return []
    try:
        names = fb.predict_multiline(text)
        result = []
        tokens_all = text.split()
        for name in names:
            canonical = _canonical_medicine_name(name)
            med_name = _display_medicine_name(canonical) if canonical else name
            idx = next((i for i, t in enumerate(tokens_all)
                        if t.lower().rstrip(".") == name.lower().rstrip(".")), None)
            dosage    = _extract_dosage(tokens_all, idx)    if idx is not None else None
            frequency = _extract_frequency(tokens_all, idx) if idx is not None else None
            result.append({
                "name":       med_name,
                "dosage":     dosage,
                "frequency":  frequency,
                "confidence": 0.75,   # fixed confidence for fallback results
                "quantity":   1,
                "source":     "fallback",
            })
        logger.info(f"[MedicineNER] Fallback returned {len(result)} medicine(s)")
        return result
    except Exception as e:
        logger.warning(f"[MedicineNER] Fallback predict failed: {e}")
        return []


# ── Core prediction functions ─────────────────────────────────────────────────

def predict_from_text(text: str) -> List[str]:
    """
    Run NER on a single line of prescription text.
    Returns list of MEDICINE tokens (names only, no metadata).
    """
    try:
        clf = _load_model()
    except Exception as e:
        logger.warning("[MedicineNER] Primary model unavailable, using rule fallback: %s", e)
        return [item["name"] for item in _rule_based_predict(text)]
    tokens = text.split()
    medicines = []
    for i, tok in enumerate(tokens):
        prev = tokens[i - 1] if i > 0 else ""
        nxt  = tokens[i + 1] if i < len(tokens) - 1 else ""
        vec  = np.array([_token_features(tok, prev, nxt)], dtype=float)
        try:
            is_medicine = clf.predict(vec)[0] == "MEDICINE"
        except Exception as e:
            logger.warning("[MedicineNER] Primary predict failed, using rule fallback: %s", e)
            return [item["name"] for item in _rule_based_predict(text)]
        if is_medicine:
            canonical = _canonical_medicine_name(tok)
            medicines.append(_display_medicine_name(canonical) if canonical else tok)
    return medicines


def predict_multiline(text: str) -> List[dict]:
    """
    PRIMARY extractor: process full multi-line prescription with PKL model.
    If primary returns 0 medicines, automatically delegates to use_model fallback.
    Returns unique medicines with confidence, dosage, frequency, and source tag.
    """
    try:
        clf = _load_model()
    except Exception as e:
        logger.warning("[MedicineNER] Primary model unavailable, using rule fallback: %s", e)
        return _rule_based_predict(text)

    seen:   set       = set()
    result: List[dict] = []
    model_failed = False

    for line in text.splitlines():
        line = line.strip()
        if not line or model_failed:
            continue
        tokens = line.split()
        for i, tok in enumerate(tokens):
            prev = tokens[i - 1] if i > 0 else ""
            nxt  = tokens[i + 1] if i < len(tokens) - 1 else ""
            vec  = np.array([_token_features(tok, prev, nxt)], dtype=float)

            try:
                proba    = clf.predict_proba(vec)[0]
                med_prob = proba[list(clf.classes_).index("MEDICINE")]
            except Exception as e:
                try:
                    label    = clf.predict(vec)[0]
                    med_prob = 1.0 if label == "MEDICINE" else 0.0
                except Exception as inner:
                    logger.warning("[MedicineNER] Primary predict failed, using rule fallback: %s", inner or e)
                    model_failed = True
                    break

            canonical = _canonical_medicine_name(tok)
            med_name = _display_medicine_name(canonical) if canonical else tok
            seen_key = canonical.lower() if canonical else tok.lower()

            if med_prob > 0.5 and seen_key not in seen:
                seen.add(seen_key)
                dosage    = _extract_dosage(tokens, i)
                frequency = _extract_frequency(tokens, i)
                item = {
                    "name":       tok,
                    "dosage":     dosage,
                    "frequency":  frequency,
                    "confidence": round(float(med_prob), 3),
                    "quantity":   1,
                    "source":     "primary",
                }
                item["name"] = med_name
                if canonical:
                    item["matched_text"] = tok
                result.append(item)

    # ── Cascade to fallback if primary found nothing ──────────────────────────
    existing = {item.get("name", "").lower() for item in result}
    rule_results = _rule_based_predict(text, existing)
    if rule_results:
        result.extend(rule_results)

    existing = {item.get("name", "").lower() for item in result}
    form_results = _form_prefix_predict(text, existing)
    if form_results:
        result.extend(form_results)

    if not result and text.strip():
        logger.info("[MedicineNER] Primary returned 0 — trying use_model fallback")
        result = _fallback_predict(text)

    return result


def _extract_dosage(tokens: list, med_idx: int) -> Optional[str]:
    """Look ahead for a dosage pattern like 500mg, 500 mg, or 10ml."""
    dosage_re = re.compile(r"^\d+(?:\.\d+)?(mg|mcg|ml|g|iu|tab|cap)$", re.I)
    number_re = re.compile(r"^\d+(?:\.\d+)?$")
    unit_re = re.compile(r"^(mg|mcg|ml|g|iu|tab|cap)$", re.I)
    for j in range(med_idx + 1, min(med_idx + 9, len(tokens))):
        token = tokens[j].strip(".,;:()[]{}")
        if dosage_re.match(token):
            return token
        if number_re.match(token):
            nxt = tokens[j + 1].strip(".,;:()[]{}") if j + 1 < len(tokens) else ""
            if unit_re.match(nxt):
                return f"{token} {nxt}"
            if float(token) >= 5:
                return token
    return None


def _extract_frequency(tokens: list, med_idx: int) -> Optional[str]:
    """Look ahead for a frequency token like od, bd, or 1-0-1."""
    freq_re = re.compile(
        r"(?<![a-z0-9])(\d+-\d+-\d+|od|bd|tds|qid|once\s+daily|twice\s+daily|thrice\s+daily|sos|prn)(?![a-z0-9])",
        re.I
    )
    window = " ".join(tokens[med_idx + 1: med_idx + 9])
    m = freq_re.search(window)
    return m.group(0) if m else None



# ── OCR → NER full pipeline ───────────────────────────────────────────

async def extract_from_image_base64(image_base64: str) -> dict:
    """
    Full pipeline: base64 document -> Cloud Vision text extraction -> NER cascade -> medicines

    OCR/Text extraction: Google Cloud Vision via ocr_service (supports images and PDFs)

    NER chain (tries in order, stops when medicines found):
        1. PRIMARY  PKL model (medicine_ner.pkl)
        2. FALLBACK use_model.MedicineNERModel
    """
    ocr_text = ""
    ocr_method = "none"
    encoded_payload = image_base64.split(",", 1)[1] if "," in image_base64 else image_base64
    image_bytes = base64.b64decode(encoded_payload)

    from services.ocr_service import extract_document_text

    try:
        extraction = extract_document_text(image_bytes, "uploaded_document")
        ocr_text = extraction.get("text", "")
        ocr_method = extraction.get("method", "failed")
        ocr_error = extraction.get("error", "")
        if ocr_text:
            logger.info(f"[MedicineNER] OCR succeeded via {ocr_method} ({len(ocr_text)} chars)")
        else:
            logger.warning("[MedicineNER] OCR returned empty text. method=%s error=%s", ocr_method, ocr_error)
    except Exception as e:
        logger.error(f"[MedicineNER] OCR failed: {e}")
        ocr_text = ""
        ocr_method = "failed"
        ocr_error = str(e)

    # ── NER cascade on OCR text (primary → fallback) ──────────────────────────
    medicines     = predict_multiline(ocr_text) if ocr_text.strip() else []
    fallback_used = any(m.get("source") == "fallback" for m in medicines)

    return {
        "medicines":     medicines,
        "raw_text":      ocr_text,
        "ocr_method":    ocr_method,
        "ocr_error":     ocr_error,
        "fallback_used": fallback_used,
        "confidence":    round(min(0.95, 0.6 + len(medicines) * 0.05), 2) if medicines else 0.15,
    }


async def extract_from_text(text: str) -> dict:
    """Run NER cascade (primary PKL → fallback use_model) on typed text."""
    medicines = predict_multiline(text)
    fallback_used = any(m.get("source") == "fallback" for m in medicines)
    return {
        "medicines":     medicines,
        "raw_text":      text,
        "ocr_method":    "text_input",
        "fallback_used": fallback_used,
        "confidence":    round(min(0.95, 0.6 + len(medicines) * 0.05), 2) if medicines else 0.2,
    }

