"""
Guardian AI - ML helpers.

Two real (not mocked) detection demos:
  1. Weapon-relevant object detection in images, via stock YOLOv8n (COCO classes).
  2. Voice-distress detection in audio, via OpenAI Whisper transcription + keyword match.

Known limitation (by design, not a bug):
  Stock YOLOv8n is trained on the 80 COCO classes, which do NOT include
  "gun"/"pistol", "fire", or "smoke". COCO DOES include "knife" and
  "scissors". So this demo honestly runs full object detection and reports
  everything it finds, while separately flagging which detected labels are
  weapon-relevant per WEAPON_CLASSES below. If/when a custom-trained weapon
  model is swapped in, extend WEAPON_CLASSES (and swap the model file) to
  broaden coverage - no other code should need to change.
"""

from typing import Optional

# Classes (from COCO's 80 classes) that are considered weapon-relevant.
# Extend this set if a custom-trained model adds classes like "gun"/"pistol".
WEAPON_CLASSES = {"knife", "scissors"}

# Keywords/phrases that indicate voice distress, matched against the
# lowercased Whisper transcript.
DISTRESS_KEYWORDS = ["help", "save me", "stop", "guardian help", "help me", "please help"]

# Cosine-similarity cutoff for the informational "match" flag returned by
# run_face_verification. The Node backend (policeVerificationController.js)
# makes the actual accept/reject decision from the raw `score` it gets back,
# not this flag - see that file for the calibrated threshold actually enforced.
FACE_MATCH_THRESHOLD = 0.6

# Module-level caches so model weights are loaded lazily, once, on first use.
_yolo_model = None
_whisper_model = None
_embedding_model = None
_mtcnn = None
_face_embedder = None


def get_yolo_model():
    """Lazily load (and cache) the YOLOv8-nano model.

    Weights (yolov8n.pt) are auto-downloaded by ultralytics on first use
    if not already present locally - no hardcoded path needed.
    """
    global _yolo_model
    if _yolo_model is None:
        from ultralytics import YOLO

        _yolo_model = YOLO("yolov8n.pt")
    return _yolo_model


def get_whisper_model():
    """Lazily load (and cache) the Whisper "tiny" model.

    Weights are auto-downloaded by openai-whisper on first use if not
    already present locally - no hardcoded path needed.
    """
    global _whisper_model
    if _whisper_model is None:
        import whisper

        _whisper_model = whisper.load_model("tiny")
    return _whisper_model


def get_embedding_model():
    """Lazily load (and cache) the MiniLM sentence-embedding model.

    Weights are auto-downloaded by sentence-transformers on first use if not
    already present locally - no hardcoded path needed.
    """
    global _embedding_model
    if _embedding_model is None:
        from sentence_transformers import SentenceTransformer

        _embedding_model = SentenceTransformer("all-MiniLM-L6-v2")
    return _embedding_model


def run_text_similarity(text: str, candidates: list) -> dict:
    """Compare `text` against each of `candidates` using sentence-embedding
    cosine similarity, for crime-report duplicate detection.

    Returns:
        {
            "scores": [float, ...],   # one per candidate, same order as input
            "bestIndex": int,          # index of the highest-scoring candidate, -1 if candidates is empty
            "bestScore": float,        # 0.0 if candidates is empty
        }
    """
    from sentence_transformers import util

    if not candidates:
        return {"scores": [], "bestIndex": -1, "bestScore": 0.0}

    model = get_embedding_model()
    text_embedding = model.encode(text, convert_to_tensor=True)
    candidate_embeddings = model.encode(candidates, convert_to_tensor=True)

    scores = util.cos_sim(text_embedding, candidate_embeddings)[0].tolist()
    best_index = max(range(len(scores)), key=lambda i: scores[i])

    return {
        "scores": scores,
        "bestIndex": best_index,
        "bestScore": scores[best_index],
    }


