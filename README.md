<div align="center">

# PaperLens

*Operationalizing [**S. Keshav (2007) — How to Read a Paper**](https://doi.org/10.1145/1273445.1273458) & [**S. Keshav & Y. Ganjali (2026) — How to Read a Paper Using AI**](https://svr-sk818-web.cl.cam.ac.uk/keshav/images/Reading_Paper_Using_AI.pdf)*

<img src="https://github.com/user-attachments/assets/0780f56c-270e-41ea-b4f7-953aa627cf62" alt="PaperLens Logo" width="270" />

[![License: MIT](https://img.shields.io/badge/License-MIT-black.svg)](LICENSE)
[![Python 3.10+](https://img.shields.io/badge/Python-3.10%2B-111111.svg)](https://www.python.org/)
[![Open API Server in Colab](https://img.shields.io/badge/Colab-Run%20API%20Server-F9AB00?logo=googlecolab&logoColor=white)](https://colab.research.google.com/github/Saifallah-star/PaperLens/blob/main/serve_paperlens_api.ipynb)
[![Open Research Notebook in Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/Saifallah-star/PaperLens/blob/main/PaperLens.ipynb)

</div>

**PaperLens** operationalizes Keshav & Ganjali's *Three-Pass AI* reading methodology into an active **bilingual (English & Arabic)** study web application—guiding students through structured triage, Socratic comprehension checks, and verifiable, anti-echo-chamber research notes.

---

## Quick Start: How to Launch & Use PaperLens

You can explore PaperLens in seconds using **Demo Mode**, or connect it to your own free **Google Colab T4 GPU** to analyze any PDF in English or Arabic.

### Option A — Try It Instantly (No GPU Needed)
1. Open the hosted web app at **[saifallah-star.github.io/PaperLens](https://saifallah-star.github.io/PaperLens/)** (or run the frontend locally — see below).
2. Click **Try Demo Mode** on the welcome screen to explore the full Three-Pass workflow offline with a seeded paper.

### Option B — Run the Live AI Backend on Google Colab
1. **Open the API notebook in Colab:** Click the **Colab: Run API Server** badge above (or open [`serve_paperlens_api.ipynb`](serve_paperlens_api.ipynb) in Google Colab).
2. **Select a GPU runtime:** Go to **`Runtime → Change runtime type → T4 GPU`**, then click **Save**.
3. **Prepare a free ngrok token:** Grab your authtoken from your [ngrok dashboard](https://dashboard.ngrok.com/) (free account). You only need to paste it once—after mounting Google Drive, the notebook stores it safely in `/content/drive/MyDrive/PaperLens/.env`.
4. **Run the notebook cells:** Click **`Runtime → Run all`** (or run each cell top to bottom through *Start FastAPI Server & Open Public ngrok HTTPS Tunnel*).
   - Wait for the model, QLoRA adapter, and `intfloat/multilingual-e5-small` embedder to finish loading. *(The last cell runs a quick end-to-end smoke test against the live endpoints.)*
   - Note: First run downloads weights to cache; subsequent runs start much faster. Existing Drive vector indexes built with the older English-only embedder automatically rebuild once via `_meta.json` validation.
5. **Copy the public HTTPS URL:** Once the tunnel cell prints your `PUBLIC_URL` (for example, `https://xxxx.ngrok-free.dev`), copy it.
6. **Connect the frontend:**
   - Open the PaperLens web app and click **Connect Backend** (or **`Study Preferences → Backend connection & Demo Mode`**).
   - Paste your ngrok URL, click **Save URL**, and click **Test Connection**.
   - When the status badge turns **Connected**, drop in any research paper PDF and ask questions in **English or Arabic**—PaperLens automatically responds in the language you write in.

### Running the Frontend Locally
```bash
cd frontend
npm install
npm run dev
```
Open the local URL printed by Vite (typically `http://localhost:5173`), then either click **Try Demo Mode** or paste your Colab ngrok URL in **Backend Settings**.

Common frontend checks:
```bash
cd frontend
npm run typecheck   # TypeScript verification
npm test            # Vitest suites
npm run build       # Production bundle
```

---

## Bilingual Arabic & English Support

PaperLens supports **Arabic and English input/output** over English research papers:

- **Multilingual Embedder (`intfloat/multilingual-e5-small`):** Replaces the English-only `BAAI/bge-small-en-v1.5` embedder across [`serve_paperlens_api.ipynb`](serve_paperlens_api.ipynb) and [`PaperLens.ipynb`](PaperLens.ipynb) using `query:` / `passage:` prefixes, keeping exact **384-dim FAISS parity** (`15,405 B` index, `0 GB` GPU VRAM) while cutting Arabic `[UNK]` tokens from `1/query` to `0`, lifting **AR → EN Top-3 recall** from `28.6%` to **`100.0%`**, and running **20% faster on CPU** (`16.16 ms` vs. `20.31 ms`).
- **Automatic Legacy Index Migration:** `PaperVectorStore.load()` checks a `_meta.json` sidecar (`embedder`, `query_prefix`, `passage_prefix`) and re-encodes unprefixed `_chunks.json` text automatically when a legacy BGE 384-dim index is detected.
- **Language-Aware Thresholds & Routing:** Calibrated Pass 3 relevance gates (`0.82` EN / `0.785` AR), dual-gated section resolver (`top1 >= 0.83` and `margin >= 0.010`), Arabic-Indic digit normalization, Arabic intent regexes, Arabic section aliases, and localized SSE status messages.
- **Dynamic LoRA Toggling:** Automatically disables the English-only LoRA adapter during Arabic Stage 2 JSON generation while preserving QLoRA grounding for English inference.
- **Accessible Dark & Light Modes:** Calm Slate + Forest Sage dark mode and warm parchment light mode with WCAG AA (`>= 4.5:1`) contrast across message cards, badges, modals, and KaTeX math.

---

## Repository Guide

| Path | Purpose |
| :--- | :--- |
| [`serve_paperlens_api.ipynb`](serve_paperlens_api.ipynb) | **Start here for live AI:** Colab FastAPI + ngrok server with bilingual routing and SSE streaming |
| [`PaperLens.ipynb`](PaperLens.ipynb) | Research, parsing, RAG indexing, and benchmark notebook |
| [`train_qlora_unsloth.ipynb`](train_qlora_unsloth.ipynb) | QLoRA fine-tuning pipeline (Unsloth, 4-bit NF4) |
| [`frontend/`](frontend/) | React + TypeScript + Vite web application (deployed via GitHub Pages) |
| [`docs/`](docs/) | Evaluation benchmark reports and issue resolution logs |

---

## 1. Abstract

Students and junior researchers frequently struggle to dissect dense scientific literature, often falling back on one-shot LLM summaries that create an illusion of mastery while obscuring unverified claims. **PaperLens** replaces passive summarization with active, source-grounded inquiry across three structured reading passes. Rather than reading on behalf of the user, PaperLens surfaces missing prerequisites and verbatim evidence spans, tests comprehension section by section through Socratic dialogue, and distills verified takeaways into structured research memory—engineered to run reliably within single-GPU Google Colab constraints.

---

## 2. Theoretical Foundation

PaperLens directly operationalizes two foundational works on scientific reading:

1. **S. Keshav (2007) — [*How to Read a Paper*](https://doi.org/10.1145/1273445.1273458)** ([PDF](http://ccr.sigcomm.org/online/files/p83-keshavA.pdf)): Introduces the Three-Pass Method and the **Five Cs** rubric (*Category, Context, Correctness, Contributions, Clarity*) to separate high-level triage from deep technical reconstruction.
2. **S. Keshav & Y. Ganjali (2026) — [*How to Read a Paper Using AI*](https://svr-sk818-web.cl.cam.ac.uk/keshav/images/Reading_Paper_Using_AI.pdf)** ([Web Post](https://svr-sk818-web.cl.cam.ac.uk/keshav/blog/posts/2026-12-04-how-to-read-a-paper-using-ai.html)): Adapts the methodology for the LLM era around two core engineering principles:
   - **AI Complementarity:** Never delegate a task whose output the human cannot verify. Every extracted claim, prerequisite, and grading critique in PaperLens is anchored to verbatim spans from the source PDF.
   - **AI-Aided Context Management:** Surfaces assumed background knowledge, situates the paper within prior and subsequent literature, and counters **echo chambers** by recommending contrasting perspectives.

---

## 3. The Three-Pass Workflow

| Pass | Objective | Agent Behavior | Structured Output Schema |
| :--- | :--- | :--- | :--- |
| **Pass 1: Triage & Context** | Build a bird's-eye view before deep reading | Extracts assumed prerequisites, situates the paper in prior/subsequent work, and highlights verbatim claims and assumptions | `prerequisites[]`, `claims_with_quotes[]`, `assumptions[]`, `five_cs_draft` |
| **Pass 2: Socratic Deep Read** | Build genuine comprehension and expose blind spots | Withholds automatic summaries; generates escalating section-level questions; grades student answers against retrieved passages | `question`, `difficulty_level`, `accuracy_score`, `missing_points[]`, `verbatim_evidence` |
| **Pass 3: Synthesis & Memory** | Convert reading into durable, linked knowledge | Synthesizes verified takeaways into research nuggets, logs open problems, and surfaces counter-perspectives | `research_nuggets[]`, `open_questions[]`, `linked_concepts[]`, `counter_perspectives[]` |

---

## 4. System Architecture & Stack

Engineered around **Google Colab GPU** hardware constraints (~15–16 GB VRAM, ephemeral disk, session timeouts):

- **Model & Efficiency:** Compact open-weight LLM (3B–8B) fine-tuned via **QLoRA** for Socratic questioning, claim extraction, and rubric grading, served with **4-bit quantization** (NF4) so model weights, KV cache, and embeddings coexist safely in VRAM.
- **Retrieval (RAG):** Section-aware PDF parsing and metadata-indexed chunking persisted to Google Drive so every output maps back to an exact page and passage.
- **Orchestration & Reliability:** **LangChain** pipelines with strict Pydantic **Parser Chains** and automatic retry/repair logic to guarantee deterministic JSON outputs.
- **Serving & Tunneling:** **FastAPI** inference server hosted on Google Colab and exposed over HTTPS via **ngrok** with health-check reconnection handling.
- **Client Layer:** Responsive Web App (primary) backed by a schema-validated REST API designed to support an optional companion Mobile App.

---

## 5. Evaluation & Ablation Plan

PaperLens is evaluated across four quantitative and pedagogical dimensions:

1. **Citation & Grounding Precision:** Verbatim span match rate for extracted claims and Pass 2 grading evidence, plus rejection accuracy on intentionally distorted test answers.
2. **Fine-Tuning & Quantization Ablations:** Benchmarking Base vs. QLoRA Fine-Tuned vs. 4-bit Quantized models on peak VRAM (GB), throughput (tokens/sec), end-to-end `ngrok` latency, and first-pass JSON schema compliance rate.
3. **Socratic Calibration:** Progression of Pass 2 questions from factual recall to methodological critique (assumptions, experimental validity, limitations).
4. **Comprehension Study:** Comparing student retention and limitation-spotting performance using PaperLens versus a standard one-shot paper summarizer.

---

## 6. References

1. Keshav, S. (2007). *How to Read a Paper.* ACM SIGCOMM Computer Communication Review, 37(3), 83–84. DOI: [10.1145/1273445.1273458](https://doi.org/10.1145/1273445.1273458) · [Open-Access PDF (SIGCOMM CCR)](http://ccr.sigcomm.org/online/files/p83-keshavA.pdf)
2. Keshav, S., & Ganjali, Y. (2026). *How to Read a Paper Using AI.* University of Cambridge & University of Toronto. [Direct PDF (Cambridge)](https://svr-sk818-web.cl.cam.ac.uk/keshav/images/Reading_Paper_Using_AI.pdf) · [Web Post (December 4, 2026)](https://svr-sk818-web.cl.cam.ac.uk/keshav/blog/posts/2026-12-04-how-to-read-a-paper-using-ai.html)

---

## 7. License

This repository's source code, prompts, parser schemas, and evaluation scripts are licensed under the MIT License — see the LICENSE file for details.

Note: Underlying open-weight base models and third-party datasets remain subject to their respective upstream licenses.
