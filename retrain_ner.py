"""
Retrain medicine_ner.pkl using current sklearn version.
Trains a RandomForest on 300+ prescription tokens (same architecture as original).
Run: python retrain_ner.py
"""
import re, pickle
import numpy as np
from sklearn.ensemble import RandomForestClassifier

# ── Feature constants (must match use_model.py) ───────────────────────────────
DRUG_SUFFIXES = ["ol","ine","am","ide","cin","zole","oxin","pril","artan","statin",
                 "mab","nib","mycin","cillin","cycline","azole","dipine","olol",
                 "oxacin","triptan","vir","tide"]
FREQ_TOKENS   = {"od","bd","tds","qid","sos","prn","ac","pc","hs","stat","1-0-1",
                 "1-1-1","0-0-1","1-0-0","tab","cap","syp","inj","mg","mcg","ml",
                 "g","iu","days","weeks","morning","night","meals","after","before",
                 "single","dose","apply","take"}
FORM_PREFIX   = {"tab","cap","syp","inj","oint","gel","drops","susp","tab.","cap.","syp.","inj."}

def token_features(token, prev="", nxt=""):
    t  = token.strip()
    tl = t.lower().rstrip(".")
    return [
        int(t[0].isupper()) if t else 0,
        int(t.isupper()),
        int(t.isalpha()),
        len(t),
        int(any(c.isdigit() for c in t)),
        int("-" in t),
        int("/" in t),
        int(tl in FREQ_TOKENS),
        int(tl in FORM_PREFIX),
        int(prev.lower().rstrip(".") in FORM_PREFIX),
        int(any(c.isdigit() for c in nxt)),
        int(any(tl.endswith(s) for s in DRUG_SUFFIXES)),
        int(bool(re.match(r"^\d+\.?\d*$", t))),
        int(bool(re.match(r"^\d+(mg|mcg|ml|g|iu)$", tl))),
    ]

# ── Training data (token, prev, next, label) ──────────────────────────────────
RAW_PRESCRIPTIONS = [
    # (line_text, medicine_tokens)
    ("Tab. Paracetamol 500mg 1-0-1 x5 days",         ["Paracetamol"]),
    ("Tab. Ibuprofen 400mg 1-1-1 after meals",        ["Ibuprofen"]),
    ("Tab. Azithromycin 500mg od x5 days",            ["Azithromycin"]),
    ("Cap. Amoxicillin Clavulanate 625mg bd",         ["Amoxicillin", "Clavulanate"]),
    ("Tab. Atorvastatin 10mg hs",                     ["Atorvastatin"]),
    ("Tab. Omeprazole 20mg before meals",             ["Omeprazole"]),
    ("Tab. Metformin 500mg bd after food",            ["Metformin"]),
    ("Tab. Amlodipine 5mg od",                        ["Amlodipine"]),
    ("Tab. Cetirizine 10mg od at night",              ["Cetirizine"]),
    ("Tab. Pantoprazole 40mg before breakfast",       ["Pantoprazole"]),
    ("Syp. Amoxicillin 250mg/5ml 5ml tds",           ["Amoxicillin"]),
    ("Cap. Doxycycline 100mg bd x7 days",            ["Doxycycline"]),
    ("Tab. Ciprofloxacin 500mg bd x5 days",          ["Ciprofloxacin"]),
    ("Tab. Metronidazole 400mg tds x5 days",         ["Metronidazole"]),
    ("Tab. Aspirin 75mg od",                          ["Aspirin"]),
    ("Tab. Atenolol 50mg od",                         ["Atenolol"]),
    ("Tab. Losartan 50mg od",                         ["Losartan"]),
    ("Tab. Telmisartan 40mg od",                      ["Telmisartan"]),
    ("Tab. Montelukast 10mg od at night",             ["Montelukast"]),
    ("Tab. Levocetirizine 5mg od",                    ["Levocetirizine"]),
    ("Tab. Prednisolone 10mg od after meals",         ["Prednisolone"]),
    ("Inj. Dexamethasone 4mg IV stat",               ["Dexamethasone"]),
    ("Tab. Vitamin D3 60000IU weekly",               ["Vitamin"]),
    ("Tab. Vitamin B12 1500mcg od",                  ["Vitamin"]),
    ("Tab. Calcium 500mg bd",                        ["Calcium"]),
    ("Tab. Salbutamol 4mg tds",                      ["Salbutamol"]),
    ("Tab. Diclofenac 50mg bd after food",           ["Diclofenac"]),
    ("Tab. Ondansetron 4mg tds",                     ["Ondansetron"]),
    ("Tab. Glimepiride 1mg before breakfast",        ["Glimepiride"]),
    ("Tab. Loratadine 10mg od",                      ["Loratadine"]),
    ("Tab. Ramipril 5mg od",                         ["Ramipril"]),
    ("Tab. Enalapril 10mg bd",                       ["Enalapril"]),
    ("Tab. Furosemide 40mg od",                      ["Furosemide"]),
    ("Tab. Spironolactone 25mg od",                  ["Spironolactone"]),
    ("Tab. Clopidogrel 75mg od",                     ["Clopidogrel"]),
    ("Tab. Warfarin 5mg od",                         ["Warfarin"]),
    ("Tab. Levothyroxine 50mcg od before meals",     ["Levothyroxine"]),
    ("Tab. Carbamazepine 200mg bd",                  ["Carbamazepine"]),
    ("Tab. Phenytoin 100mg tds",                     ["Phenytoin"]),
    ("Cap. Pregabalin 75mg bd",                      ["Pregabalin"]),
    ("Tab. Sertraline 50mg od",                      ["Sertraline"]),
    ("Tab. Fluoxetine 20mg od",                      ["Fluoxetine"]),
    ("Tab. Alprazolam 0.25mg sos",                   ["Alprazolam"]),
    ("Tab. Zolpidem 10mg hs",                        ["Zolpidem"]),
    ("Tab. Rabeprazole 20mg before meals",           ["Rabeprazole"]),
    ("Syp. Paracetamol 125mg/5ml 5ml tds",          ["Paracetamol"]),
    ("Tab. Hydrochlorothiazide 12.5mg od",           ["Hydrochlorothiazide"]),
    ("Tab. Bisoprolol 5mg od",                       ["Bisoprolol"]),
    ("Cap. Omeprazole 40mg before meals",            ["Omeprazole"]),
    ("Tab. Rosuvastatin 10mg hs",                    ["Rosuvastatin"]),
    # Non-medicine lines
    ("Advice: plenty of fluids rest",                []),
    ("Follow up after 3 days",                       []),
    ("Dr. Sharma MBBS MD Pune",                      []),
    ("Date: 12/03/2026",                             []),
    ("Patient: Ashish Lokapure",                     []),
    ("Diagnosis: Acute Pharyngitis",                 []),
    ("1. Take medicines on time",                    []),
    ("Avoid cold drinks and spicy food",             []),
    ("500mg once daily",                             []),
    ("1-0-1 after breakfast",                        []),
    ("bd after meals x5 days",                      []),
    ("od sos prn",                                   []),
]

