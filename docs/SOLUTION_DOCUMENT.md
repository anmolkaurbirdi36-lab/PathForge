# Path Forge — Solution Documentation

## 1. Problem Understanding

Online learning platforms offer thousands of courses but leave learners to figure out **what to do next, in what order, and when**. A one-size-fits-all list fails because every learner differs in starting skills, career target, weekly hours, deadline, and preferred learning style.

**Trellis Learn** closes this gap by turning a learner's profile into a sequenced, calendar-aware roadmap of courses, projects, and assessments — with explanations for every recommendation and adaptive rebuilding as the learner progresses.

---

## 2. Requirement Coverage

| Requirement | Implementation |
|---|---|
| **Conversational interface** — describe goals in natural language | `/chat` (Coach) page — Groq LLM parses free-text goals; rule-based fallback works without API key |
| **Learner profiling** — interests, experience, completed courses, objectives | `LearnerProfile` model stores skill level, interests, current skills, completed items, goals, weekly hours, style |
| **Recommendation engine** — courses, projects, learning resources | 9-signal hybrid ranker (TF-IDF + career skills + skill-gap + domain + level + style + time + popularity + feedback) |
| **Personalized learning path** — prerequisites + milestones | NetworkX DAG topological sort injects missing prerequisites; milestone cards generated at project/assessment checkpoints |
| **AI assistant explains *why*** each recommendation was made | Per-item score breakdown bars + rule-based explanation text; Groq LLM for richer explanations when key available |
| **AI assistant answers learner queries** | Coach page Q&A — answers "how to master X", "should I skip Y", "what's next" with LLM or smart rule fallbacks |
| **Dashboard** — progress, skill development, milestones, next actions | Progress page: KPI row, skill radar chart, upcoming milestones panel, next-action card, item status table |

---

## 3. Architecture

```
Flask (web/server.py)
├── Templates: Home · Quiz · Coach · Roadmap · Compare · Progress
├── API: /api/state · /api/chat · /api/path · /api/feedback · /api/progress · /api/variants
└── Persistence: SQLite (profiles · progress · chat history)

src/
├── recommendation/   TF-IDF hybrid scorer (9 signals)
├── path_generator/   NetworkX graph builder + hour packing
├── ai_assistant/     Groq LLM client + goal parser + explainer
├── career/           Role → skill maps (6 careers)
├── planning/         Week planner · deadline status · quiz scorer
└── models/           Pydantic LearnerProfile + LearningItem

data/
├── courses.json      40 courses across 7 domains
├── projects.json     15 hands-on projects
└── assessments.json  10 knowledge assessments
```

---

## 4. AI / ML Techniques

| Technique | Role |
|---|---|
| TF-IDF + cosine similarity | Content match — profile text vs item description |
| Career skill maps | Role → required skills; drives career score + coverage metric |
| Skill-gap ratio | Prefer items that teach skills the learner doesn't yet have |
| Domain / level / style / time scores | Fit to stated constraints |
| Popularity prior | Weak quality signal |
| Feedback boost | Explicit preference learning from 👍/👎 |
| Weighted hybrid | Interpretable linear combination — not a black box |
| Prerequisite injection | Incomplete top-k lists become valid curricula |
| Topological sort (NetworkX DAG) | Guarantees legal learning order |
| Hour packing | `study_hours = Σ(item_weeks × 8)`; calendar = hours ÷ weekly_hours; trim to deadline |
| Adaptive rebuild | Completing an item adds skills to profile and regenerates the remaining path |
| Intensity variants | Same goal generates fast-track / balanced / deep paths for comparison |

**This is not an LLM wrapper.** Groq is an optional interface layer. Ranking, sequencing, and calendar generation run entirely in Python/sklearn/NetworkX.

---

## 5. Key Features

- **6 one-click career templates** for cold start (Data Scientist, Full-Stack, ML Engineer, Cloud, Cybersecurity, Mobile)
- **Diagnostic quiz** — 6 questions map to career, skill level, weekly budget, and a full roadmap
- **Conversational Coach** — natural language goal setting with Groq or rule-based parser
- **Visible score breakdown bars** — every recommended item shows per-signal scores
- **Fast-track / Balanced / Deep comparison** — same goal, three life-fit options
- **Prerequisite injection** — advanced items never appear without foundations
- **Milestone calendar** — project/assessment checkpoints with week numbers
- **Weekly load planner** — items due this week vs hourly budget
- **Deadline tracker** — "On track: 18 weeks vs 24-week goal" or "Deadline risk: raise hours to 14/wk"
- **Adaptive path rebuild** — completing an item unlocks skills and regenerates the remaining sequence
- **Skill radar** — current skills vs career target skills
- **Markdown export** — full roadmap as a portable document
- **Works 100% offline** — no API key required; full fallback with sklearn + rule engine

---

## 6. Innovation

1. **Constraint-aware paths** — hours and deadline change the actual item sequence, not just the copy
2. **Curriculum validity** — graph repair so recommended advanced courses never appear without foundations
3. **Intensity as a product decision** — same goal, three calendar options
4. **Closed loop** — feedback and completion change the next ranking round
5. **Explainable hybrid** — every weight is documented and visible to the learner

---

## 7. Tech Stack

| Layer | Technology |
|---|---|
| Web framework | Flask 3.x |
| Frontend | Vanilla HTML/CSS/JS (no framework dependency) |
| ML | scikit-learn (TF-IDF, cosine similarity) |
| Graph | NetworkX (DAG, topological sort) |
| Data validation | Pydantic v2 |
| Persistence | SQLite via Python stdlib |
| LLM (optional) | Groq API — llama-3.1-8b-instant (free tier) |
| Backup UI | Streamlit |

---

## 8. How to Run

```cmd
cd "C:\Users\LASYA SRI\Desktop\hcl challenge-"
venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

Open **http://127.0.0.1:5000**

Add Groq key to `.env` for AI-powered chat (optional):
```
GROQ_API_KEY=gsk_...
USE_LLM=true
```

---

## 9. Demo Flow (3 minutes)

1. **Home** → click *Use Data Scientist* — cold start in one click
2. **Roadmap** → Generate balanced → expand first item → show score breakdown bars + explanation
3. **Compare** → Compute all three paths → show fast-track vs deep difference
4. **Progress** → Mark first item completed → watch path rebuild + skill radar update + milestone panel
5. **Coach** → Type "I can only study 6 hours per week" → calendar rebuilds to new budget

---

## 10. Conclusion

Trellis Learn treats personalization as **ranking + curriculum design + calendar**, not as a chatbot that lists course names. The learner profile, the graph-based sequencer, and the adaptive rebuild loop are the core product. Groq is an enhancement, not a dependency.
