import os
import pickle
from pathlib import Path

import numpy as np
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI(title="LeveLearn ML Service")

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = Path(
    os.getenv(
        "GMM_MODEL_PATH",
        str(BASE_DIR / "gmm_model.pkl"),
    )
)

BASE_LABELS = [
    "Achievers",
    "Free Spirits",
    "Players",
    "Disruptors",
]

CLUSTERS = [""] * 4
model = None

if MODEL_PATH.exists():
    with MODEL_PATH.open("rb") as file:
        model = pickle.load(file)

    print("Model GMM loaded successfully.")

    for cluster_id, mean_vector in enumerate(model.means_):
        dominant_index = np.argmax(mean_vector)
        CLUSTERS[cluster_id] = BASE_LABELS[dominant_index]

    print(f"Cluster mapping: {CLUSTERS}")
else:
    print(f"Model GMM tidak ditemukan: {MODEL_PATH}")


class UserFeatures(BaseModel):
    vector: list[float]


@app.get("/health")
async def health():
    return {
        "service": "ml-service",
        "status": "ok" if model is not None else "model-unavailable",
        "model_loaded": model is not None,
    }


@app.post("/predict")
async def predict(data: UserFeatures):
    if model is None:
        raise HTTPException(
            status_code=503,
            detail="Model GMM belum tersedia.",
        )

    feature_vector = np.array(data.vector).reshape(1, -1)
    probabilities = model.predict_proba(feature_vector)[0]
    cluster_id = np.argmax(probabilities)

    return {
        "cluster": CLUSTERS[cluster_id],
        "confidence": float(np.max(probabilities)),
        "all_probabilities": probabilities.tolist(),
    }


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    uvicorn.run(app, host="127.0.0.1", port=port)