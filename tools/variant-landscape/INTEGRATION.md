# ESM / Evo 2 Variant Effect & Fitness Landscape Intelligence

**Deployment status:** Browser-only research evidence workbench has been integrated with existing RNA BioSolutions protein, DNA, AI development and Project Hub tools. There is **no live ESM or Evo 2 inference service**. Scores are accepted only as externally supplied model outputs; users may add experimental measurements for comparisons.

## Correct scientific placement
- ESM-1v / ESM-2: tools/construct-studio/rna-protein.html → tools/variant-landscape/index.html
- Evo 2: tools/seqfold/advanced.html → tools/variant-landscape/index.html
- Both: services/ai-drug-development.html, tools/service-tools.html, tools/index.html
- Project Hub: module `variantLandscape` (browser-local; manual cloud backup via the existing workspace)

## Model-specific semantics
**ESM protein variant scoring:** Use the published ESM-1v masked-marginal approach for specified WT and mutant amino acids with the selected original model weights. For an explicit reference residue at position i, typical zero-shot score is `log P(mutant residue | WT with position i masked) - log P(WT residue | WT with position i masked)`. The model and checkpoint must be recorded. This is not experimentally measured protein fitness. Multi-mutation and epistasis effects require their own validated procedure.

**Evo 2 genomic DNA scoring:** Use documented Evo 2 reference-vs-alternate sequence likelihood differences under appropriate context, tokenization, and model checkpoint. Regulatory-sequence hypotheses require assembly version, coordinate normalization, strand orientation, reverse-complement/strand consistency, context window, and independent annotation. A likelihood difference is not a measured expression effect.

**Fitness landscape:** Plot imported scores for verified variants, and distinguish zero-shot model scores from empirically measured selection/functional fitness. Use calibration and rank correlation against held-out DMS or functional-assay data when the evaluation protocol warrants it. No conversion to clinical pathogenicity or actual biological fitness without empirical support.

**Regulations:** The website distinguishes genomic *regulation* (promoters, enhancers, splice sites, UTRs and other noncoding elements) from clinical/regulatory *compliance* (FDA/CLIA/HIPAA etc). Model scoring does not establish compliance.

## Future actual inference interface
1. Separate GPU service with pinned official code/weight revisions and approved model licenses.
2. Signed-in Supabase identity, Cloudflare server-side authentication, strict request size/rate/compute budgets; no public shared GPU secret.
3. API returns model ID/checkpoint, variant, reference accession, scoring method, direction semantics, context window and score; no fabricated confidence intervals.
4. Validate reference residues/alleles, genome coordinates, orientation and variant normalization before model execution.
5. Maintain model-specific output types; forbid directly combining ESM and Evo 2 raw scores as one fitness scale.
6. Benchmark against ProteinGym/DMS and independent genomic variant effect benchmarks, including noncoding reporter assays and genomic context controls; use held-out variants and document limitations.
7. Include privacy safeguards and consent for third-party sequence uploads, particularly proprietary and human genomic data.
8. Configure live model availability only after deployment, reproducibility testing and owner approval of any GPU billing.

Sources:
- https://github.com/facebookresearch/esm
- https://github.com/facebookresearch/esm/tree/main/examples/variant-prediction
- https://github.com/arcinstitute/evo2
- https://arcinstitute.org/tools/evo
- https://doi.org/10.1038/s41586-026-10176-5
