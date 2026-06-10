import os
import json
import csv
import re
import io
import math
import numpy as np
import joblib
from datetime import datetime
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle

# ── Load trained model + metadata ────────────────────────────────────────────
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL_DIR = os.path.join(BASE_DIR, "models")

try:
    model   = joblib.load(os.path.join(MODEL_DIR, "diet_model.pkl"))
    scaler  = joblib.load(os.path.join(MODEL_DIR, "scaler.pkl"))
    with open(os.path.join(MODEL_DIR, "metadata.json"), encoding="utf-8") as f:
        META = json.load(f)
    with open(os.path.join(MODEL_DIR, "icmr_food_database.csv"), encoding="utf-8") as f:
        FOOD_DB = list(csv.DictReader(f))
        
    EX_MODEL  = joblib.load(os.path.join(MODEL_DIR, "exercise_model.pkl"))
    EX_SCALER = joblib.load(os.path.join(MODEL_DIR, "exercise_scaler.pkl"))
    with open(os.path.join(MODEL_DIR, "exercise_metadata.json"), encoding="utf-8") as f:
        EX_META = json.load(f)
    print("✅ ML Models loaded successfully!")
except Exception as e:
    import traceback
    print(f"❌ Warning: ML models failed to load - {e}")
    traceback.print_exc()
    model, scaler, META, FOOD_DB = None, None, {}, []
    EX_MODEL, EX_SCALER, EX_META = None, None, {}


# ── Normal ranges (ICMR India) ────────────────────────────────────────────────
NORMAL_RANGES = {
    'hemoglobin':  {'male':(13.0,17.0), 'female':(12.0,15.0), 'unit':'g/dL'},
    'hba1c':       {'both':(0.0, 5.6),  'unit':'%'},
    'vitamin_d':   {'both':(30, 100),   'unit':'ng/mL'},
    'vitamin_b12': {'both':(300, 900),  'unit':'pg/mL'},
    'ferritin':    {'male':(24, 336),   'female':(11, 307),   'unit':'ng/mL'},
    'tsh':         {'both':(0.4, 4.0),  'unit':'mIU/L'},
    'ldl':         {'both':(0, 100),    'unit':'mg/dL'},
    'hdl':         {'male':(40, 999),   'female':(50, 999),   'unit':'mg/dL'},
    'uric_acid':   {'male':(3.4, 7.0),  'female':(2.4, 6.0), 'unit':'mg/dL'},
    'calcium':     {'both':(8.5, 10.5), 'unit':'mg/dL'},
}

SUPPORTED_BIOMARKER_KEYS = [
    feature for feature in META.get('feature_cols', [])
    if feature in NORMAL_RANGES
]
if not SUPPORTED_BIOMARKER_KEYS:
    SUPPORTED_BIOMARKER_KEYS = list(NORMAL_RANGES.keys())

BIOMARKER_NAME_ALIASES = {
    'hemoglobin': {'hemoglobin', 'haemoglobin', 'hgb', 'hb'},
    'hba1c': {'hba1c', 'hb_a1c', 'hb a1c', 'glycated hemoglobin'},
    'vitamin_d': {'vitamin_d', 'vitamin d', 'vit d', 'vit d3', 'vitamin d3', '25 oh vitamin d'},
    'vitamin_b12': {'vitamin_b12', 'vitamin b12', 'vit b12', 'b12', 'cyanocobalamin'},
    'ferritin': {'ferritin'},
    'tsh': {'tsh', 'thyroid stimulating hormone'},
    'ldl': {'ldl', 'ldl cholesterol'},
    'hdl': {'hdl', 'hdl cholesterol'},
    'uric_acid': {'uric_acid', 'uric acid'},
    'calcium': {'calcium', 'serum calcium'},
}

def classify_biomarker(marker, value, gender='male'):
    if marker not in NORMAL_RANGES: return 'unknown'
    ref = NORMAL_RANGES[marker]
    lo, hi = ref.get(gender, ref.get('both', (0, 9999)))
    if value < lo * 0.70: return 'deficient'
    if value < lo:        return 'borderline_low'
    if value > hi * 1.20: return 'high'
    if value > hi:        return 'borderline_high'
    return 'normal'


# ── Blood report OCR ──────────────────────────────────────────────────────────
BIOMARKER_PATTERNS = {
    'hemoglobin':    r'(?:h[ae]moglobin|hgb)\b[^\d]*([\d.]+)',
    'hba1c':         r'(?:hb\s*a1c|hba1c|glycated\s*hemoglobin)[^\d]*([\d.]+)',
    'vitamin_d':     r'(?:25\s*oh\s*vitamin\s*d|vitamin\s*d(?:3)?|vit\s*d(?:3)?)\b[^\d]*([\d.]+)',
    'vitamin_b12':   r'(?:vitamin\s*b\s*12|vit\s*b\s*12|b12|cyanocobalamin)[^\d]*([\d.]+)',
    'ferritin':      r'ferritin[^\d]*([\d.]+)',
    'tsh':           r'(?:\btsh\b|thyroid\s*stimulating\s*hormone)[^\d]*([\d.]+)',
    'ldl':           r'(?:\bldl\b|ldl\s*cholesterol)[^\d]*([\d.]+)',
    'hdl':           r'(?:\bhdl\b|hdl\s*cholesterol)[^\d]*([\d.]+)',
    'uric_acid':     r'uric\s*acid[^\d]*([\d.]+)',
    'calcium':       r'(?:\bcalcium\b|serum\s*calcium)[^\d]*([\d.]+)',
}

