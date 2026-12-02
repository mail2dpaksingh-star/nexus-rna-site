"""CellGemma two-stage inference service based on Google's documented reference pipeline.

This code is not a conversational chatbot. It uses actual model weights and
dataset-matched pretrained ExpressionDecoders. Restricted to public sample cells.
Requires GPU, external model downloads, and independent validation before release.
"""
import json
import os
import re
import secrets
from functools import lru_cache
from typing import Literal

import numpy as np
import safetensors.torch
import torch
from fastapi import FastAPI, Header, HTTPException, Request
from pydantic import BaseModel, Field
from torch import nn
from huggingface_hub import hf_hub_download
from transformers import AutoModelForCausalLM, AutoTokenizer

MODEL_ID = "google/cellgemma-e4b"
INSTRUCTION = (
    "Examine how the single-cell sample, captured in 'Source:', responds"
    " transcriptionally to the perturbation under the stated experimental"
    " conditions. You are given the dataset-wide average prediction in 'Mean"
    " Global prediction:' and you need to predict the residual from that mean"
    " to the true final expression."
)
MEAN_GLOBAL_TASK = [0.0] * 7 + [1.0]
API_SECRET = os.environ.get("CELLGEMMA_WORKER_SECRET", "")
REVISION = os.environ.get("CELLGEMMA_MODEL_REVISION", "main")
MAX_OUTPUT = int(os.environ.get("CELLGEMMA_MAX_NEW_TOKENS", "512"))
app = FastAPI(title="RNA BioSolutions CellGemma GPU Worker", docs_url=None, redoc_url=None)


class RequestBody(BaseModel):
    task: Literal["drug", "knockdown"]
    dataset: Literal["tahoe", "k562"]
    cell_index: int = Field(default=0, ge=0, le=100)
    drug_name: str | None = Field(default=None, max_length=100)
    smiles: str | None = Field(default=None, max_length=500)
    concentration_um: float | None = Field(default=None, gt=0, le=10000)
    target_gene: str | None = Field(default=None, max_length=30)


class ExpressionDecoder(nn.Module):
    def __init__(self, input_dim, hidden_dims, max_exp_arg=88.0):
        super().__init__()
        self.max_exp_arg = max_exp_arg
        layers = [nn.BatchNorm1d(input_dim + 1)]
        d = input_dim + 1
        for h in hidden_dims:
            layers += [nn.Linear(d, h), nn.ReLU()]
            d = h
        self.mlp = nn.Sequential(*layers, nn.Linear(d, 1))

    def forward(self, features, control_expression):
        eps, ctrl = 1e-6, control_expression.view(-1, 1)
        x = self.mlp(torch.cat([features, ctrl], dim=1))
        ctrl_safe = ctrl - torch.where(x >= 0, eps, -eps)
        exp_term = (x / ctrl_safe).clamp(max=self.max_exp_arg)
        neg_delta = ctrl_safe * (torch.exp(exp_term) - 1.0)
        return torch.where(x > 0, x, neg_delta) + eps


@lru_cache(maxsize=1)
def weights():
    if not torch.cuda.is_available():
        raise RuntimeError("CUDA GPU is required; no CPU fallback is configured")
    tokenizer = AutoTokenizer.from_pretrained(MODEL_ID, revision=REVISION)
    model = AutoModelForCausalLM.from_pretrained(
        MODEL_ID, revision=REVISION, device_map="auto", dtype=torch.bfloat16
    ).eval()
    return tokenizer, model


def hf_json(name):
    with open(hf_hub_download(MODEL_ID, name, revision=REVISION), encoding="utf-8") as handle:
        return json.load(handle)


@lru_cache(maxsize=2)
def resources(dataset):
    cfg = hf_json(f"decoders/{dataset}/config.json")
    decoder = ExpressionDecoder(cfg["input_dim"], cfg["hidden_dims"])
    state = safetensors.torch.load_file(hf_hub_download(
        MODEL_ID, f"decoders/{dataset}/model.safetensors", revision=REVISION
    ))
    decoder.load_state_dict(state, strict=True)
    decoder.eval()
    deltas = {g.upper(): float(v) for g, v in hf_json(f"decoders/{dataset}/mean_delta_global.json").items()}
    cells = hf_json("controls_sample.json")[dataset]
    return decoder, deltas, cells


@lru_cache(maxsize=1)
def knowledge():
    return hf_json("kg_sentences.json")


def top_sentence(values, genes):
    order = np.argsort(values)[::-1]
    return " ".join([genes[i] for i in order if values[i] > 0][:1000])


