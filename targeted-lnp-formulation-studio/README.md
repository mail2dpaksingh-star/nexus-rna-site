# Targeted LNP & Formulation Studio

**Standalone software** — extracted from the RNA BioSolutions Targeted LNP & Formulation Studio module with its original `core.js` calculation engine preserved.

## Run / distribute
This directory is self-contained and contains `index.html`, `core.js`, `ui.js`, `style.css`, `manifest.webmanifest`, `icon.svg`, and `sw.js`. No RNA BioSolutions stylesheet, navigation, Supabase account, or connected Project Hub is needed.

Serve the directory from any static HTTPS hosting service. It currently lives at:
https://nexus-rna-site.pages.dev/targeted-lnp-formulation-studio/index.html

For a fully separate branded domain or GitHub repository, publish *this folder* as a separate Cloudflare Pages project and connect the desired domain. New hosting/project provisioning has **not** been performed.

## Core functionality retained
- Ionizable lipid, phospholipid, sterol, PEG-lipid and optional SORT fractions with molecular weights.
- User-defined RNA mass, total lipid amount, nominal N:P, and aqueous/organic flow split.
- Ligand percentage and targeted-LNP biological assumptions.
- Optional diameter, PDI and encapsulation readouts with review warnings.
- Result component ledger, JSON export, local formulation save/restore and Print/Save PDF.
- PWA app manifest and offline static caching (after at least one successful online load).

## Scientific scope
This is a **research calculation/planning tool**, not a therapeutic formulation optimizer and not a delivery, efficacy, clinical or GMP-release predictor. Calculations depend on user inputs and are subject to experimental verification.

## Privacy and persistence
No inputs are uploaded by this standalone application. Local save/restore uses browser localStorage. Clearing Safari website data or switching devices may erase stored projects; download JSON as backup. Offline use is only available after the service worker installs successfully on HTTPS.

## iPhone installation
Open the software link in Safari, use Share → Add to Home Screen. Installation and offline capabilities depend on the browser and device settings.
