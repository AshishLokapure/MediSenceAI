import base64
import json
import logging
import os
from pathlib import Path
import time
import urllib.error
import urllib.request

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

logger = logging.getLogger(__name__)


def _normalize_text(text: str) -> str:
    if not text:
        return ""
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    return "\n".join(lines).strip()


def _get_cloud_vision_api_key() -> str:
    return (
        os.getenv("GOOGLE_CLOUD_VISION_API_KEY")
        or os.getenv("CLOUD_VISION_API_KEY")
        or os.getenv("GOOGLE_API_KEY")
        or ""
    ).strip()


def _get_int_env(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, str(default)))
    except ValueError:
        return default


def _decode_possible_data_uri(content: bytes) -> bytes:
    if (
        b"data:image" in content
        or b"data:application/pdf" in content
        or b"data:application/octet-stream" in content
    ):
        try:
            return base64.b64decode(content.split(b",", 1)[1])
        except Exception:
            logger.warning("Could not decode data URI, using raw bytes.")
    return content


def _post_json(url: str, payload: dict) -> dict:
    timeout = _get_int_env("CLOUD_VISION_TIMEOUT_SECONDS", 90)
    max_retries = _get_int_env("CLOUD_VISION_MAX_RETRIES", 2)
    payload_bytes = json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(
        url=url,
        data=payload_bytes,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    logger.info(
        "Calling Cloud Vision OCR with %.1f KB payload, timeout=%ss, retries=%s",
        len(payload_bytes) / 1024,
        timeout,
        max_retries,
    )

    last_error = None
    for attempt in range(max_retries + 1):
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError:
            raise
        except Exception as exc:
            last_error = exc
            if attempt >= max_retries:
                break
            wait_seconds = 2 ** attempt
            logger.warning(
                "Cloud Vision OCR attempt %s/%s failed: %s. Retrying in %ss.",
                attempt + 1,
                max_retries + 1,
                exc,
                wait_seconds,
            )
            time.sleep(wait_seconds)

    raise last_error


def _vision_error_result(message: str, filename: str, code: str = "cloud_vision_failed") -> dict:
    logger.warning("Cloud Vision OCR failed for %s: %s", filename, message)
    return {
        "text": "",
        "method": code,
        "filename": filename,
        "error": message,
    }


def _extract_image_text(content: bytes, api_key: str, filename: str) -> dict:
    payload = {
        "requests": [
            {
                "image": {"content": base64.b64encode(content).decode("utf-8")},
                "features": [{"type": "DOCUMENT_TEXT_DETECTION"}],
                "imageContext": {"languageHints": ["en"]},
            }
        ]
    }

    try:
        body = _post_json(
            f"https://vision.googleapis.com/v1/images:annotate?key={api_key}",
            payload,
        )
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="ignore")
        return _vision_error_result(detail or exc.reason, filename, "cloud_vision_http_error")
    except Exception as exc:
        return _vision_error_result(str(exc), filename)

    responses = body.get("responses") or [{}]
    first = responses[0] if responses else {}
    if first.get("error"):
        return _vision_error_result(str(first["error"]), filename, "cloud_vision_api_error")

    full_text = (first.get("fullTextAnnotation") or {}).get("text", "")
    if not full_text:
        text_annotations = first.get("textAnnotations") or []
        full_text = text_annotations[0].get("description", "") if text_annotations else ""

    return {
        "text": _normalize_text(full_text),
        "method": "cloud_vision",
        "filename": filename,
        "error": "" if full_text else "No text detected by Cloud Vision.",
    }


def _extract_pdf_text(content: bytes, api_key: str, filename: str) -> dict:
    payload = {
        "requests": [
            {
                "inputConfig": {
                    "mimeType": "application/pdf",
                    "content": base64.b64encode(content).decode("utf-8"),
                },
                "features": [{"type": "DOCUMENT_TEXT_DETECTION"}],
                "pages": [1, 2, 3, 4, 5],
            }
        ]
    }

    try:
        body = _post_json(
            f"https://vision.googleapis.com/v1/files:annotate?key={api_key}",
            payload,
        )
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="ignore")
        return _vision_error_result(detail or exc.reason, filename, "cloud_vision_http_error")
    except Exception as exc:
        return _vision_error_result(str(exc), filename)

    responses = body.get("responses") or [{}]
    first = responses[0] if responses else {}
    if first.get("error"):
        return _vision_error_result(str(first["error"]), filename, "cloud_vision_api_error")

    pages = (first.get("responses") or [])
    collected = []
    for page in pages:
        page_error = page.get("error")
        if page_error:
            return _vision_error_result(str(page_error), filename, "cloud_vision_api_error")
        page_text = (page.get("fullTextAnnotation") or {}).get("text", "")
        if page_text:
            collected.append(page_text)

    joined = _normalize_text("\n".join(collected))
    return {
        "text": joined,
        "method": "cloud_vision_pdf",
        "filename": filename,
        "error": "" if joined else "No text detected by Cloud Vision.",
    }


def extract_document_text(content: bytes, filename: str = "unknown") -> dict:
    api_key = _get_cloud_vision_api_key()
    if not api_key:
        return _vision_error_result(
            "No Google Cloud Vision API key found in environment.",
            filename,
            "cloud_vision_missing_key",
        )

    content = _decode_possible_data_uri(content)
    lower_filename = (filename or "unknown").lower()
    is_pdf = lower_filename.endswith(".pdf") or content.startswith(b"%PDF")
    is_image = (
        lower_filename.endswith((".jpg", ".jpeg", ".png", ".bmp", ".webp"))
        or content.startswith(b"\xff\xd8\xff")
        or content.startswith(b"\x89PNG")
    )

    if is_pdf:
        return _extract_pdf_text(content, api_key, filename)
    if is_image:
        return _extract_image_text(content, api_key, filename)

    return _vision_error_result(
        "Cloud Vision extraction currently supports image and PDF uploads only.",
        filename,
        "cloud_vision_unsupported_format",
    )


def generate_text_from_document(content: bytes, filename: str = "unknown") -> str:
    return extract_document_text(content, filename).get("text", "")
