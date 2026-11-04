from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sentence_transformers import SentenceTransformer, util

app = FastAPI(title="LeveLearn Essay Grader")

# Mengizinkan Frontend Web dan Flutter Web lokal mengakses service.
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")


class EssayRequest(BaseModel):
    reference: str
    essay: str


@app.get("/health")
async def health():
    return {
        "service": "essay-grader",
        "status": "ok",
    }


@app.post("/evaluate/")
async def evaluate(data: EssayRequest):
    emb1 = model.encode(data.reference, convert_to_tensor=True)
    emb2 = model.encode(data.essay, convert_to_tensor=True)
    similarity = util.pytorch_cos_sim(emb1, emb2).item()

    return {
        "similarity_score": similarity,
    }