BIOMARKER_SANITY_RANGES = {
    'hemoglobin': (3, 22),
    'hba1c': (3, 15),
    'vitamin_d': (1, 200),
    'vitamin_b12': (50, 2000),
    'ferritin': (1, 500),
    'tsh': (0.01, 50),
    'ldl': (20, 400),
    'hdl': (10, 150),
    'uric_acid': (1, 20),
    'calcium': (5, 15),
}

BIOMARKER_UNIT_HINTS = {
    'hemoglobin': ('g/dl', 'gm/dl', 'gm%', 'g%', 'g dl'),
    'hba1c': ('%',),
    'vitamin_d': ('ng/ml', 'ng/dl'),
    'vitamin_b12': ('pg/ml',),
    'ferritin': ('ng/ml',),
    'tsh': ('miu/l', 'uiu/ml', 'mu/l'),
    'ldl': ('mg/dl',),
    'hdl': ('mg/dl',),
    'uric_acid': ('mg/dl',),
    'calcium': ('mg/dl',),
}

OCR_SEGMENT_SPLIT_RE = re.compile(r'[\n|]+')
NUMERIC_TOKEN_RE = re.compile(r'(?<![\d/:-])(\d{1,4}(?:\.\d+)?)(?![\d/:-])')
VALUE_CONTEXT_HINTS = ('result', 'value', 'observed', 'reading', 'level')
TABLE_HEADER_HINTS = {
    'test', 'tests', 'investigation', 'investigations', 'result', 'results',
    'unit', 'units', 'reference range', 'reference', 'range', 'bio ref interval',
    'method', 'sample', 'registered on', 'collected on', 'received on',
}
BIOMARKER_ALIAS_PATTERNS = {}
for _marker, _aliases in BIOMARKER_NAME_ALIASES.items():
    _variants = []
    for _alias in sorted(_aliases, key=len, reverse=True):
        escaped = re.escape(_alias).replace(r'\ ', r'\s+')
        _variants.append(escaped)
    BIOMARKER_ALIAS_PATTERNS[_marker] = re.compile(r'\b(?:' + '|'.join(_variants) + r')\b', re.IGNORECASE)


def normalize_biomarker_key(name: str):
    normalized = (name or '').strip().lower().replace('-', ' ').replace('_', ' ')
    normalized = re.sub(r'\s+', ' ', normalized)
    for canonical, aliases in BIOMARKER_NAME_ALIASES.items():
        if normalized in aliases:
            return canonical
    return None


def parse_numeric_value(value) -> float:
    if value is None:
        raise ValueError("Missing biomarker value")
    if isinstance(value, (int, float)):
        return float(value)
    cleaned = ''.join(ch for ch in str(value) if ch.isdigit() or ch == '.')
    if not cleaned:
        raise ValueError("No numeric biomarker value found")
    return float(cleaned)


def normalize_supported_biomarkers(found: dict) -> dict:
    normalized = {}
    for marker, value in (found or {}).items():
        canonical = normalize_biomarker_key(marker) or marker
        if canonical in SUPPORTED_BIOMARKER_KEYS:
            normalized[canonical] = value
    return normalized


def normalize_ocr_text(text: str) -> str:
    cleaned = (text or '').lower().replace('\r', '\n')
    cleaned = re.sub(r'[ \t]+', ' ', cleaned)
    cleaned = re.sub(r'\n{2,}', '\n', cleaned)
    return cleaned


def split_ocr_segments(text: str) -> list:
    segments = []
    for raw_segment in OCR_SEGMENT_SPLIT_RE.split(text or ''):
        normalized = re.sub(r'\s+', ' ', raw_segment).strip()
        if normalized:
            segments.append(normalized)
    return segments


def is_table_header_segment(segment: str) -> bool:
    normalized = re.sub(r'\s+', ' ', (segment or '').strip().lower())
    return normalized in TABLE_HEADER_HINTS


def extract_numeric_candidates(text: str) -> list:
    candidates = []
    for match in NUMERIC_TOKEN_RE.finditer(text or ''):
        raw = match.group(1)
        try:
            value = float(raw)
        except Exception:
            continue
        candidates.append({
            'value': value,
            'raw': raw,
            'start': match.start(1),
            'end': match.end(1),
        })
    return candidates


def is_candidate_sane(marker: str, value: float) -> bool:
    lo, hi = BIOMARKER_SANITY_RANGES.get(marker, (0, 99999))
    return lo <= value <= hi


def score_biomarker_candidate(marker: str, candidate: dict, context: str, segment_offset: int, alias_end: int | None = None) -> int:
    score = 120 - (segment_offset * 18)
    if alias_end is not None:
        if candidate['start'] >= alias_end:
            distance = candidate['start'] - alias_end
            score += max(0, 45 - min(distance, 45))
        else:
            score -= 25

    local_window = context[max(0, candidate['start'] - 18): min(len(context), candidate['end'] + 24)]
    if any(unit in local_window for unit in BIOMARKER_UNIT_HINTS.get(marker, ())):
        score += 18
    if any(hint in local_window for hint in VALUE_CONTEXT_HINTS):
        score += 10

    if '.' in candidate['raw']:
        score += 4
    if len(candidate['raw']) >= 4 and '.' not in candidate['raw']:
        score -= 6
    if candidate['raw'].startswith('0') and candidate['value'] != 0:
        score -= 3

    return score


