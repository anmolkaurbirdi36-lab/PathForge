from src.ai_assistant.explainer import answer_learner_query
from src.ai_assistant.llm_client import LLMClient
from src.models.learner import LearnerProfile, LearningGoal, SkillLevel
from src.profiling.profiler import parse_goal_from_text

# Questions / conversational phrases that should NOT trigger a profile update
_QUESTION_PATTERNS = (
    "how to", "how do", "how can", "what is", "what are", "why is", "why does",
    "explain", "tell me", "can you", "could you", "help me understand",
    "what should", "when should", "is it", "will it", "should i",
    "tips for", "best way", "difference between", "resources for",
    "perfection", "improve", "practice", "advice", "recommend",
    "okay if", "leave a topic", "skip a topic",
)

_GREETINGS = {"hi", "hey", "hello", "hiya", "sup", "yo", "greetings", "good morning", "good evening"}


def _is_question_or_chat(message: str) -> bool:
    """Return True if the message is a question or greeting, not a profile-setting statement."""
    lower = message.strip().lower().rstrip("?!.")
    # Pure greeting
    if lower in _GREETINGS or any(lower.startswith(g + " ") for g in _GREETINGS):
        return True
    # Ends with a question mark
    if message.strip().endswith("?"):
        return True
    # Contains question/conversational keywords
    if any(p in lower for p in _QUESTION_PATTERNS):
        return True
    return False


def _is_profile_statement(message: str) -> bool:
    """Return True if message clearly expresses a learning goal or profile intent."""
    lower = message.lower()
    triggers = (
        "i want to", "i wanna", "i wish to", "i am", "i'm", "i have",
        "my goal", "become a", "learn ", "study ", "i know",
        "beginner", "intermediate", "advanced",
        "hours per week", "hours a week",
        "in 6 months", "in 3 months", "in a year",
        "i prefer", "my style",
    )
    return any(t in lower for t in triggers)


def parse_user_goal(
    message: str, profile: LearnerProfile, llm: LLMClient, path_titles: list[str] | None = None
) -> tuple[LearnerProfile, str, bool]:
    """
    Parse a chat message. Returns (updated_profile, reply_text, profile_changed).
    If it's a question or greeting, answers it without touching the profile.
    """
    # --- Route questions and greetings to the Q&A handler ---
    if _is_question_or_chat(message) and not _is_profile_statement(message):
        reply = _answer_question(message, profile, llm, path_titles or [])
        return profile, reply, False

    # --- Try LLM profile extraction ---
    if llm.available:
        parsed = llm.parse_profile_json(message, profile.to_context_text())
        if parsed and _parsed_has_useful_data(parsed):
            profile = _merge_llm_profile(profile, parsed)
            summary = _build_summary(profile, parsed)
            return profile, summary, True

    # --- Rule-based profile update (only if it looks like a profile statement) ---
    if _is_profile_statement(message):
        profile = parse_goal_from_text(message, profile)
        summary = (
            f"I've updated your profile based on what you shared.\n\n"
            f"**Skill level:** {profile.skill_level.value.title()}\n"
            f"**Interests:** {', '.join(profile.interests) or 'General learning'}\n"
            f"**Goals:** {', '.join(g.title for g in profile.goals) or 'Exploring options'}\n\n"
            f"Head to **Learning Path** to generate your personalized roadmap!"
        )
        return profile, summary, True

    # --- Fallback: treat as a question ---
    reply = _answer_question(message, profile, llm, path_titles or [])
    return profile, reply, False


