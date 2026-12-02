"""ESM-1v zero-shot masked-marginal protein variant scoring worker.

Model outputs are generated only from the actual official ESM checkpoint.
The service uses one reference sequence and validates each WT residue.
No Evo 2 scoring or biological fitness prediction is synthesized here.
"""
from __future__ import annotations

import os
import re
import secrets
from functools import lru_cache
from typing import Literal

from fastapi import FastAPI, Header, HTTPException, Request
from pydantic import BaseModel, Field

AMINO = "ACDEFGHIKLMNPQRSTVWY"
MAX_RESIDUES = 1022
MAX_VARIANTS = 64
MODEL = os.environ.get("ESM_MODEL_NAME", "esm1v_t33_650M_UR90S_1")
SUPPORTED = {f"esm1v_t33_650M_UR90S_{n}" for n in range(1, 6)}
WORKER_SECRET = os.environ.get("ESM_WORKER_SECRET", "")
app = FastAPI(title="RNA BioSolutions ESM-1v Variant Worker", docs_url=None, redoc_url=None)


class ProteinRequest(BaseModel):
    model: Literal["esm1v"] = "esm1v"
    sequence: str = Field(min_length=1, max_length=MAX_RESIDUES + 100)
    variants: list[str] = Field(min_length=1, max_length=MAX_VARIANTS)


def parse_input(sequence: str, variants: list[str]):
    sequence = "".join(sequence.split()).upper()
    if not (1 <= len(sequence) <= MAX_RESIDUES) or any(c not in AMINO for c in sequence):
        raise ValueError("Reference must contain 1–1022 standard amino acid residues.")
    normalized, seen = [], set()
    for variant in variants:
        variant = variant.strip().upper()
        match = re.fullmatch(r"([A-Z])([1-9][0-9]{0,4})([A-Z])", variant)
        if not match:
            raise ValueError(f"Unsupported substitution notation: {variant[:24]}")
        wt, pos, mt = match.group(1), int(match.group(2)), match.group(3)
        if wt not in AMINO or mt not in AMINO or wt == mt:
            raise ValueError(f"Unsupported amino acid substitution: {variant}")
        if pos > len(sequence) or sequence[pos - 1] != wt:
            raise ValueError(f"Reference residue mismatch at {variant}")
        if variant in seen:
            raise ValueError(f"Duplicate variant: {variant}")
        seen.add(variant)
        normalized.append((variant, pos, wt, mt))
    return sequence, normalized


@lru_cache(maxsize=1)
def load_model():
    if MODEL not in SUPPORTED:
        raise RuntimeError("Unapproved ESM model checkpoint")
    import esm
    import torch
    loader = getattr(esm.pretrained, MODEL)
    model, alphabet = loader()
    device = "cuda" if torch.cuda.is_available() else "cpu"
    model = model.to(device).eval()
    return model, alphabet, device


def score_variants(sequence: str, variants: list[str]):
    import torch
    sequence, parsed = parse_input(sequence, variants)
    model, alphabet, device = load_model()
    _, _, tokens = alphabet.get_batch_converter()([("reference", sequence)])
    tokens = tokens.to(device)
    scores = []
    # Cache one model forward pass per unique substituted position.
    grouped = {}
    for name, pos, wt, mt in parsed:
        grouped.setdefault(pos, []).append((name, wt, mt))
    with torch.inference_mode():
        for pos, changes in grouped.items():
            masked = tokens.clone()
            masked[0, pos] = alphabet.mask_idx  # BOS at position 0.
            logits = model(masked)["logits"][0, pos].float()
            log_prob = torch.log_softmax(logits, dim=-1)
            for name, wt, mt in changes:
                wt_index = alphabet.get_idx(wt)
                mt_index = alphabet.get_idx(mt)
                value = float((log_prob[mt_index] - log_prob[wt_index]).cpu())
                scores.append({
                    "variant": name,
                    "score": round(value, 7),
                    "score_type": "masked_marginal_log_probability_difference",
                })
    order = {name: i for i, (name, _, _, _) in enumerate(parsed)}
    scores.sort(key=lambda item: order[item["variant"]])
    return {
        "status": "model_generated",
        "model": "ESM-1v",
        "checkpoint": MODEL,
        "sequence_length": len(sequence),
        "scoring_method": "masked_marginals",
        "score_convention": "log P(mutant | masked WT context) - log P(WT | masked WT context)",
        "variants": scores,
        "limitations": "Scores are not measured fitness, clinical pathogenicity, or validated functional effects.",
    }


@app.get("/health")
def health():
    return {
        "model": "ESM-1v",
        "checkpoint": MODEL,
        "model_loaded": load_model.cache_info().currsize > 0,
        "ready_for_inference": bool(WORKER_SECRET and MODEL in SUPPORTED),
    }


@app.post("/score")
async def score(request: Request, authorization: str | None = Header(default=None)):
    if not WORKER_SECRET or not authorization or not secrets.compare_digest(
        authorization, "Bearer " + WORKER_SECRET
    ):
        raise HTTPException(status_code=401, detail="Unauthorized")
    try:
        body = await request.body()
        if len(body) > 25000:
            raise HTTPException(status_code=413, detail="Payload exceeds size limit.")
        payload = ProteinRequest.model_validate_json(body)
        sequence, variants = parse_input(payload.sequence, payload.variants)
        return score_variants(sequence, [item[0] for item in variants])
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