def extract_marker_from_segments(marker: str, segments: list) -> float | None:
    alias_pattern = BIOMARKER_ALIAS_PATTERNS.get(marker)
    if not alias_pattern:
        return None

    best_candidate = None
    best_score = float('-inf')
    lookahead = 6

    for index, segment in enumerate(segments):
        alias_match = alias_pattern.search(segment)
        if not alias_match:
            continue

        for offset in range(lookahead):
            target_index = index + offset
            if target_index >= len(segments):
                break

            target_segment = segments[target_index]
            if offset > 0 and is_table_header_segment(target_segment):
                continue

            alias_end = alias_match.end() if offset == 0 else None
            for candidate in extract_numeric_candidates(target_segment):
                if not is_candidate_sane(marker, candidate['value']):
                    continue
                score = score_biomarker_candidate(marker, candidate, target_segment, offset, alias_end)
                if score > best_score:
                    best_score = score
                    best_candidate = candidate['value']

    return best_candidate


def extract_marker_from_text_window(marker: str, text: str) -> float | None:
    alias_pattern = BIOMARKER_ALIAS_PATTERNS.get(marker)
    if not alias_pattern:
        return None

    best_candidate = None
    best_score = float('-inf')

    for alias_match in alias_pattern.finditer(text or ''):
        window = text[alias_match.end(): alias_match.end() + 220]
        for candidate in extract_numeric_candidates(window):
            if not is_candidate_sane(marker, candidate['value']):
                continue
            score = score_biomarker_candidate(marker, candidate, window, 0, 0)
            if score > best_score:
                best_score = score
                best_candidate = candidate['value']

    return best_candidate


def extract_biomarkers_from_text(text: str) -> dict:
    """Extract biomarker values from OCR'd blood report text"""
    text_lower = normalize_ocr_text(text)
    segments = split_ocr_segments(text_lower)
    found = {}
    for marker in BIOMARKER_PATTERNS:
        if marker not in SUPPORTED_BIOMARKER_KEYS:
            continue

        extracted_value = extract_marker_from_segments(marker, segments)
        if extracted_value is None:
            extracted_value = extract_marker_from_text_window(marker, text_lower)

        if extracted_value is None:
            pattern = BIOMARKER_PATTERNS[marker]
            for match in re.finditer(pattern, text_lower):
                try:
                    val = float(match.group(1))
                except Exception:
                    continue
                if is_candidate_sane(marker, val):
                    extracted_value = val
                    break

        if extracted_value is not None:
            found[marker] = extracted_value

    return normalize_supported_biomarkers(found)


def format_biomarker_results(found: dict, gender: str = 'male') -> list:
    results = []
    for marker in SUPPORTED_BIOMARKER_KEYS:
        if marker not in found:
            continue
        value = found[marker]
        status = classify_biomarker(marker, value, gender)
        ref = NORMAL_RANGES.get(marker, {})
        lo, hi = ref.get(gender, ref.get('both', ref.get('male', ('?', '?'))))
        unit = ref.get('unit', '')
        results.append({
            "name": marker.replace('_', ' ').title(),
            "value": f"{value} {unit}".strip(),
            "status": status.replace('_', ' ').title(),
            "normal_range": f"{lo} - {hi}"
        })
    return results


def summarize_biomarker_context(found: dict, gender: str = 'male') -> list:
    context = []
    for marker in SUPPORTED_BIOMARKER_KEYS:
        if marker not in found:
            continue
        value = found[marker]
        ref = NORMAL_RANGES.get(marker, {})
        context.append({
            "marker": marker,
            "value": value,
            "unit": ref.get('unit', ''),
            "status": classify_biomarker(marker, value, gender),
        })
    return context


# ── Build feature vector for model ───────────────────────────────────────────
def build_features(p):
    bmi = p.weight_kg / ((p.height_cm / 100) ** 2)
    a   = p.activity_level.lower() if p.activity_level else 'moderate'
    g   = p.gender.lower() if p.gender else 'male'
    goals = [g.lower() for g in p.health_goals] if hasattr(p, 'health_goals') else []
    conds = [c.lower() for c in p.medical_conditions] if hasattr(p, 'medical_conditions') else []
    
    # Blood markers or defaults
    biomarkers = {}
    if hasattr(p, 'biomarkers') and p.biomarkers:
        for b in p.biomarkers:
            try:
                marker_key = normalize_biomarker_key(getattr(b, 'name', ''))
                if marker_key in SUPPORTED_BIOMARKER_KEYS:
                    biomarkers[marker_key] = parse_numeric_value(getattr(b, 'value', ''))
            except: pass

    # Build Array
    return np.array([[
        p.age,
        1 if g == 'male' else 0,
        round(bmi, 2),
        int(a == 'sedentary'), int(a == 'light'), int(a == 'moderate'), int(a == 'active'),
        biomarkers.get("hemoglobin")  or (14.0 if g == 'male' else 12.5),
        biomarkers.get("hba1c")       or 5.4,
        biomarkers.get("vitamin_d")   or 20.0,   # India default: mostly deficient
        biomarkers.get("vitamin_b12") or 350.0,
        biomarkers.get("ferritin")    or 45.0,
        biomarkers.get("tsh")         or 2.0,
        biomarkers.get("ldl")         or 100.0,
        biomarkers.get("hdl")         or (45 if g == 'male' else 52),
        biomarkers.get("uric_acid")   or (5.0 if g == 'male' else 4.0),
        biomarkers.get("calcium")     or 9.0,
        int('weight loss'  in goals), int('muscle gain' in goals),
        int('heart health' in goals), int('manage diabetes' in goals or 'diabetes' in goals),
        int(p.diet_type.lower() == 'vegetarian'),
        int(p.diet_type.lower() == 'non-veg' or p.diet_type.lower() == 'nonveg'),
        int(p.diet_type.lower() == 'vegan'),
        int('diabetes'     in conds), int('hypertension' in conds),
        int('thyroid'       in conds), int('pcod'         in conds or 'pcos' in conds),
    ]])


