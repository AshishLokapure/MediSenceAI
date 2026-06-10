import os
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Optional
from services.news_service import (
    fetch_business_news,
    _llm_generate,
    extract_numbers_and_trends,
    generate_chart_data,
    generate_video_script,
    generate_personalized_explanation,
    convert_to_audio,
)

router = APIRouter()


class NewsRequest(BaseModel):
    rss_url: Optional[str] = None
    title: Optional[str] = None
    description: Optional[str] = None
    content: Optional[str] = None
    user_mode: Optional[str] = 'Beginner'  # Student/Investor/Beginner
    tts: Optional[bool] = False


class NewsResponse(BaseModel):
    title: str
    summary: List[str]
    key_points: List[str]
    impact: str
    personalized_explanation: str
    chart_data: dict
    video_script: str
    audio_base64: Optional[str] = None


@router.post('/process', response_model=NewsResponse)
async def process_news(req: NewsRequest):
    try:
        article = {
            'title': req.title,
            'description': req.description,
            'content': req.content,
        }

        if not req.content and not req.description:
            fetched = fetch_business_news(req.rss_url)
            article['title'] = article['title'] or fetched['title']
            article['description'] = article['description'] or fetched['description']
            article['content'] = fetched['content']

        text = (article.get('content') or article.get('description') or '').strip()

        if not text:
            raise HTTPException(status_code=400, detail='Article text is required either by request or RSS.');

        prompt_summary = f"Extract 5 bullet points from this business news article for quick understanding.\n\nArticle:\n{text}\n"
        summary_text = _llm_generate(prompt_summary)
        summary_lines = [line.strip('-• ').strip() for line in summary_text.split('\n') if line.strip()][:5]
        if not summary_lines:
            summary_lines = ["Unable to generate summary from text."]

        numbers_trends = extract_numbers_and_trends(text)

        impact_prompt = (
            f"From this article, identify key short-term and long-term impacts on market/users.\n\nArticle:\n{text}\n"
        )
        impact_text = _llm_generate(impact_prompt).strip()

        key_points = summary_lines[:5]
        personalized = generate_personalized_explanation(key_points, req.user_mode or 'Beginner')

        chart_data = generate_chart_data(numbers_trends.get('numbers', []), article.get('title') or 'News Trend')

        video_script = generate_video_script(article.get('title', 'Business News'), key_points)

        audio_base64 = None
        if req.tts:
            audio_base64 = convert_to_audio(video_script)

        return {
            'title': article.get('title', 'Business News'),
            'summary': summary_lines,
            'key_points': key_points,
            'impact': impact_text,
            'personalized_explanation': personalized,
            'chart_data': chart_data,
            'video_script': video_script,
            'audio_base64': audio_base64,
        }

    except Exception as ex:
        raise HTTPException(status_code=500, detail=f"News processing failed: {ex}")
