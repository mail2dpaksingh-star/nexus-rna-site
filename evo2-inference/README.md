# Evo 2 DNA single-nucleotide variant scoring

**Source prepared; NOT deployed and NOT benchmarked.** This service uses the official Evo 2 7B implementation with a supported CUDA GPU and computes the difference between alternate/reference sequence log-likelihoods for the **same-length** DNA context. The forward and reverse-complement scores are averaged using Arc Institute's documented `score_sequences_rc` function.

This is a DNA language-model likelihood score. It is *not* promoter activity, enhancer activity, splicing efficiency, fitness, clinical pathogenicity or causal gene regulation.

## Supported input
- Only DNA sequences 16–8192 bases of A/C/G/T.
- 1–16 reference-validated SNVs, A12G notation relative to the submitted forward-oriented DNA window.
- Required scientific metadata in the website evidence form: assembly accession, strand, genomic window position and sequence provenance. The model does not resolve genome build or coordinates automatically.
- Operator-selected checkpoint (`evo2_7b` or `evo2_7b_base`); benchmark separately before switching models.
- No indels, structural variants, automatically scored genome-wide variants, or human clinical interpretation.

## Deployment work remaining
1. Approve GPU cost and host the official 7B model with compatible CUDA, Flash Attention and Evo 2/Vortex dependencies. Follow Arc Institute's pinned-version installation guidance.
2. Deploy the FastAPI worker with a strong `EVO2_WORKER_SECRET` and HTTPS/private ingress.
3. Configure Cloudflare Pages `EVO2_WORKER_URL`, encrypted `EVO2_WORKER_SECRET`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`.
4. **After actual inference verification**, explicitly set `EVO2_INFERENCE_ENABLED=true` and comma-separated `EVO2_ALLOWED_USER_IDS` for a tiny authorized group. Add WAF/rate controls and GPU spend limits.
5. Test official BRCA1 variant-prediction examples, strand consistency, correct reference alleles and held-out functional datasets. Confirm source model and checkpoint/revision, and validate numeric stability before allowing usage.
6. Do not send confidential/patient-level DNA to unapproved external inference endpoints.

Official references:
https://github.com/ArcInstitute/evo2
https://github.com/ArcInstitute/evo2/blob/main/evo2/scoring.py
https://github.com/ArcInstitute/evo2/blob/main/notebooks/brca1/brca1_zero_shot_vep.ipynb