# ── Meal database (Indian foods, diet-aware) ──────────────────────────────────
MEAL_PLANS = {
    'vegetarian': {
        'breakfast': [
            {'name':'Ragi Mudde + Sambar',         'kcal':280,'tags':['iron','calcium','low-gi']},
            {'name':'Bajra Roti + Methi Sabzi',    'kcal':290,'tags':['iron','fiber','diabetes-friendly']},
            {'name':'Oats Upma + Sprouts',          'kcal':260,'tags':['fiber','protein','ldl']},
            {'name':'Moong Dal Chilla + Chutney',  'kcal':240,'tags':['protein','low-fat']},
            {'name':'Rajgira Porridge + Banana',   'kcal':300,'tags':['calcium','iron','energy']},
        ],
        'lunch': [
            {'name':'Rajma Curry + Brown Rice + Salad',      'kcal':480,'tags':['iron','protein','fiber']},
            {'name':'Palak Dal + Jowar Roti + Raita',        'kcal':420,'tags':['iron','calcium','protein']},
            {'name':'Horsegram Rasam + Millet Rice + Sabzi', 'kcal':390,'tags':['iron','diabetes-friendly']},
            {'name':'Chana Masala + Bajra Roti + Curd',      'kcal':450,'tags':['protein','calcium','iron']},
        ],
        'dinner': [
            {'name':'Methi Dal + 2 Wheat Rotis',     'kcal':350,'tags':['iron','fiber','diabetes-friendly']},
            {'name':'Palak Paneer + Roti + Salad',   'kcal':380,'tags':['iron','calcium','protein']},
            {'name':'Moong Khichdi + Kadhi',          'kcal':330,'tags':['light','protein','fiber']},
            {'name':'Drumstick Sambar + Brown Rice', 'kcal':360,'tags':['calcium','iron','vitamin-c']},
        ],
        'snack': [
            {'name':'Roasted Horsegram + Amla Juice', 'kcal':140,'tags':['iron','vitamin-c']},
            {'name':'Sesame Ladoo (1 pc)',             'kcal':120,'tags':['calcium','iron']},
            {'name':'Mixed Nuts + Dates',              'kcal':180,'tags':['iron','energy']},
            {'name':'Ragi Malt (glass)',               'kcal':150,'tags':['calcium','iron']},
        ],
    },
    'nonveg': {
        'breakfast': [
            {'name':'Egg White Omelette + Multigrain Toast', 'kcal':320,'tags':['protein','b12']},
            {'name':'Grilled Chicken Poha',                  'kcal':350,'tags':['protein','iron']},
            {'name':'Fish Curry + Brown Rice (small)',        'kcal':380,'tags':['protein','omega-3']},
        ],
        'lunch': [
            {'name':'Grilled Chicken + Rajma + Brown Rice',  'kcal':520,'tags':['protein','iron','fiber']},
            {'name':'Fish Curry + Millet Roti + Salad',      'kcal':460,'tags':['protein','omega-3','calcium']},
            {'name':'Mutton Keema (lean) + Jowar Bhakri',   'kcal':480,'tags':['protein','iron','b12']},
        ],
        'dinner': [
            {'name':'Baked Fish + Steamed Veggies + Dal',   'kcal':420,'tags':['protein','omega-3','fiber']},
            {'name':'Chicken Stew + 2 Rotis',               'kcal':400,'tags':['protein','low-fat']},
            {'name':'Egg Bhurji + Roti + Salad',            'kcal':370,'tags':['protein','b12']},
        ],
        'snack': [
            {'name':'Boiled Eggs + Amla Juice', 'kcal':160,'tags':['protein','vitamin-c']},
            {'name':'Grilled Chicken Strips',   'kcal':150,'tags':['protein','low-fat']},
        ],
    },
    'vegan': {
        'breakfast': [
            {'name':'Tofu Scramble + Multigrain Toast',     'kcal':290,'tags':['protein','calcium']},
            {'name':'Green Smoothie Bowl (Spinach+Banana)', 'kcal':270,'tags':['iron','fiber','vit-c']},
            {'name':'Ragi Dosa + Coconut Chutney',          'kcal':280,'tags':['calcium','iron','low-gi']},
        ],
        'lunch': [
            {'name':'Tofu Palak Curry + Brown Rice',        'kcal':420,'tags':['protein','iron','calcium']},
            {'name':'Chickpea Curry + Bajra Roti',          'kcal':440,'tags':['protein','iron','fiber']},
            {'name':'Rajma + Millet Rice + Salad',          'kcal':410,'tags':['iron','protein','fiber']},
        ],
        'dinner': [
            {'name':'Masoor Dal + Roti + Stir-fry Veggies', 'kcal':360,'tags':['protein','iron','fiber']},
            {'name':'Tofu Bhurji + Methi Roti',             'kcal':340,'tags':['protein','calcium']},
        ],
        'snack': [
            {'name':'Trail Mix + Coconut Water',  'kcal':170,'tags':['healthy','hydration']},
            {'name':'Roasted Chana + Amla',       'kcal':140,'tags':['protein','vitamin-c']},
        ],
    },
}