def _answer_question(
    message: str, profile: LearnerProfile, llm: LLMClient, path_titles: list[str]
) -> str:
    """Answer a general learning question using LLM or rule-based fallback."""
    if llm.available:
        system = (
            "You are an expert learning coach. Answer the learner's question concisely "
            "and practically. Give actionable advice, tips, or steps. "
            "Keep your answer under 200 words."
        )
        user = (
            f"Learner profile:\n{profile.to_context_text()}\n\n"
            f"Current path: {', '.join(path_titles) if path_titles else 'Not generated yet'}\n\n"
            f"Question: {message}"
        )
        from src.ai_assistant.llm_client import LLMClient as _LC
        response = llm.chat(system, user)
        if response:
            return response

    # Rule-based fallback for questions
    lower = message.lower()
    if any(w in lower for w in ("perfection", "master", "improve", "get better", "expert")):
        topic = message.replace("?", "").strip()
        return (
            f"To master **{topic}**, focus on these steps:\n\n"
            f"- **Build projects** — real code beats tutorials every time.\n"
            f"- **Read the official docs** — they cover edge cases courses skip.\n"
            f"- **Teach it** — explain concepts out loud or write about them.\n"
            f"- **Review others' code** — open source repos are great for this.\n"
            f"- **Stay consistent** — 1 hour daily beats 7 hours on weekends."
        )
    if any(w in lower for w in ("start", "begin", "how to start", "where to start")):
        if path_titles:
            return f"Start with **{path_titles[0]}** — it's the first item on your roadmap. Complete it before moving on so prerequisites stay valid."
        return "Generate your **Learning Path** first — pick a career template on the home page or describe your goal here."
    if any(w in lower for w in ("skip", "leave", "okay if", "miss")):
        return (
            "It depends on the item. If it's a **prerequisite** for something later, skipping it will make advanced topics harder. "
            "If it's optional enrichment, you can skip it. Check the **prerequisites** listed on each roadmap item."
        )
    if any(w in lower for w in ("hi", "hey", "hello")):
        name = profile.name if profile.name != "Learner" else ""
        greeting = f"Hey {name}! " if name else "Hey! "
        if path_titles:
            return f"{greeting}Your roadmap is active. Next up: **{path_titles[0]}**. Ask me anything about your path or goals."
        return f"{greeting}Tell me your learning goal — career, level, and weekly hours — and I'll build your roadmap."

    return (
        "Ask me about your next steps, how to master a topic, whether to skip something, "
        "or just describe a new goal to update your roadmap."
    )


def _parsed_has_useful_data(parsed: dict) -> bool:
    """Check that LLM returned something meaningful, not an empty parse."""
    useful_keys = ("goal_title", "skill_level", "interests", "current_skills", "target_domain")
    return any(parsed.get(k) for k in useful_keys)


def _merge_llm_profile(profile: LearnerProfile, data: dict) -> LearnerProfile:
    if data.get("name"):
        profile.name = data["name"]
    if data.get("interests"):
        profile.interests = list(dict.fromkeys(profile.interests + data["interests"]))
    if data.get("skill_level"):
        try:
            profile.skill_level = SkillLevel(data["skill_level"].lower())
        except ValueError:
            pass
    if data.get("current_skills"):
        profile.current_skills = list(dict.fromkeys(profile.current_skills + data["current_skills"]))
    if data.get("preferred_style"):
        profile.preferred_style = data["preferred_style"]
    if data.get("weekly_hours"):
        profile.weekly_hours = int(data["weekly_hours"])
    if data.get("goal_title"):
        new_goal = LearningGoal(
            title=data["goal_title"],
            description=data.get("goal_description", ""),
            target_domain=data.get("target_domain", ""),
            deadline_weeks=data.get("deadline_weeks"),
        )
        profile.goals = [new_goal]  # replace, don't accumulate
    return profile


def _build_summary(profile: LearnerProfile, data: dict) -> str:
    goal = data.get("goal_title", "your learning journey")
    domain = data.get("target_domain", "your chosen field")
    return (
        f"Got it! I've updated your profile for **{goal}** in **{domain}**.\n\n"
        f"- **Level:** {profile.skill_level.value.title()}\n"
        f"- **Interests:** {', '.join(profile.interests) or 'Broad exploration'}\n"
        f"- **Weekly commitment:** {profile.weekly_hours} hours\n"
        f"- **Learning style:** {profile.preferred_style}\n\n"
        f"Open **Roadmap** to review the sequenced plan and milestones."
    )
