# RNA BioSolutions — competitive content and clarity audit
**Date:** December 15, 2026
**Scope:** Public RNA BioSolutions homepage, research tools directory, four service-category pages, and scientific-services inquiry page. Competitive review is based on publicly displayed competitor pages, not confidential offerings or measured customer outcomes.

## Four comparable organizations and lessons
1. **TriLink BioTechnologies** — https://www.trilinkbiotech.com/mrna-cdmo-services and https://www.trilinkbiotech.com/mrnabuilder-tool
   - Website strength: makes the discovery-to-manufacturing workflow visible and groups services by stage (design, GMP, OEM, analytics).
   - Lesson: show the visitor's starting research question, the next step, and the deliverable rather than relying on broad claims such as “integrated solutions.”
2. **GenScript** — https://www.genscript.com/en-US/services/ivt-rna
   - Website strength: clearly separates RNA modalities (mRNA/circRNA/saRNA), LNP offerings and specific service options.
   - Lesson: distinguish modalities and research tools by input and practical function. Avoid treating sequence design as equivalent to an experimental RNA product.
3. **Aldevron** — https://www.aldevron.com/custom-manufacturing/rna
   - Website strength: identifiable stage-by-stage RNA workflow from DNA template through RNA manufacturing, analytics, LNP and fill-finish with explicit quality grades.
   - Lesson: define the research outputs and scope boundaries; avoid implying that browser tools confer GMP capability or clinical quality.
4. **FUJIFILM Pharma** — https://www.fujifilmpharma.com/lipid-nanoparticles/
   - Website strength: concrete LNP formulation, scale-up, lipid library and manufacturing capabilities with illustrative process detail.
   - Lesson: show the inputs and calculations behind formulation decisions, plus experimental readouts and QC; do not imply that a lipid composition is biologically optimized from N:P alone.

## Initial RNA BioSolutions content issues
- Homepage emphasized broad research capabilities more than what a researcher can actually do next.
- Service cards did not specify concrete expected outputs.
- All four service pages had generic interchangeable introductory language.
- Browser-executable calculations, user-imported evidence review, and future GPU-based ESM/Evo 2/CellGemma inference were mixed without a unified explanation.
- Research directory still carried “NEXUS Home” and “All NEXUS research tools” wording, inconsistent with the RNA BioSolutions name.
- Services inquiry page overused NEXUS branding and did not sufficiently distinguish indicative consulting quotes and email-service dependency.
- Service pages included duplicate theme stylesheet link and body class.

## Changes implemented in repository
- **index.html**: clearer audience/goal-oriented hero, clear tools/consultation navigation, “research question → inputs → outputs” three-step guide, better service-card copy and honest model availability statement.
- **assets/rna-biosolutions-home.css**: responsive, readable styling for the updated navigation choices and platform workflow guide.
- **services/molecular-genomic.html**, **services/rna-design.html**, **services/ai-drug-development.html**, **services/delivery-therapeutic.html**: unique goal-oriented introductions, “What to bring”, “What you receive” sections, evidence limitations and normalized theme includes.
- **assets/nexus-services-portfolio.css**: consistent layout for input/output descriptions and scope notes.
- **tools/index.html**: consistent brand, short explanations of calculation vs evidence-review vs GPU inference, and output-oriented descriptions of key workbenches.
- **services.html**: clarify research availability, indicative pricing, no automatic wet-lab or GMP service, and inquiry-email configuration.

## Output-quality standards for future modules
For each scientifically actionable tool, document:
1. **Input** — accepted sequence types, assay types, units, expected formats and any examples.
2. **Method** — formula, algorithm, assumptions, reference/version and supported scientific context.
3. **Output** — specific computed fields or exports, plus interpretation limits.
4. **Validation** — minimum experimental dataset, controls, QC checks, rejection of unsupported inputs and real benchmark results where available.
5. **Availability** — local browser calculation vs external model inference vs licensed manufacturing/consulting. Never claim an externally hosted model runs when the backend is disabled.
6. **Provenance** — model/parameter version, timestamps, input source and whether a result is measured, predicted or manually imported.
7. **Data handling** — clear browser-local vs remote upload/storage statements and privacy safeguards.

## Important remaining technical verification
The edits are source-level content and interface changes. They are **not** an end-to-end validation of every research tool, deployed Cloudflare build, Supabase login, third-party link, or assay algorithm. A mobile-device visual check and Cloudflare deploy confirmation are still recommended. Do not claim clinical performance, GMP compliance, customer validation or biological improvement based only on editorial comparison.

## Original competitor sources
- TriLink: https://www.trilinkbiotech.com/mrna-cdmo-services
- GenScript: https://www.genscript.com/en-US/services/ivt-rna
- Aldevron: https://www.aldevron.com/custom-manufacturing/rna
- FUJIFILM: https://www.fujifilmpharma.com/lipid-nanoparticles/
