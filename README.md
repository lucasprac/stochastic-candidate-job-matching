# Talento & Consenso — Stochastic Candidate–Job Matching

[![Live Demo](https://img.shields.io/badge/demo-GitHub%20Pages-2d5bff?style=flat-square)](https://lucasprac.github.io/stochastic-candidate-job-matching/)
[![License: MIT](https://img.shields.io/badge/License-MIT-3f7a3a?style=flat-square)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?style=flat-square)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-149eca?style=flat-square)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-7-646cff?style=flat-square)](https://vite.dev/)

An interactive decision-support studio for multi-evaluator candidate–job matching built on **evidential belief distributions**, **explicit missing-evidence (ignorance) modeling**, and **Monte Carlo stochastic consensus analysis**.

**[Open Live Interactive Demo on GitHub Pages →](https://lucasprac.github.io/stochastic-candidate-job-matching/)**

---

## Overview

Traditional hiring scorecards average evaluator ratings into a single number, hiding two critical sources of hiring risk:

1. **Missing evidence** — a candidate whose dossier lacks evidence on a criterion is silently conflated with a candidate who performed poorly.
2. **Panel disagreement** — two evaluators strongly disagreeing produce the same average as two evaluators mildly agreeing.

**Talento & Consenso** models each evaluator's assessment as a belief distribution over rubric grades plus an explicit ignorance mass (`NOUL` / missing evidence), aggregates them using evidential reasoning, and runs Monte Carlo stochastic simulations to quantify:

- **Expected utility intervals & probabilistic rankings** (`P(rank = 1)`, win probabilities, score distributions)
- **Panel consensus index** against a configurable threshold
- **Evaluator disagreement & sensitivity** across criterion weights, rigor (`α`), and live edits to individual belief matrices

The entire mathematical engine (`src/stochastic/consensus.ts`) runs **100% client-side in the browser**, so the demo is immediately interactive with preloaded case studies and editable belief matrices.

> **Fixed examples only.** This public demo shows 3 preloaded examples with fixed, synthetic belief matrices (no real people, no AI calls). You cannot enter your own jobs, candidates, criteria or evaluators. You can change the analysis: criterion weights, grade points, `α`, consensus threshold, trial count, seed and the belief matrices.

---

## Features

- **Stochastic Consensus Studio**: Explore 3 fixed examples (2 job case studies and 1 small ready-made example), each with a job description, candidates, weighted criteria, rubric grades and a multi-perspective hiring panel.
- **Live Belief Matrix Editor**: Inspect and adjust each evaluator's belief distribution and uncertainty mass per candidate/criterion with real-time Monte Carlo recalculation.
- **Sensitivity Controls**: Tune the rigor/risk-attitude parameter (`α`), consensus threshold, Monte Carlo trial count (`1,000` – `10,000`), and deterministic random seed.
- **Light & Dark Editorial Theme**: High-contrast editorial typography (`Libre Baskerville`, `Geist Variable`, `Roboto Mono`) with automatic and manual theme switching.

---

## Quick Start (Local Development)

### Prerequisites

- Node.js 20+ (22 recommended)
- npm

### Install & Run

```bash
git clone https://github.com/lucasprac/stochastic-candidate-job-matching.git
cd stochastic-candidate-job-matching
npm install
npm run dev
```

Open `http://localhost:5173`.

---

## Deployment

### Vercel (static app)

`vercel.json` builds the Vite app into `dist/` and sends the security headers from `security-headers.ts` (CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`). The app has no server functions and makes no network calls.

There is no SPA fallback rewrite on purpose: the app has no client-side routes, and with `base: './'` a deep path that served `index.html` would load `./assets` from the wrong folder.

### GitHub Pages (static only)

GitHub Pages cannot send headers. The build adds the CSP as a `<meta>` tag (without `frame-ancestors`, which browsers ignore in `<meta>`).

### Security notes

- **CSV export**: values that a spreadsheet would read as formulas (`=`, `+`, `-`, `@`, tab, CR) get a leading apostrophe (`src/lib/csv.ts`). The JSON audit export is not changed, because spreadsheets do not run JSON and changing values would corrupt the audit record.

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Type-check (`tsc -b`) and build static bundle into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm test` | Run the Vitest unit and security-header tests |
| `npm run typecheck` | Run strict TypeScript check without emitting files |

---

## Project Structure

```text
├── public/                        # Static assets (favicon, robots.txt, theme-init.js)
├── skills/
│   └── stochastic-belief-consensus/  # Mathematical method notes & Python reference
├── src/
│   ├── components/                # UI layout, Hero, Header, Footer, Evaluator & Results
│   ├── data/presets.ts            # Fixed demo examples with synthetic belief matrices
│   ├── lib/                       # Theme storage, CSV, formatting, metadata
│   ├── stochastic/                # Core evidential & Monte Carlo consensus engine + tests
├── security-headers.ts            # CSP and security headers (mirrored in vercel.json)
├── vercel.json                    # Vercel build + headers
└── LICENSE                        # MIT License
```

---

## License

Copyright (c) 2026 Lucas Praciano. Released under the [MIT License](./LICENSE).
