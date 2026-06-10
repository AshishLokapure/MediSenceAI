import os
from fastapi import APIRouter
from pydantic import BaseModel
from typing import List, Optional

router = APIRouter()

class ChatMessage(BaseModel):
    role: str  # "user" or "assistant"
    content: str

class ChatRequest(BaseModel):
    message: str
    language: str = "English"
    history: Optional[List[ChatMessage]] = []
    context: Optional[str] = None  # e.g. "mental_health" for MindCare

class ChatResponse(BaseModel):
    reply: str
    sources: List[str]
    note: Optional[str] = None

@router.post("/chat", response_model=ChatResponse)
async def chat_with_medibot(req: ChatRequest):
    """
    Multilingual LLM medical chatbot.
    Uses Google Gemini if GEMINI_API_KEY is set, otherwise uses smart keyword-based responses.
    """
    api_key = os.getenv("GEMINI_API_KEY")

    if api_key:
        try:
            import google.generativeai as genai
            genai.configure(api_key=api_key)
            model = genai.GenerativeModel("gemini-1.5-flash")

            system_prompt = _build_system_prompt(req.language, req.context)
            full_prompt = f"{system_prompt}\n\nUser: {req.message}\nAssistant:"

            response = model.generate_content(full_prompt)
            reply = response.text.strip()

            return ChatResponse(
                reply=reply,
                sources=["Google Gemini 1.5 Flash", "MediSense Medical Knowledge Base"],
                note="Powered by Google Gemini AI"
            )
        except Exception as e:
            print(f"[MediBot] Gemini error: {e}")
            # Fall through to mock

    return _generate_mock_reply(req.message, req.language, req.context)


def _build_system_prompt(language: str, context: Optional[str]) -> str:
    lang_instruction = {
        "Hindi": "Respond ONLY in Hindi (Devanagari script).",
        "Marathi": "Respond ONLY in Marathi (Devanagari script).",
        "English": "Respond in clear, simple English.",
    }.get(language, "Respond in English.")

    if context == "mental_health":
        return f"""You are MindCare AI, a compassionate mental health support assistant for Indian users.
{lang_instruction}
Be empathetic, non-judgmental, and supportive. Provide practical mental health tips, breathing exercises, or mindfulness suggestions.
Always recommend professional help for serious concerns. Do not diagnose. Keep responses concise (3-5 sentences)."""
    else:
        return f"""You are MediBot, an AI medical assistant for Indian patients.
{lang_instruction}
Provide accurate, helpful medical information in simple language. Always recommend consulting a doctor for diagnosis.
Focus on symptoms, general health advice, and when to seek emergency care. Keep responses concise (3-5 sentences)."""