def get_face_models():
    """Lazily load (and cache) the MTCNN face detector and the
    InceptionResnetV1 face-embedding model (both facenet-pytorch,
    pretrained on VGGFace2).

    Weights are auto-downloaded on first use if not already present locally.
    """
    global _mtcnn, _face_embedder
    if _mtcnn is None or _face_embedder is None:
        from facenet_pytorch import MTCNN, InceptionResnetV1

        _mtcnn = MTCNN(image_size=160, margin=0)
        _face_embedder = InceptionResnetV1(pretrained="vggface2").eval()
    return _mtcnn, _face_embedder


def _decode_base64_image(data_url: str):
    import base64
    import io

    from PIL import Image

    if "," in data_url:
        data_url = data_url.split(",", 1)[1]
    image_bytes = base64.b64decode(data_url)
    return Image.open(io.BytesIO(image_bytes)).convert("RGB")


def run_face_verification(id_card_image_b64: str, selfie_image_b64: str) -> dict:
    """Compare the face in a police ID card photo against a live selfie
    (Feature 3 of the Police Identity Verification System).

    Returns:
        {
            "match": bool,          # informational only, see FACE_MATCH_THRESHOLD above
            "score": float,         # cosine similarity, 0.0 if no face was detected
            "error": str | None,    # "no_face_detected" if either image has no detectable face
        }
    """
    import torch

    mtcnn, embedder = get_face_models()

    id_face = mtcnn(_decode_base64_image(id_card_image_b64))
    selfie_face = mtcnn(_decode_base64_image(selfie_image_b64))

    if id_face is None or selfie_face is None:
        return {"match": False, "score": 0.0, "error": "no_face_detected"}

    with torch.no_grad():
        embeddings = embedder(torch.stack([id_face, selfie_face]))

    score = torch.nn.functional.cosine_similarity(embeddings[0:1], embeddings[1:2]).item()

    return {"match": score >= FACE_MATCH_THRESHOLD, "score": score, "error": None}


def run_weapon_detection(image_bytes: bytes) -> dict:
    """Run YOLOv8n object detection on an image and flag weapon-relevant labels.

    Returns:
        {
            "detections": [{"label": str, "confidence": float, "box": [x1, y1, x2, y2]}, ...],
            "weapon_detected": bool,
            "weapon_labels": [str, ...],
        }
    """
    import io

    from PIL import Image

    model = get_yolo_model()
    image = Image.open(io.BytesIO(image_bytes)).convert("RGB")

    results = model(image)
    result = results[0]

    detections = []
    for box in result.boxes:
        label = result.names[int(box.cls[0])]
        confidence = float(box.conf[0])
        x1, y1, x2, y2 = [float(v) for v in box.xyxy[0].tolist()]
        detections.append(
            {
                "label": label,
                "confidence": confidence,
                "box": [x1, y1, x2, y2],
            }
        )

    weapon_labels = sorted({d["label"] for d in detections if d["label"] in WEAPON_CLASSES})

    return {
        "detections": detections,
        "weapon_detected": len(weapon_labels) > 0,
        "weapon_labels": weapon_labels,
    }


def run_voice_distress(audio_file_path: str, trigger_phrase: Optional[str] = None) -> dict:
    """Transcribe audio with Whisper and check the transcript for distress keywords.

    trigger_phrase, if given, is a citizen's own registered SOS phrase (e.g. set
    in their profile) and is checked first, ahead of the generic DISTRESS_KEYWORDS,
    so a personalized phrase always takes priority over the defaults.

    Returns:
        {
            "transcript": str,
            "distress_detected": bool,
            "matched_keyword": str | None,
        }
    """
    model = get_whisper_model()
    result = model.transcribe(audio_file_path)
    transcript = result.get("text", "").strip()
    transcript_lower = transcript.lower()

    matched_keyword: Optional[str] = None

    if trigger_phrase and trigger_phrase.strip().lower() in transcript_lower:
        matched_keyword = trigger_phrase.strip()
    else:
        for keyword in DISTRESS_KEYWORDS:
            if keyword in transcript_lower:
                matched_keyword = keyword
                break

    return {
        "transcript": transcript,
        "distress_detected": matched_keyword is not None,
        "matched_keyword": matched_keyword,
    }