EXERCISES = {
    'weight_loss': [
        {'name':'Brisk Walk / Jog Intervals','type':'Cardio','duration':'30 min','difficulty':'beginner','calories':200,'muscles':'Full Body','yt_query':'30 min fat burn walk workout'},
        {'name':'HIIT Circuit Training',      'type':'HIIT',  'duration':'20 min','difficulty':'intermediate','calories':320,'muscles':'Full Body','yt_query':'20 min HIIT fat burner'},
        {'name':'Cycling (Stationary)',       'type':'Cardio','duration':'25 min','difficulty':'beginner','calories':250,'muscles':'Legs, Core','yt_query':'beginner cycling workout home'},
    ],
    'muscle_gain': [
        {'name':'Push-Pull-Legs Split',       'type':'Strength','duration':'45 min','difficulty':'intermediate','calories':280,'muscles':'Full Body','yt_query':'PPL program beginners'},
        {'name':'Bodyweight Strength Circuit','type':'Strength','duration':'35 min','difficulty':'beginner','calories':220,'muscles':'Full Body','yt_query':'bodyweight muscle building no equipment'},
    ],
    'heart_health': [
        {'name':'Yoga — Cardiac Flow',        'type':'Yoga',  'duration':'30 min','difficulty':'beginner','calories':150,'muscles':'Heart, Flexibility','yt_query':'yoga for heart health beginners'},
        {'name':'Swimming / Water Aerobics',  'type':'Cardio','duration':'30 min','difficulty':'intermediate','calories':300,'muscles':'Full Body','yt_query':'swimming workout beginners'},
    ],
    'diabetes': [
        {'name':'Post-Meal Walking (15 min)','type':'Walk',  'duration':'15 min','difficulty':'beginner','calories':80,'muscles':'Full Body','yt_query':'walking to control blood sugar'},
        {'name':'Yoga for Blood Sugar',       'type':'Yoga',  'duration':'25 min','difficulty':'beginner','calories':120,'muscles':'Core, Pancreas','yt_query':'yoga for diabetes management'},
    ],
    'fitness': [
        {'name':'Full Body Workout',          'type':'Mixed', 'duration':'40 min','difficulty':'intermediate','calories':300,'muscles':'Full Body','yt_query':'full body workout beginner home'},
    ],
}

WEEKLY_PLANS = {
    'weight_loss':  [('Mon','🏃','Walk'),('Tue','💪','Strength'),('Wed','🚴','Cycling'),
                     ('Thu','🧘','Yoga'),('Fri','🤸','HIIT'),('Sat','🏊','Swim'),('Sun','😴','Rest')],
    'muscle_gain':  [('Mon','🏋️','Push'),('Tue','🏋️','Pull'),('Wed','🦵','Legs'),
                     ('Thu','😴','Rest'),('Fri','🏋️','Push'),('Sat','🏋️','Pull'),('Sun','😴','Rest')],
    'heart_health': [('Mon','🧘','Yoga'),('Tue','🚶','Walk'),('Wed','🏊','Swim'),
                     ('Thu','🧘','Yoga'),('Fri','🚴','Cycle'),('Sat','🚶','Walk'),('Sun','😴','Rest')],
    'diabetes':     [('Mon','🚶','Walk'),('Tue','🧘','Yoga'),('Wed','🚶','Walk'),
                     ('Thu','💪','Light Str'),('Fri','🚶','Walk'),('Sat','🧘','Yoga'),('Sun','😴','Rest')],
}

WELLNESS_TIPS = [
    {'icon':'💧','title':'Hydration','desc':'Drink 8–10 glasses daily. Start morning with 2 glasses on empty stomach.'},
    {'icon':'😴','title':'Sleep Quality','desc':'7–9 hours. Poor sleep raises cortisol and increases fat storage.'},
    {'icon':'🥗','title':'Meal Timing','desc':'Eat every 3–4 hours. Never skip breakfast — kickstarts metabolism.'},
    {'icon':'🧘','title':'Stress Control','desc':'10 min daily meditation reduces cortisol and emotional eating.'},
    {'icon':'🍽️','title':'Portion Control','desc':'Plate method: ½ veggies, ¼ protein, ¼ complex carbs per meal.'},
    {'icon':'📊','title':'Track Progress','desc':'Log meals and workouts weekly. Consistency beats perfection.'},
]