def predict(body):
    if body.task == "drug":
        if body.dataset != "tahoe":
            raise ValueError("Drug quickstart requires the Tahoe sample and decoder")
        if not body.drug_name or not body.smiles or body.concentration_um is None:
            raise ValueError("Drug name, SMILES and concentration in µM are required")
        if not re.fullmatch(r"[A-Za-z0-9._ +/()\\=\\[\\]#@:%,-]{1,500}", body.smiles):
            raise ValueError("Invalid SMILES format")
        details = (f"Drug name: {body.drug_name}\n"
                   f"Drug SMILES: {body.smiles}\n"
                   f"Concentration: {body.concentration_um} uM")
    else:
        if body.dataset != "k562":
            raise ValueError("Gene knockdown quickstart requires the K562 sample and decoder")
        gene = (body.target_gene or "").upper()
        kg = knowledge()
        if not re.fullmatch(r"[A-Z0-9-]{1,30}", gene) or gene not in kg:
            raise ValueError("Target gene is absent from the supported knowledge graph")
        details = "Gene knockdown: " + kg[gene].strip()

    decoder, mean, cells = resources(body.dataset)
    genes = [g.upper() for g in cells["genes"]]
    if body.cell_index >= len(cells["cells"]):
        raise ValueError("Control cell index is unavailable")
    control = np.array(cells["cells"][body.cell_index]["expression"], dtype=np.float32)
    if len(control) != len(genes):
        raise RuntimeError("Model control cell dimensions are inconsistent")
    baseline = np.maximum(0., control + np.array([mean[g] for g in genes], dtype=np.float32))
    prompt = (f"{INSTRUCTION}\n\n{details}\n\n"
              f"Source: {top_sentence(control, genes)}\n\n"
              f"Mean Global prediction: {top_sentence(baseline, genes)}\nTarget: ")

    tokenizer, model = weights()
    # Official Gemma 4 turn framing; do not add chat instructions.
    tokenized = tokenizer(
        f"<bos><|turn>user\n{prompt}<turn|>\n<|turn>model\n",
        return_tensors="pt", add_special_tokens=False
    ).to(model.device)
    with torch.inference_mode():
        generated = model.generate(
            **tokenized, max_new_tokens=MAX_OUTPUT, do_sample=True,
            temperature=0.7, pad_token_id=tokenizer.pad_token_id,
            eos_token_id=[tokenizer.eos_token_id, tokenizer.convert_tokens_to_ids("<turn|>")],
        )
    raw = tokenizer.decode(
        generated[0, tokenized["input_ids"].shape[1]:], skip_special_tokens=True
    ).strip()
    known = {gene: i for i, gene in enumerate(genes)}
    up, down, seen = [], [], set()
    for token in raw.split():
        if not re.fullmatch(r"[+-][A-Za-z0-9._-]{1,40}", token):
            continue
        gene = token[1:].upper()
        if gene in known and gene not in seen:
            (up if token[0] == "+" else down).append(gene)
            seen.add(gene)
    residual = np.zeros_like(baseline)
    if up or down:
        features, baseline_vals, indices = [], [], []
        for direction, selected in ((1.0, up), (0.0, down)):
            for rank, gene in enumerate(selected):
                idx = known[gene]
                features.append([direction, float(rank), float(len(up)), float(len(down))] + MEAN_GLOBAL_TASK)
                baseline_vals.append(float(baseline[idx]))
                indices.append(idx)
        with torch.inference_mode():
            delta = decoder(
                torch.tensor(features, dtype=torch.float32),
                torch.tensor(baseline_vals, dtype=torch.float32),
            ).cpu().numpy().ravel()
        residual[indices] = delta
    post = baseline + residual
    # Google's example labels post-control as LFC; preserve original preprocessing.
    changes = post - control
    rank_tokens = ["+" + g for g in up] + ["-" + g for g in down]
    return {
        "status": "model_generated",
        "model": MODEL_ID,
        "model_revision": REVISION,
        "dataset": body.dataset,
        "control_cell_index": body.cell_index,
        "task": body.task,
        "ranked_residual_genes": rank_tokens,
        "numeric_gene_changes": [
            {"gene": gene, "change": round(float(changes[i]), 6)}
            for i, gene in enumerate(genes) if np.isfinite(changes[i])
        ],
        "numeric_value_type": "post_expression_minus_control_expression",
        "decoder": body.dataset,
        "num_generated_tokens": int(generated.shape[1] - tokenized["input_ids"].shape[1]),
        "limitations": "Research predictions; not clinical evidence. Decoder matched to the selected sample dataset.",
    }


@app.get("/health")
def health():
    return {"service": "cellgemma", "gpu_available": torch.cuda.is_available(),
            "model_loaded": weights.cache_info().currsize > 0}


@app.post("/infer")
async def infer(request: Request, authorization: str | None = Header(default=None)):
    if not API_SECRET or not authorization or not secrets.compare_digest(
        authorization, "Bearer " + API_SECRET
    ):
        raise HTTPException(status_code=401, detail="Unauthorized")
    if int(request.headers.get("content-length", "0")) > 4000:
        raise HTTPException(status_code=413, detail="Payload too large")
    try:
        body = await request.body()
        if len(body) > 4000:
            raise HTTPException(status_code=413, detail="Payload too large")
        parsed = RequestBody.model_validate_json(body)
        return predict(parsed)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