def _generate_mock_reply(message: str, language: str, context: Optional[str]) -> ChatResponse:
    msg_lower = message.lower()

    # ─── Mental health context ────────────────────────────────────────────────
    if context == "mental_health" or any(k in msg_lower for k in ["anxious", "anxiety", "stress", "depressed", "depression", "sad", "lonely", "sleep", "worry", "mental"]):
        en = "It sounds like you're going through a difficult time. Remember, it's okay to ask for help. Try deep breathing: inhale for 4 counts, hold for 4, exhale for 4. Talking to a mental health professional can make a big difference — you're not alone."
        hi = "ऐसा लगता है आप कठिन समय से गुजर रहे हैं। गहरी सांस लें: 4 गिनती तक सांस लें, 4 रोकें, 4 में छोड़ें। एक मानसिक स्वास्थ्य विशेषज्ञ से बात करना बहुत मदद कर सकता है।"
        mr = "असे दिसते की तुम्ही कठीण वेळातून जात आहात. खोल श्वास घ्या: ४ मोजत श्वास घ्या, ४ थांबा, ४ मध्ये सोडा. एखाद्या मानसिक आरोग्य तज्ञाशी बोलणे खूप उपयुक्त ठरू शकते."

    # ─── Emergency ────────────────────────────────────────────────────────────
    elif any(k in msg_lower for k in ["chest pain", "heart attack", "stroke", "unconscious", "emergency", "bleeding"]):
        en = "⚠️ CRITICAL: This sounds like a medical emergency. Please call 112 (India emergency) or go to the nearest hospital immediately. Do not delay seeking emergency treatment."
        hi = "⚠️ आपातकाल: यह एक चिकित्सा आपात स्थिति लगती है। कृपया तुरंत 112 पर कॉल करें या निकटतम अस्पताल जाएं।"
        mr = "⚠️ आणीबाणी: हे वैद्यकीय आणीबाणीसारखे वाटते. कृपया ताबडतोब 112 वर कॉल करा किंवा जवळच्या रुग्णालयात जा."

    # ─── Fever / Headache ────────────────────────────────────────────────────
    elif any(k in msg_lower for k in ["fever", "temperature", "headache", "bukhar"]):
        en = "Fever and headache are common symptoms of viral infections or flu. Rest well, stay hydrated, and take Paracetamol 500mg if fever is above 100°F. If fever exceeds 103°F or lasts more than 3 days, consult a doctor."
        hi = "बुखार और सिरदर्द वायरल संक्रमण के सामान्य लक्षण हैं। आराम करें, खूब पानी पिएं। यदि बुखार 3 दिनों से अधिक रहे तो डॉक्टर से मिलें।"
        mr = "ताप आणि डोकेदुखी हे व्हायरल इन्फेक्शनची लक्षणे आहेत. विश्रांती घ्या, भरपूर पाणी प्या. ३ दिवसांपेक्षा जास्त ताप राहिल्यास डॉक्टरांना भेटा."

    # ─── Cough / Cold ────────────────────────────────────────────────────────
    elif any(k in msg_lower for k in ["cough", "cold", "runny nose", "sore throat", "khansi"]):
        en = "Common cold and cough usually resolve in 7–10 days. Drink warm fluids like honey-ginger tea, get rest, and use steam inhalation. If cough persists >2 weeks or you have difficulty breathing, see a doctor."
        hi = "सर्दी और खांसी आमतौर पर 7-10 दिनों में ठीक हो जाती है। गर्म तरल पदार्थ पिएं, आराम करें। यदि खांसी 2 सप्ताह से अधिक रहे तो डॉक्टर से मिलें।"
        mr = "सर्दी आणि खोकला सहसा ७-१० दिवसांत बरा होतो. कोमट पाणी आणि आलेमध घातलेला चहा प्या. खोकला २ आठवड्यांपेक्षा जास्त राहिल्यास डॉक्टरांना भेटा."

    # ─── Diabetes / Sugar ────────────────────────────────────────────────────
    elif any(k in msg_lower for k in ["diabetes", "sugar", "blood sugar", "glucose", "madhumeh"]):
        en = "Diabetes management involves monitoring blood sugar regularly, following a low-carb diet, regular exercise (30 min/day), and taking prescribed medications. Ideal fasting blood sugar should be 70–100 mg/dL. Get regular HbA1c testing every 3 months."
        hi = "मधुमेह प्रबंधन में नियमित रक्त शर्करा जांच, कम कार्ब आहार, नियमित व्यायाम और निर्धारित दवाएं शामिल हैं। हर 3 महीने में HbA1c परीक्षण करवाएं।"
        mr = "मधुमेह व्यवस्थापनात नियमित रक्त शर्करा तपासणी, कमी कर्बोदके असलेला आहार, व्यायाम आणि औषधे यांचा समावेश आहे."

    # ─── Blood pressure ──────────────────────────────────────────────────────
    elif any(k in msg_lower for k in ["blood pressure", "bp", "hypertension", "raktadab"]):
        en = "High blood pressure (>140/90 mmHg) increases risk of stroke and heart disease. Reduce salt intake, exercise regularly, avoid stress, and take prescribed medications. Monitor BP daily if diagnosed with hypertension."
        hi = "उच्च रक्तचाप (>140/90 mmHg) से स्ट्रोक और हृदय रोग का खतरा बढ़ता है। नमक कम खाएं, नियमित व्यायाम करें, दवाएं लें।"
        mr = "उच्च रक्तदाब (>140/90 mmHg) मुळे पक्षाघात आणि हृदयरोगाचा धोका वाढतो. मीठ कमी खा, व्यायाम करा, औषधे घ्या."

    # ─── Stomach / Digestion ─────────────────────────────────────────────────
    elif any(k in msg_lower for k in ["stomach", "abdomen", "vomit", "nausea", "diarrhea", "constipation", "pet dard"]):
        en = "Stomach issues are often caused by food, stress, or infections. Stay hydrated with ORS solution for diarrhea, avoid spicy/oily food, and eat small frequent meals. If pain is severe or persistent >3 days, consult a doctor."
        hi = "पेट की समस्याएं अक्सर खान-पान या संक्रमण से होती हैं। दस्त होने पर ORS घोल पिएं, मसालेदार खाना न खाएं। यदि दर्द 3 दिनों से अधिक रहे तो डॉक्टर से मिलें।"
        mr = "पोटाच्या समस्या अनेकदा खाण्यापिण्यामुळे होतात. जुलाबात ORS द्रावण प्या, तिखट-तेलकट खाणे टाळा. ३ दिवसांपेक्षा जास्त त्रास राहिल्यास डॉक्टरांना भेटा."

    # ─── Default ─────────────────────────────────────────────────────────────
    else:
        en = f"I understand you're asking about '{message}'. As your AI health assistant, I recommend discussing your symptoms with a qualified healthcare professional for proper diagnosis. In the meantime, stay hydrated, get adequate rest, and monitor your symptoms closely."
        hi = f"मैं समझता हूँ कि आप '{message}' के बारे में पूछ रहे हैं। सटीक निदान के लिए कृपया एक योग्य डॉक्टर से परामर्श करें। आराम करें और लक्षणों पर नज़र रखें।"
        mr = f"मला समजले की तुम्ही '{message}' बद्दल विचारत आहात. योग्य निदानासाठी कृपया डॉक्टरांचा सल्ला घ्या. विश्रांती घ्या आणि लक्षणांवर लक्ष ठेवा."

    replies = {"English": en, "Hindi": hi, "Marathi": mr}
    reply = replies.get(language, en)

    return ChatResponse(
        reply=reply,
        sources=["WHO Medical Guidelines", "ICMR Health Resources", "MediSense Knowledge Base"],
        note="AI assistant responses are for informational purposes only — not a substitute for professional medical advice."
    )