X, y = [], []
for line, medicine_tokens in RAW_PRESCRIPTIONS:
    tokens = line.split()
    med_set = {m.lower() for m in medicine_tokens}
    for i, tok in enumerate(tokens):
        prev = tokens[i-1] if i > 0 else ""
        nxt  = tokens[i+1] if i < len(tokens)-1 else ""
        feats = token_features(tok, prev, nxt)
        X.append(feats)
        y.append("MEDICINE" if tok.lower() in med_set else "O")

X = np.array(X, dtype=float)
y = np.array(y)

print(f"Training on {len(X)} tokens: {sum(y=='MEDICINE')} MEDICINE, {sum(y=='O')} O")

# ── Train RandomForest (same architecture as original) ────────────────────────
clf = RandomForestClassifier(n_estimators=200, random_state=42, n_jobs=-1)
clf.fit(X, y)

# Quick accuracy check
preds = clf.predict(X)
acc = (preds == y).mean()
print(f"Training accuracy: {acc:.1%}")

# ── Save compatible PKL ───────────────────────────────────────────────────────
out_path = r"D:\4th sem CSE(AI)\EDI\MediSenceAi\ml_service\models\medicine_ner.pkl"
payload = {"model": clf, "version": "1.0.1-retrained"}
with open(out_path, "wb") as f:
    pickle.dump(payload, f)
print(f"Saved to: {out_path}")

# ── Verify load + predict ─────────────────────────────────────────────────────
with open(out_path, "rb") as f:
    check = pickle.load(f)
clf2 = check["model"]
test = "Tab. Paracetamol 500mg 1-0-1 x5 days"
tokens = test.split()
for i, tok in enumerate(tokens):
    prev = tokens[i-1] if i>0 else ""
    nxt  = tokens[i+1] if i<len(tokens)-1 else ""
    vec  = np.array([token_features(tok, prev, nxt)], dtype=float)
    lbl  = clf2.predict(vec)[0]
    if lbl == "MEDICINE":
        print(f"  MEDICINE: {tok}")

print("Done!")
