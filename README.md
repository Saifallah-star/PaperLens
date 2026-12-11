<div align="center">

# PaperLens

*Operationalizing **S. Keshav (2007) — How to Read a Paper** & **S. Keshav & Y. Ganjali (2026) — How to Read a Paper Using AI***

<img src="https://github.com/user-attachments/assets/0780f56c-270e-41ea-b4f7-953aa627cf62" alt="PaperLens Logo" width="270" />

[![License: MIT](https://img.shields.io/badge/License-MIT-black.svg)](LICENSE)
[![Python 3.10+](https://img.shields.io/badge/Python-3.10%2B-111111.svg)](https://www.python.org/)
[![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/Saifallah-star/PaperLens/blob/main/PaperLens.ipynb)

</div>

**PaperLens** operationalizes Keshav & Ganjali's *Three-Pass AI* reading methodology into an active study web application—guiding students through structured triage, Socratic comprehension checks, and verifiable, anti-echo-chamber research notes.

---

## 1. Abstract

Students and junior researchers frequently struggle to dissect dense scientific literature, often falling back on one-shot LLM summaries that create an illusion of mastery while obscuring unverified claims. **PaperLens** replaces passive summarization with active, source-grounded inquiry across three structured reading passes. Rather than reading on behalf of the user, PaperLens surfaces missing prerequisites and verbatim evidence spans, tests comprehension section by section through Socratic dialogue, and distills verified takeaways into structured research memory—engineered to run reliably within single-GPU Google Colab constraints.

---

## 2. Theoretical Foundation

PaperLens directly operationalizes two foundational works on scientific reading:

1. **S. Keshav (2007) — *How to Read a Paper***: Introduces the Three-Pass Method and the **Five Cs** rubric (*Category, Context, Correctness, Contributions, Clarity*) to separate high-level triage from deep technical reconstruction.
2. **S. Keshav & Y. Ganjali (2026) — *How to Read a Paper Using AI***: Adapts the methodology for the LLM era around two core engineering principles:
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

Keshav, S. (2007). How to Read a Paper. ACM SIGCOMM Computer Communication Review, 37(3), 83–84.

Keshav, S., & Ganjali, Y. (2026). How to Read a Paper Using AI.

---

## 7. License

This repository's source code, prompts, parser schemas, and evaluation scripts are licensed under the MIT License — see the LICENSE file for details.

Note: Underlying open-weight base models and third-party datasets remain subject to their respective upstream licenses.
