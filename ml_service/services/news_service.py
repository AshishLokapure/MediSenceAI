import os
import re
import base64
import io
import random
import feedparser
from datetime import datetime
from typing import Dict, List, Optional

try:
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
except ImportError:
    plt = None

try:
    from gtts import gTTS
except ImportError:
    gTTS = None


def _llm_generate(prompt: str) -> str:
    api_key = os.getenv('GEMINI_API_KEY') or os.getenv('OPENAI_API_KEY')
    if api_key:
        try:
            import google.generativeai as genai
            genai.configure(api_key=api_key)
            model = genai.GenerativeModel('gemini-1.5-flash')
            resp = model.generate_content(prompt)
            text = resp.text.strip() if getattr(resp, 'text', None) else ''
            if text:
                return text
        except Exception as e:
            print(f"[news_service] Gemini call failed: {e}")
    # Fallback heuristic output if no LLM available
    return _mock_llm_response(prompt)


def _mock_llm_response(prompt: str) -> str:
    # Super simple placeholder if API not configured
    summary_seed = "Extracted insights from article."
    return """- Key point 1: Main development in the business news story.\n- Key point 2: Market impact and trend.\n- Key point 3: Forecast or expected next steps.\n- Key point 4: Who is affected and why.\n- Key point 5: Short recommendation for action."""


def fetch_business_news(rss_url: Optional[str] = None) -> Dict:
    rss_url = rss_url or 'https://economictimes.indiatimes.com/rssfeedsdefault.cms'
    feed = feedparser.parse(rss_url)
    if not feed.entries:
        raise ValueError('No entries in RSS feed')
    entry = feed.entries[0]
    return {
        'title': entry.get('title', 'Business News'),
        'description': entry.get('summary', ''),
        'link': entry.get('link', ''),
        'published': entry.get('published', ''),
        'content': entry.get('summary', '')
    }


def extract_numbers_and_trends(text: str) -> Dict:
    numbers = re.findall(r"[-+]?[0-9]*\.?[0-9]+%?", text)
    numbers = [n for n in numbers if n and not n.endswith('.')]
    trend_keywords = ['up', 'down', 'rise', 'fall', 'gain', 'drop', 'increase', 'decrease']
    trends = [w for w in re.findall(r"\b\w+\b", text.lower()) if w in trend_keywords]
    return {
        'numbers': numbers,
        'trends': list(set(trends))
    }


def generate_chart_data(numbers: List[str], title: str) -> Dict:
    parsed = []
    for item in numbers:
        try:
            if item.endswith('%'):
                parsed.append(float(item[:-1]))
            else:
                parsed.append(float(item))
        except ValueError:
            continue

    if not parsed or len(parsed) < 2:
        # sample synthetic chart data when no numeric data from news
        parsed = [random.uniform(0.5, 1.5) * (i + 1) for i in range(5)]

    x = [f'P{i+1}' for i in range(len(parsed))]
    y = parsed

    chart_data = {
        'type': 'line' if len(y) >= 2 else 'bar',
        'labels': x,
        'values': y,
        'title': f'Visual Trend: {title[:40]}'
    }

    if plt:
        fig, ax = plt.subplots(figsize=(7, 4))
        if chart_data['type'] == 'line':
            ax.plot(x, y, marker='o', linestyle='-', color='#1976d2')
        else:
            ax.bar(x, y, color='#1976d2')
        ax.set_title(chart_data['title'])
        ax.set_ylabel('Value')
        ax.set_xlabel('Period')
        ax.grid(True, alpha=0.25)
        buf = io.BytesIO()
        fig.tight_layout()
        fig.savefig(buf, format='png')
        plt.close(fig)
        buf.seek(0)
        chart_data['chart_image_base64'] = base64.b64encode(buf.read()).decode('utf-8')

    return chart_data


def generate_video_script(title: str, summary_points: List[str]) -> str:
    hook = f"Today, we're breaking down: {title}."
    top_points = '\n'.join([f"• {p}" for p in summary_points[:3]])
    conclusion = "In short, this story means action for investors and learners in the coming weeks."
    script = f"Hook: {hook}\n\nMain:\n{top_points}\n\nConclusion:\n{conclusion}"
    return script


def generate_personalized_explanation(summary_points: List[str], mode: str) -> str:
    mode = (mode or 'Beginner').lower()
    base = ' '.join(summary_points[:3])
    if mode == 'student':
        return f"As a student, here’s what matters: {base}. Think of it as a case study in market behavior."
    if mode == 'investor':
        return f"As an investor, focus on risk and opportunity: {base}. Watch for follow-up data and central bank signals."
    return f"For beginners: {base}. This means the industry is changing and you should watch the main drivers closely."


def convert_to_audio(script: str) -> Optional[str]:
    if gTTS is None:
        return None
    try:
        tts = gTTS(text=script, lang='en')
        buf = io.BytesIO()
        tts.write_to_fp(buf)
        buf.seek(0)
        return base64.b64encode(buf.read()).decode('utf-8')
    except Exception as e:
        print(f"[news_service] TTS generation failed: {e}")
        return None
