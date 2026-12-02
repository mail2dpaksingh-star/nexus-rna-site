# ESM-1v masked-marginal variant scoring

**Implementation committed; inference is NOT deployed or benchmarked.**

This optional backend uses Meta's published ESM-1v checkpoint. Its scoring convention is:

`score = log P(mutant AA | reference with residue i masked) - log P(wild-type AA | reference with residue i masked)`.

For substitutions at the same residue, the forward pass is reused. The worker currently uses **one** ESM-1v checkpoint (`esm1v_t33_650M_UR90S_1` by default), not the five-model ensemble in the paper. Do not describe its outputs as biological fitness values or calibrated pathogenicity.

## To deploy (requires operator authorization)
1. Review model license and weight redistribution conditions for intended scientific/commercial use.
2. Provision adequate GPU or CPU resources, RAM, download permissions, and budget limits. A CPU instance is possible but may be slow for the 650M-parameter model. Do not assume the included minimal Dockerfile has CUDA-enabled PyTorch; install a matching CUDA runtime for a GPU deployment.
3. Build `esm-inference/Dockerfile` and run the worker. Set `ESM_WORKER_SECRET` to a high-entropy secret. Confirm genuine checkpoint download and run a reference test against Meta's example code.
4. In Cloudflare Pages, add `ESM_WORKER_URL`, encrypted `ESM_WORKER_SECRET`, `SUPABASE_URL`, and `SUPABASE_PUBLISHABLE_KEY`.
5. Explicitly set `ESM_INFERENCE_ENABLED=true` and `ESM_ALLOWED_USER_IDS` (comma-separated authorized Supabase Auth user UUIDs) **only after successful testing**.
6. Configure provider-side cost caps, concurrency control, abuse limits, TLS, network restrictions, logs without raw sequences, and alerts before enabling wider access.
7. Validate held-out ProteinGym/DMS datasets with proper experimental controls and report the selected checkpoint and scoring method.

The Cloudflare gateway remains disabled unless these variables exist and the operator explicitly enables it. Public research tools and external-score review work without this service.

Official ESM documentation:
https://github.com/facebookresearch/esm/tree/main/examples/variant-prediction

Current limits: standard amino acids only, 1–1022 residues, up to 64 single substitutions. No indels, no ensemble or epistasis. The worker checks authorization but does not create accounts or persist research sequences.
