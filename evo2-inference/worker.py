"""Evo 2 DNA SNV likelihood contrast worker — gated, not deployed.

Uses the Arc Institute Evo2 7B reference model and official scoring functions.
No promoter activity, enhancer activity or actual cellular fitness is inferred.
"""
from __future__ import annotations

import os
import re
import secrets
from functools import lru_cache
from typing import Literal
from fastapi import FastAPI, Header, HTTPException, Request
from pydantic import BaseModel, Field

SECRET = os.environ.get("EVO2_WORKER_SECRET", "")
CHECKPOINT = os.environ.get("EVO2_CHECKPOINT", "evo2_7b")
VALID_MODELS = {"evo2_7b", "evo2_7b_base"}
app = FastAPI(title="RNA BioSolutions Evo 2 DNA Variant Worker", docs_url=None, redoc_url=None)


class DNARequest(BaseModel):
    model: Literal["evo2"] = "evo2"
    sequence: str = Field(min_length=1, max_length=8200)
    variants: list[str] = Field(min_length=1, max_length=16)


def validate(sequence, variants):
    sequence = "".join(sequence.split()).upper()
    if not (16 <= len(sequence) <= 8192) or re.fullmatch(r"[ACGT]+", sequence) is None:
        raise ValueError("A reference DNA context of 16–8192 A/C/G/T bases is required.")
    seen, checked = set(), []
    for variant in variants:
        variant = variant.strip().upper()
        m = re.fullmatch(r"([ACGT])([1-9][0-9]{0,4})([ACGT])", variant)
        if not m:
            raise ValueError("Only single-nucleotide substitutions in A12G notation are supported.")
        ref, pos, alt = m[1], int(m[2]), m[3]
        if pos > len(sequence) or sequence[pos - 1] != ref or ref == alt:
            raise ValueError("Reference allele mismatch or identical allele.")
        if variant in seen:
            raise ValueError("Duplicate variant.")
        seen.add(variant)
        checked.append((variant, pos, alt))
    return sequence, checked


@lru_cache(maxsize=1)
def get_model():
    import torch
    from evo2 import Evo2
    if CHECKPOINT not in VALID_MODELS:
        raise RuntimeError("Unsupported Evo 2 checkpoint")
    if not torch.cuda.is_available():
        raise RuntimeError("Evo 2 7B scoring requires a supported CUDA GPU")
    return Evo2(CHECKPOINT)


def predict(sequence, variants):
    from evo2.scoring import score_sequences_rc
    sequence, checked = validate(sequence, variants)
    model = get_model()
    variants_seq = [sequence[:pos-1] + alt + sequence[pos:] for _, pos, alt in checked]
    # The official score_sequences_rc takes an average of forward and reverse
    # complement log-likelihoods; sum reduction keeps equal-length comparisons.
    scores = score_sequences_rc(
        [sequence] + variants_seq, model.model, model.tokenizer,
        batch_size=1, reduce_method="sum", prepend_bos=True, device="cuda:0"
    )
    if len(scores) != len(checked) + 1:
        raise RuntimeError("Evo 2 returned incomplete sequence scores")
    reference_score = float(scores[0])
    if not all(__import__("math").isfinite(float(x)) for x in scores):
        raise RuntimeError("Evo 2 returned a nonfinite score")
    return {
        "status": "model_generated",
        "model": "Evo 2",
        "checkpoint": CHECKPOINT,
        "scoring_method": "sum_log_likelihood_delta_forward_reverse_average",
        "context_length": len(sequence),
        "score_convention": "averaged log P(alternate DNA) minus averaged log P(reference DNA); same length",
        "variants": [
            {"variant": variant, "score": round(float(score) - reference_score, 7)}
            for (variant, _, _), score in zip(checked, scores[1:])
        ],
        "limitations": "DNA sequence likelihood contrast, not experimentally verified gene regulation, biological fitness, or clinical variant pathogenicity.",
    }


@app.get("/health")
def health():
    return {"model": "Evo 2", "checkpoint": CHECKPOINT,
            "model_loaded": get_model.cache_info().currsize > 0,
            "configured": bool(SECRET and CHECKPOINT in VALID_MODELS)}


@app.post("/score")
async def score(request: Request, authorization: str | None = Header(default=None)):
    if not SECRET or not authorization or not secrets.compare_digest(
        authorization, "Bearer " + SECRET
    ):
        raise HTTPException(status_code=401, detail="Unauthorized")
    body = await request.body()
    if len(body) > 12000:
        raise HTTPException(status_code=413, detail="Request too large.")
    try:
        data = DNARequest.model_validate_json(body)
        sequence, checked = validate(data.sequence, data.variants)
        return predict(sequence, [item[0] for item in checked])
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
