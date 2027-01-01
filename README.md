# Path Forge — Personalized Learning Path Recommender

> **HCL Challenge Submission** · AI-Powered Personalized Learning Path Recommender

🌐 **Live demo:** [https://path-forge.onrender.com](https://path-forge.onrender.com)

---

## What it does

Path Forge turns a learner's **goal, skill level, weekly hours, and preferred style** into a sequenced roadmap of courses, projects, and assessments — with explanations for every pick, adaptive rebuilding as you progress, and a calendar that respects your real deadline.

This is **not an LLM wrapper**. The intelligence lives in a 9-signal hybrid ranker (TF-IDF + sklearn) and a NetworkX prerequisite graph. Groq is an optional enhancement.

> *A path forge guides growth — supporting every step, in the right direction.*

---

## Features

| Feature | Details |
|---|---|
| **6 career templates** | Data Scientist, Full-Stack, ML Engineer, Cloud, Cybersecurity, Mobile — one-click cold start |
| **Diagnostic quiz** | 6 questions map to career, skill level, hours, and a full roadmap |
| **Conversational Coach** | Natural language goal setting via Groq LLM or rule-based parser |
| **9-signal hybrid ranker** | TF-IDF · career skills · skill gap · domain · level · style · time · popularity · feedback |
| **Prerequisite graph** | NetworkX DAG + topological sort — advanced items never appear without foundations |
| **3 intensity variants** | Fast-track / Balanced / Deep — same goal, three calendar options |
| **Adaptive rebuild** | Completing an item adds skills and regenerates the remaining path |
| **Score breakdown bars** | Every item shows per-signal scores visually |
| **Milestone calendar** | Project/assessment checkpoints with week numbers |
| **Weekly load planner** | Items due this week vs your hourly budget |
| **Deadline tracker** | "On track: 18 wks vs 24-wk goal" or "Deadline risk: raise hours to 14/wk" |
| **Skill radar** | Current skills vs career target on a Chart.js radar |
| **Progress tracking** | Mark items in-progress or completed — path rebuilds automatically |
| **Learning notes** | Save personal reflections per item (persisted in SQLite) |
| **Streak tracker** | 🔥 Consecutive days with completions |
| **Difficulty re-calibration** | 3× negative feedback steps down skill level and rebuilds |
| **Feedback loop** | 👍/👎 re-ranks future recommendations |
| **Item swap** | Replace any item with a scored alternative from the catalog |
| **Export roadmap** | Download as Markdown or Print (print-optimized CSS) |
| **Works offline** | Full functionality without any API key |

---

## Tech stack

| Layer | Technology |
|---|---|
| Web framework | Flask 3.x |
| Frontend | Vanilla HTML / CSS / JS — no framework dependency |
| ML / NLP | scikit-learn (TF-IDF, cosine similarity) |
| Graph | NetworkX (DAG, topological sort) |
| Data validation | Pydantic v2 |
| Persistence | SQLite (profiles · progress · chat · notes) |
| LLM (optional) | Groq API — `llama-3.1-8b-instant` (free tier) |
| Charts | Chart.js 4 |
| Backup UI | Streamlit |

---

## Setup & run

```powershell
cd "C:\Users\LASYA SRI\Desktop\hcl challenge-"
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

Open **http://127.0.0.1:5000**

### Optional — enable Groq AI

1. Get a free key at [console.groq.com](https://console.groq.com)
2. Edit `.env`:

```env
GROQ_API_KEY=gsk_your_key_here
GROQ_MODEL=llama-3.1-8b-instant
USE_LLM=true
```

Keep `USE_LLM=false` if you have no key — the demo scores just as well in rule-based mode.

---

## Demo flow (3 minutes)

| Step | Action | What to show |
|---|---|---|
| 1 | Home → **Use Data Scientist** | Cold start in one click |
| 2 | Roadmap → **Generate balanced** → expand item | Score breakdown bars + AI explanation |
| 3 | Compare → **Compute all three** → switch to Fast-track | Same goal, three calendars |
| 4 | Progress → mark item **completed** | Path rebuilds, skill radar updates, milestone panel |
| 5 | Coach → type "I can only study 6 hours per week" | Calendar rebuilds to new budget |

---

## Project structure

```
app.py                     Flask entry point
streamlit_app.py           Backup Streamlit UI
requirements.txt
.env / .env.example

pages/                     Streamlit multipage (backup)
src/
  ai_assistant/            Groq client · goal parser · explainer
  career/                  Role → skill maps (6 careers)
  database/                SQLite: profiles · progress · chat · notes
  export/                  Markdown export
  models/                  Pydantic LearnerProfile + LearningItem
  path_generator/          NetworkX graph builder + hour packing
  planning/                Week planner · deadline · quiz scorer
  profiling/               Rule-based NLP parser + feedback engine
  recommendation/          TF-IDF hybrid scorer (9 signals)
  ui/                      Theme (Streamlit backup)

data/
  courses.json             40 courses across 7 domains
  projects.json            15 hands-on projects
  assessments.json         10 knowledge assessments
  learner.db               SQLite database (auto-created)

templates/                 Flask HTML templates
static/css/app.css         Premium UI stylesheet
static/js/app.js           Frontend logic
docs/
  SOLUTION_DOCUMENT.md     Full technical write-up
  DEMO_SCRIPT.md           3-minute demo guide
```

---

## How the ranker works

Every catalog item is scored against the learner profile using a weighted linear combination:

| Signal | Weight | Description |
|---|---|---|
| Content (TF-IDF) | 24% | Cosine similarity between profile text and item text |
| Career skills | 18% | Coverage of role-required skills |
| Skill gap | 16% | Skills the item teaches that the learner lacks |
| Domain | 16% | Data / Web / Cloud / AI alignment |
| Level fit | 10% | Beginner → intermediate → advanced progression |
| Style | 6% | Hands-on / video / reading preference |
| Time | 5% | Item duration vs weekly hours budget |
| Popularity | 3% | Community engagement signal |
| Feedback | 2% | Learner's 👍/👎 history |

After ranking, prerequisites are injected into the top-k set and a NetworkX topological sort enforces legal learning order. The calendar is packed to `study_hours / weekly_hours` and trimmed to the deadline if set.

---

## Deploy

**Flask (recommended):** Railway, Render, or fly.io — point to `app.py`.

**Streamlit Cloud (backup UI only):** Connect the repo, set main file to `streamlit_app.py`. Do **not** upload `.env`.

---

## ZIP for judges

Include: `app.py`, `streamlit_app.py`, `pages/`, `src/`, `data/*.json` (not `learner.db`), `templates/`, `static/`, `docs/`, `.streamlit/`, `requirements.txt`, `README.md`, `.env.example`

Exclude: `venv/`, `__pycache__/`, `data/learner.db`, `.env`
