# CellGemma GPU inference integration — deployment status

**Source code prepared; GPU not yet provisioned or validated.** The workbench does NOT claim inference is available until a real GPU worker is deployed and a live signed-in test succeeds.

## Architecture
Website `/tools/cellular-perturbation/index.html`
→ authenticated Cloudflare Pages Function `/api/cellgemma-infer`
→ private GPU FastAPI service `/infer`
→ actual `google/cellgemma-e4b` weights and dataset-specific ExpressionDecoder
→ structured model-generated prediction.

Only two supported reference examples are implemented:
- Tahoe public control sample + small-molecule name, valid SMILES, concentration in µM.
- K562 public control sample + known gene knockdown from `kg_sentences.json`.

No custom patient/proprietary inputs; no arbitrary decoder routing. Outputs are hypotheses for preclinical research only.

## Required deployment
1. Provision a CUDA-capable GPU instance (~18 GB VRAM or more for BF16; provision sufficient system RAM and storage for model checkpoint downloads). GPU service may incur costs; choose and approve provider pricing before provisioning.
2. Use `cellgemma-gpu/Dockerfile` and `requirements.txt` to build a GPU-capable runtime. **The base Docker image requires GPU container runtime and compatible PyTorch/CUDA dependencies**; validate CUDA driver and image compatibility. A CPU-only hosted instance cannot run model inference.
3. Create a high-entropy secret `CELLGEMMA_WORKER_SECRET` on the GPU service; configure the **same** value as a Cloudflare encrypted secret `CELLGEMMA_GPU_SECRET`.
4. Pin `CELLGEMMA_MODEL_REVISION` to a reviewed Hugging Face commit hash before production. Default `main` is for evaluation only. Verify model, decoder, tokenizer, and dataset files correspond to this revision.
5. Restrict GPU service ingress to the Cloudflare gateway when possible; rate-limit requests at Cloudflare and cap concurrent GPU jobs. Avoid public cost exposure. Worker bearer authentication is necessary but not a substitute for network restrictions.
6. Set Cloudflare Pages production variables/secrets:
   - `CELLGEMMA_GPU_URL`: public HTTPS origin of the protected GPU service (e.g. `https://gpu-host.example`)
   - `CELLGEMMA_GPU_SECRET`: encrypted bearer secret
   - `SUPABASE_URL`: `https://veirjzgdllnipvwbffmf.supabase.co`
   - `SUPABASE_PUBLISHABLE_KEY`: the project's public Supabase publishable key (NOT a service-role key)
   - `CELLGEMMA_INFERENCE_ENABLED`: explicitly set `true` only after testing and enabling billing/rate limits
   - `CELLGEMMA_ALLOWED_USER_IDS`: comma-separated Supabase Auth user UUIDs authorized for limited GPU research testing
7. Deploy Cloudflare Pages Functions and confirm `GET /api/cellgemma-infer` reports `available: true`. This only confirms operator activation and configuration, not model readiness.
8. Test a real signed-in allowlisted user with a drug example and a gene-knockdown example; verify model provenance, decoder match, nonnegative reconstructed expression, and error handling. Independently benchmark against held-out measured data before announcing a research-grade production release.
9. Enable Cloudflare WAF/rate limiting, monitoring, budget alerts, and cancellation/timeouts for computational workloads. No database is configured to persist inference inputs or predictions.

## Scientific implementation details
Based on https://gemma.ai/models/cellgemma/inference/ and
https://huggingface.co/google/cellgemma-e4b .

The model uses a fixed prompt preamble, a ranked top-1,000 control-cell gene sentence, mean-shift gene baseline, and the Gemma 4 turn framing. Stage 1 generates residual ranked +/- gene tokens. Stage 2 reconstructs expression using the matched pretrained decoder. The numeric difference reported by this worker is `predicted_post_expression - control_expression` in dataset-transformed expression units. This **must not be mislabeled as log2 fold change** unless independently established under a compatible preprocessing method.

Default `CELLGEMMA_MAX_NEW_TOKENS=512` limits operating cost but yields a potentially incomplete ranked output; official benchmark reproduction may require 8192. Report this setting with results. Quantized 4-bit inference is not accuracy-validated by the official docs.

## Known constraints
- No GPU provider or Cloudflare deployment-secret management connector is attached, so the model is NOT deployed.
- Minimal backend has not undergone full integration/load/security testing; production readiness remains pending.
- Large single-GPU requests can exceed synchronous Cloudflare gateway response limits; if needed, implement durable queued jobs and retrieval rather than extending request timeouts.
- The workbench's separate external-evidence review accepts ranked gene signs or numeric log2FC supplied by the user. CellGemma residual signs are **relative to the mean shift**, not necessarily the overall measured expression direction. Do not calculate raw-treated-vs-control concordance against residual signs without converting to an equivalent baseline.
