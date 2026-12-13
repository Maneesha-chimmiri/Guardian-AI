"""
Guardian AI - FastAPI microservice.

Exposes two real (not mocked) AI detection demos:
  - POST /detect/weapon  - YOLOv8n object detection on an uploaded image.
  - POST /detect/voice   - Whisper transcription + distress-keyword match on uploaded audio.

Run directly with `python app.py`, or via `uvicorn app:app --reload`.
"""

import os
import tempfile

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from model import run_face_verification, run_text_similarity, run_voice_distress, run_weapon_detection

app = FastAPI(title="Guardian AI - ML Service")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv("ML_ALLOWED_ORIGINS", "http://localhost:5173").split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/detect/weapon")
async def detect_weapon(file: UploadFile = File(...)):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=400,
            detail=f"Expected an image file, got content-type '{file.content_type}'.",
        )

    try:
        image_bytes = await file.read()
        result = run_weapon_detection(image_bytes)
        return result
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/detect/voice")
async def detect_voice(file: UploadFile = File(...), trigger_phrase: str = Form(default=None)):
    suffix = os.path.splitext(file.filename or "")[1] or ".wav"
    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(await file.read())
            tmp_path = tmp.name

        result = run_voice_distress(tmp_path, trigger_phrase)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)


class SimilarityRequest(BaseModel):
    text: str
    candidates: list[str]


@app.post("/nlp/similarity")
def check_similarity(payload: SimilarityRequest):
    try:
        return run_text_similarity(payload.text, payload.candidates)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


class FaceVerifyRequest(BaseModel):
    id_card_image: str
    selfie_image: str


@app.post("/face/verify")
def face_verify(payload: FaceVerifyRequest):
    try:
        return run_face_verification(payload.id_card_image, payload.selfie_image)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app:app", host="0.0.0.0", port=8000)