class DietExerciseService:

    def extract_biomarkers(self, content: bytes, filename: str, gender: str = 'male'):
        from services.ocr_service import extract_document_text

        extraction = extract_document_text(content, filename)
        extracted_text = extraction.get("text", "")
        ocr_method = extraction.get("method", "failed")

        # Debug: show what OCR extracted
        print(f"\n📄 OCR Method: {ocr_method}")
        print(f"📄 OCR Text Length: {len(extracted_text)} chars")
        if extracted_text:
            preview = extracted_text[:300].replace('\n', ' | ')
            print(f"📄 OCR Text Preview: {preview}...")
        else:
            print("⚠️  OCR returned empty text!")
            if extraction.get("error"):
                print(f"⚠️  OCR Error: {extraction['error']}")

        found = normalize_supported_biomarkers(extract_biomarkers_from_text(extracted_text))
        normalized_gender = (gender or 'male').lower()

        if found:
            print(f"✅ Extracted {len(found)} biomarkers: {list(found.keys())}")
        else:
            print(f"⚠️  No biomarkers matched from OCR text. Supported keys: {SUPPORTED_BIOMARKER_KEYS}")

        return {
            "biomarkers": format_biomarker_results(found, normalized_gender),
            "raw_text": extracted_text,
            "ocr_method": ocr_method,
            "ocr_error": extraction.get("error", ""),
            "model_context": summarize_biomarker_context(found, normalized_gender),
            "supported_features": SUPPORTED_BIOMARKER_KEYS,
            "matched_feature_count": len(found),
            "exercise_model_ready": bool(EX_MODEL and EX_SCALER and EX_META),
        }

    def generate_plan(self, req):
        bmi = req.weight_kg / ((req.height_cm / 100) ** 2)
        
        # BMR
        if req.gender.lower() == 'male':
            bmr = 88.36 + 13.4*req.weight_kg + 4.8*req.height_cm - 5.7*req.age
        else:
            bmr = 447.6 + 9.2*req.weight_kg + 3.1*req.height_cm - 4.3*req.age
            
        tdee_multiplier = {'sedentary':1.2,'light':1.375,'moderate':1.55,'active':1.725}.get(req.activity_level.lower(), 1.55)
        tdee   = round(bmr * tdee_multiplier)
        
        goals = [g.lower() for g in req.health_goals]
        target = tdee
        if 'weight loss' in goals: target = tdee - 400
        if 'muscle gain' in goals: target = tdee + 300
        
        protein = round(req.weight_kg * (2.0 if 'muscle gain' in goals else 1.4))
        carbs   = round((target * 0.45) / 4)
        fat     = round((target * 0.25) / 9)

        # ── Run ML model ────────────
        recommended_foods = []
        foods_to_avoid    = []
        diet_model_source = "diet_rules_fallback"
        exercise_model_source = "exercise_rules_fallback"
        
        try:
            X = build_features(req)
        except Exception:
            X = None
        
        if model and scaler and META and X is not None:
            try:
                X_scaled = scaler.transform(X)
                predictions = model.predict(X_scaled)[0]
                probas      = model.predict_proba(X_scaled)
                diet_model_source = "diet_model"
                
                target_cols = META['target_cols']
                food_labels = META['food_labels']
            
                for i, col in enumerate(target_cols):
                    if col.startswith('rec_') and predictions[i] == 1:
                        info = food_labels.get(col, {})
                        prob = float(probas[i][0][1]) if hasattr(probas[i][0], '__len__') else 0.9
                        recommended_foods.append({
                            'food':       info.get('name', col),
                            'fixes':      info.get('fixes', ''),
                            'confidence': round(prob, 2),
                            'icmr_verified': True,
                        })
                    elif col.startswith('avoid_') and predictions[i] == 1:
                        avoid_map = {
                            'avoid_rice':     'White Rice — high GI, raises blood sugar',
                            'avoid_maida':    'Maida/White Flour — refined, low nutrition',
                            'avoid_fried':    'Fried Foods — trans fats, raises LDL',
                            'avoid_red_meat': 'Red Meat — raises LDL and uric acid',
                            'avoid_sugar':    'Added Sugar — spikes blood glucose',
                        }
                        foods_to_avoid.append(avoid_map.get(col, col))

                print(f"\n✅ Diet Model predicted successfully!")
                print(f"   🥗 Recommended foods: {len(recommended_foods)} items -> {[f['food'] for f in recommended_foods]}")
                print(f"   🚫 Foods to avoid: {len(foods_to_avoid)} items -> {foods_to_avoid}")
            except Exception as e:
                print(f"❌ Diet Model Prediction Error: {e}")
                import traceback
                traceback.print_exc()

        # Map to old structure required by UI temporarily if needed
        # Our UI has specialized correction logs handling
        correction_logs = []
        if recommended_foods:
            for item in recommended_foods:
                 correction_logs.append(f"AI suggests adding {item['food']} ({item['fixes']})")
        if foods_to_avoid:
            for item in foods_to_avoid:
                 correction_logs.append(f"AI suggests avoiding {item}")

        # ── Detect deficiencies ─────
        deficiencies = []
        has_blood_report = False
        if hasattr(req, 'biomarkers') and req.biomarkers:
            has_blood_report = True
            for b in req.biomarkers:
                 status = (getattr(b, 'status', '') or '').lower()
                 if status and status != 'normal':
                     deficiencies.append({
                         "name": b.name,
                         "value": b.value,
                         "status": b.status,
                         "normal_range": b.normal_range,
                     })

        # ── Select meals & exercises ──
        diet_type_key = req.diet_type.lower()
        if dict.get(MEAL_PLANS, diet_type_key) is None: diet_type_key = 'vegetarian'
        meals = MEAL_PLANS[diet_type_key]
        
        # Ensure array of objects structure matches what UI expects
        formatted_meals = {}
        for meal_time, meal_list in meals.items():
            formatted_meals[meal_time] = [{"emoji": "🍲", "name": m["name"], "ingredients": m["name"], "kcal": m["kcal"], "tags": m["tags"]} for m in meal_list[:1]] # just take first for now
        
        formatted_exercises = []
        if EX_MODEL and EX_SCALER and EX_META and X is not None:
             try:
                 print(f"Feature array shape: {X.shape}")
                 # EX_SCALER requires the raw feature array X
                 ex_scaled = EX_SCALER.transform(X)
                 ex_preds = EX_MODEL.predict(ex_scaled)[0]
                 ex_probas = EX_MODEL.predict_proba(ex_scaled)
                 exercise_model_source = "exercise_model"
                 
                 target_cols = EX_META['target_cols']
                 ex_details = EX_META['exercise_details']
                 
                 for i, col in enumerate(target_cols):
                     if ex_preds[i] == 1:
                         d = ex_details[col]
                         prob = float(ex_probas[i][0][1]) if hasattr(ex_probas[i][0], '__len__') else 0.9
                         formatted_exercises.append({
                             "name":       d['name'],
                             "type":       d['type'],
                             "duration":   d['duration'],
                             "difficulty": d.get('intensity', 'Intermediate').lower(),
                             "calories":   d.get('kcal', 200),
                             "muscles":    d.get('why', 'Overall Fitness'),
                             "steps":      [f"When: {d.get('time', 'Anytime')}", f"Focus: {d.get('why', 'Overall fitness')}"],
                             "video":      d.get('yt', f"{d['name']} tutorial").replace(' ', '+'),
                             "confidence": round(prob, 2)
                         })
                 
                 # Sort by confidence
                 formatted_exercises = sorted(formatted_exercises, key=lambda x: -x.get('confidence', 0))[:8]
                 print(f"✅ Generated {len(formatted_exercises)} exercises from ML model!")
             except Exception as e:
                 import traceback
                 print(f"❌ Exercise Prediction Error: {e}")
                 traceback.print_exc()

        goal_key = 'fitness'
        if 'weight loss' in goals: goal_key = 'weight_loss'
        elif 'muscle gain' in goals: goal_key = 'muscle_gain'
        elif 'manage diabetes' in goals or 'diabetes' in goals: goal_key = 'diabetes'
        elif 'heart health' in goals: goal_key = 'heart_health'

        # Fallback if model fails or yields nothing
        if not formatted_exercises:
            print("⚠️ Falling back to hardcoded exercises...")
            
            exercises = EXERCISES.get(goal_key, EXERCISES['fitness'])
            for e in exercises:
                 formatted_exercises.append({
                     "name": e["name"],
                     "type": e["type"],
                     "duration": e["duration"],
                     "difficulty": e.get("difficulty", "intermediate").lower(),
                     "calories": e["calories"],
                     "muscles": e["muscles"],
                     "steps": ["Follow the guided workout sequence."],
                     "video": e["yt_query"]
                 })

        week_plan = WEEKLY_PLANS.get(goal_key, WEEKLY_PLANS['weight_loss'])
        formatted_schedule = []
        for day, emoji, label in week_plan:
             formatted_schedule.append({"day": day, "focus": f"{emoji} {label}"})

        bmi_label = ('Underweight' if bmi < 18.5 else 'Healthy' if bmi < 25 else 'Overweight' if bmi < 30 else 'Obese')

        return {
            "plan_id": f"plan_{int(datetime.now().timestamp())}",
            "status": "success",
            "has_blood_report": has_blood_report,
            "patient_info": {
                "name": req.name,
                "age": req.age,
                "weight_kg": req.weight_kg,
                "goals": req.health_goals
            },
            "body_stats": {
                "bmi": round(bmi, 1),
                "bmi_label": bmi_label,
                "tdee": tdee,
                "target_calories": target,
                "macros": {"protein": protein, "carbs": carbs, "fats": fat},
                "recommended_water": 8
            },
            "deficiencies": deficiencies,
            "recommended_foods": recommended_foods,
            "foods_to_avoid": foods_to_avoid,
            "diet_model_source": diet_model_source,
            "meal_plan": formatted_meals,
            "exercises": formatted_exercises,
            "exercise_model_source": exercise_model_source,
            "weekly_schedule": formatted_schedule,
            "wellness_tips": WELLNESS_TIPS,
            "correction_logs": correction_logs,
            "generated_at": datetime.now().isoformat()
        }


    def generate_pdf(self, plan_data):
        buffer = io.BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=letter, rightMargin=40, leftMargin=40, topMargin=40, bottomMargin=40)
        
        styles = getSampleStyleSheet()
        title_style = ParagraphStyle('TitleStyle', parent=styles['Heading1'], textColor=colors.black, alignment=1)
        heading_style = ParagraphStyle('Heading2', parent=styles['Heading2'], textColor=colors.black, spaceBefore=20, spaceAfter=10)
        normal_style = styles["Normal"]
        
        elements = []
        
        # TITLE
        elements.append(Paragraph("MediSense AI — Personalized Diet & Exercise Report", title_style))
        elements.append(Spacer(1, 15))
        
        # PATIENT INFO
        patient = plan_data.get('patient_info', {})
        elements.append(Paragraph(f"<b>Patient:</b> {patient.get('name', 'N/A')} | <b>Age:</b> {patient.get('age', 'N/A')} | <b>Date:</b> {datetime.now().strftime('%Y-%m-%d')}", normal_style))
        if patient.get('goals'):
            elements.append(Paragraph(f"<b>Health Goals:</b> {', '.join(patient.get('goals', []))}", normal_style))
        elements.append(Spacer(1, 20))
        
        # SECTION 1: BODY ANALYSIS
        elements.append(Paragraph("1. BODY ANALYSIS & TARGETS", heading_style))
        stats = plan_data.get("body_stats", {})
        macros = stats.get("macros", {})
        
        data = [
            ["Metric", "Value"],
            ["BMI", f"{stats.get('bmi', 'N/A')} ({stats.get('bmi_label', 'N/A')})"],
            ["TDEE (Maintenance Kcal)", f"{stats.get('tdee', 'N/A')} kcal/day"],
            ["Target Daily Intake", f"{stats.get('target_calories', 'N/A')} kcal/day"],
            ["Daily Macros", f"Protein: {macros.get('protein')}g, Carbs: {macros.get('carbs')}g, Fats: {macros.get('fats')}g"]
        ]
        
        t = Table(data, colWidths=[150, 300])
        t.setStyle(TableStyle([
            ('TEXTCOLOR', (0, 0), (-1, -1), colors.black),
            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('BOTTOMPADDING', (0, 0), (-1, 0), 10),
            ('LINEBELOW', (0, 0), (-1, 0), 1, colors.black),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
        ]))
        elements.append(t)
        elements.append(Spacer(1, 20))

        # SECTION 2: AI DIET RECOMMENDATIONS
        elements.append(Paragraph("2. AI DIET RECOMMENDATIONS", heading_style))
        
        rec_foods = plan_data.get("recommended_foods", [])
        avoid_foods = plan_data.get("foods_to_avoid", [])
        
        if rec_foods:
            elements.append(Paragraph("<b>Ingredients strictly recommended for you:</b>", normal_style))
            for f in rec_foods:
                fixes_text = f" (Focus: {f.get('fixes', '')})" if f.get('fixes') else ""
                elements.append(Paragraph(f"• {f.get('food', '')}{fixes_text}", normal_style))
        else:
            elements.append(Paragraph("• No specific ingredient additions recommended.", normal_style))
            
        elements.append(Spacer(1, 10))
        if avoid_foods:
            elements.append(Paragraph("<b>Ingredients to strictly avoid:</b>", normal_style))
            for f in avoid_foods:
                elements.append(Paragraph(f"• {f}", normal_style))
        else:
            elements.append(Paragraph("• No specific ingredient restrictions.", normal_style))

        elements.append(Spacer(1, 20))

        # SECTION 3: MEAL PLAN
        elements.append(Paragraph("3. COMPLETE MEAL PLAN", heading_style))
        meals = plan_data.get("meal_plan", {})
        
        meal_data = [["Time", "Meal / Ingredients", "Calories"]]
        for time_of_day in ['breakfast', 'lunch', 'snack', 'dinner']:
            time_meals = meals.get(time_of_day, [])
            if time_meals:
                m = time_meals[0] # Take first option
                meal_data.append([
                    time_of_day.capitalize(), 
                    m.get('name', ''), 
                    f"{m.get('kcal', '')} kcal"
                ])
                
        if len(meal_data) > 1:
            tm = Table(meal_data, colWidths=[100, 250, 100])
            tm.setStyle(TableStyle([
                ('TEXTCOLOR', (0, 0), (-1, -1), colors.black),
                ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
                ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                ('BOTTOMPADDING', (0, 0), (-1, 0), 10),
                ('LINEBELOW', (0, 0), (-1, 0), 1, colors.black),
                ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
            ]))
            elements.append(tm)
        else:
             elements.append(Paragraph("No meal items configured.", normal_style))

        elements.append(Spacer(1, 20))

        # SECTION 4: EXERCISE PROGRAM
        elements.append(Paragraph("4. EXERCISE & MOVEMENT PLAN", heading_style))
        exs = plan_data.get("exercises", [])
        
        if exs:
            ex_data = [["Exercise", "Type", "Duration", "Burn"]]
            for ex in exs:
                # Create a clickable link for the exercise name
                youtube_url = f"https://www.youtube.com/results?search_query={ex.get('video', '')}"
                ex_name_link = Paragraph(f"<a href='{youtube_url}' color='blue'><u>{ex.get('name', 'Exercise')}</u></a>", normal_style)
                
                ex_data.append([
                    ex_name_link,
                    ex.get('type', ''),
                    ex.get('duration', ''),
                    f"{ex.get('calories', '')} kcal"
                ])
                
            te = Table(ex_data, colWidths=[150, 100, 100, 100])
            te.setStyle(TableStyle([
                ('TEXTCOLOR', (0, 0), (-1, -1), colors.black),
                ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
                ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                ('BOTTOMPADDING', (0, 0), (-1, 0), 10),
                ('LINEBELOW', (0, 0), (-1, 0), 1, colors.black),
                ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
                ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
            ]))
            elements.append(te)
        
        elements.append(Spacer(1, 20))

        # SECTION 5: WEEKLY SCHEDULE
        elements.append(Paragraph("5. WEEKLY TRAINING SCHEDULE", heading_style))
        schedule = plan_data.get("weekly_schedule", [])
        if schedule:
            sched_data = [["Day", "Focus / Activity"]]
            for d in schedule:
                sched_data.append([d.get('day', ''), d.get('focus', '')])
            
            ts = Table(sched_data, colWidths=[100, 300])
            ts.setStyle(TableStyle([
                ('TEXTCOLOR', (0, 0), (-1, -1), colors.black),
                ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
                ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                ('BOTTOMPADDING', (0, 0), (-1, 0), 10),
                ('LINEBELOW', (0, 0), (-1, 0), 1, colors.black),
                ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
            ]))
            elements.append(ts)
        
        elements.append(Spacer(1, 20))

        # SECTION 6: WELLNESS TIPS
        elements.append(Paragraph("6. HOLISTIC WELLNESS TIPS", heading_style))
        tips = plan_data.get("wellness_tips", [])
        if tips:
            # We will format tips as bullet points for a cleaner look
            for tip in tips:
                elements.append(Paragraph(f"<b>• {tip.get('title', '')}</b>: {tip.get('desc', '')}", normal_style))
                elements.append(Spacer(1, 5))

        elements.append(Spacer(1, 30))
        elements.append(Paragraph("<i>DISCLAIMER: This diet and exercise plan is AI-generated by the MediSense ML Model. Please consult a doctor or certified nutritionist before significantly changing your lifestyle.</i>", styles["Italic"]))

        doc.build(elements)
        buffer.seek(0)
        return buffer

diet_service = DietExerciseService()

