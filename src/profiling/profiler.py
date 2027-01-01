import json
import re
from pathlib import Path

from src.career.roles import apply_role_template, detect_role
from src.models.learner import LearnerProfile, LearningGoal, SkillLevel

DATA_DIR = Path(__file__).resolve().parent.parent.parent / "data"

DOMAIN_KEYWORDS = {
    "data science": ["data", "ml", "machine learning", "analytics", "statistics", "pandas"],
    "web development": ["web", "frontend", "backend", "react", "javascript", "html", "css"],
    "cloud computing": ["cloud", "aws", "azure", "devops", "kubernetes", "docker"],
    "cybersecurity": ["security", "cyber", "ethical hacking", "network security"],
    "artificial intelligence": ["ai", "deep learning", "nlp", "computer vision", "llm"],
    "mobile development": ["mobile", "android", "ios", "flutter", "react native"],
}

STYLE_KEYWORDS = {
    "video": ["video", "lecture", "watch"],
    "hands-on": ["project", "hands-on", "practice", "build"],
    "reading": ["book", "reading", "documentation", "text"],
}


def _load_catalog(filename: str) -> list[dict]:
    path = DATA_DIR / filename
    if not path.exists():
        return []
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def load_all_items():
    from src.models.learning_item import LearningItem

    items: list[LearningItem] = []
    for filename in ("courses.json", "projects.json", "assessments.json"):
        for raw in _load_catalog(filename):
            raw.setdefault("item_type", filename.replace(".json", "").rstrip("s"))
            if raw["item_type"] == "course":
                raw["item_type"] = "course"
            elif raw["item_type"] == "project":
                raw["item_type"] = "project"
            else:
                raw["item_type"] = "assessment"
            items.append(LearningItem(**raw))
    return items


def parse_goal_from_text(text: str, profile: LearnerProfile) -> LearnerProfile:
    """Rule-based NLP parser when LLM is unavailable.
    Only modifies the profile when there are clear intent signals.
    """
    lower = text.lower()

    # Only update skill level if explicitly stated
    level_map = {
        "i am a beginner": SkillLevel.BEGINNER,
        "i'm a beginner": SkillLevel.BEGINNER,
        "i am beginner": SkillLevel.BEGINNER,
        "i'm beginner": SkillLevel.BEGINNER,
        "beginner level": SkillLevel.BEGINNER,
        "new to coding": SkillLevel.BEGINNER,
        "new to programming": SkillLevel.BEGINNER,
        "i am intermediate": SkillLevel.INTERMEDIATE,
        "i'm intermediate": SkillLevel.INTERMEDIATE,
        "intermediate level": SkillLevel.INTERMEDIATE,
        "intermediate skills": SkillLevel.INTERMEDIATE,
        "some experience": SkillLevel.INTERMEDIATE,
        "i am advanced": SkillLevel.ADVANCED,
        "i'm advanced": SkillLevel.ADVANCED,
        "advanced level": SkillLevel.ADVANCED,
        "expert level": SkillLevel.ADVANCED,
        "i am an expert": SkillLevel.ADVANCED,
    }
    for keyword, level in level_map.items():
        if keyword in lower:
            profile.skill_level = level
            break

    interests: list[str] = []
    for domain, keywords in DOMAIN_KEYWORDS.items():
        if any(kw in lower for kw in keywords) or domain in lower:
            interests.append(domain)
    if interests:
        profile.interests = list(dict.fromkeys(profile.interests + interests))

    for style, keywords in STYLE_KEYWORDS.items():
        if any(kw in lower for kw in keywords):
            profile.preferred_style = style
            break

    # Only create a new goal if there is a clear intent signal
    has_intent = any(t in lower for t in (
        "want to", "wanna", "wish to", "become", "learn ", "study ",
        "my goal", "i need to", "planning to", "trying to",
    ))
    new_goal = None
    months_match = re.search(r"(\d+)\s*(?:month|months)", lower)
    weeks_only = re.search(r"(\d+)\s*(?:week|weeks)", lower)
    if months_match and has_intent:
        new_goal = LearningGoal(
            title=_extract_goal_title(text),
            description=text[:200],
            target_domain=interests[0] if interests else "general",
            deadline_weeks=int(months_match.group(1)) * 4,
        )
    elif weeks_only and has_intent:
        new_goal = LearningGoal(
            title=_extract_goal_title(text),
            description=text[:200],
            target_domain=interests[0] if interests else "general",
            deadline_weeks=int(weeks_only.group(1)),
        )
    elif has_intent and ("become" in lower or "want to" in lower or "goal" in lower):
        new_goal = LearningGoal(
            title=_extract_goal_title(text),
            description=text[:200],
            target_domain=interests[0] if interests else "general",
        )
    if new_goal:
        profile.goals = [new_goal]  # replace, never accumulate

    skills = re.findall(r"know(?:s)?\s+([\w\s\+#]+?)(?:\.|,|$|and)", lower)
    for skill in skills:
        s = skill.strip()
        if s and s not in profile.current_skills:
            profile.current_skills.append(s)

    hours_match = re.search(
        r"(\d+)\s*(?:hours?|hrs?)\s*(?:per|a|/)\s*week|(?:study|only)\s+(\d+)\s*(?:hours?|hrs?)",
        lower,
    )
    if hours_match:
        profile.weekly_hours = int(hours_match.group(1) or hours_match.group(2))

    role = detect_role(text)
    if role and has_intent:
        profile = apply_role_template(profile, role)
        if not any(g.target_domain for g in profile.goals) and interests:
            profile.goals[-1].target_domain = interests[0]

    return profile


def _extract_goal_title(text: str) -> str:
    lower = text.lower()
    become_match = re.search(r"(?:want to|wanna|wish to)\s+(?:become|be)\s+(?:a\s+)?(.+?)(?:\.|,|$)", lower)
    if become_match:
        return become_match.group(1).strip().title()
    if len(text) <= 80:
        return text.strip()
    return text[:77].strip() + "..."


def update_profile_from_completion(profile: LearnerProfile, item_id: str, items_by_id: dict) -> LearnerProfile:
    if item_id not in profile.completed_items:
        profile.completed_items.append(item_id)
    item = items_by_id.get(item_id)
    if item:
        for skill in item.skills_taught:
            if skill not in profile.current_skills:
                profile.current_skills.append(skill)
    return profile


def apply_feedback(profile: LearnerProfile, item_id: str, score: int) -> LearnerProfile:
    profile.feedback_scores[item_id] = score
    # If learner has given 3+ negative feedbacks, step down skill level
    negatives = sum(1 for v in profile.feedback_scores.values() if v < 0)
    if negatives >= 3 and profile.skill_level == SkillLevel.ADVANCED:
        profile.skill_level = SkillLevel.INTERMEDIATE
    elif negatives >= 3 and profile.skill_level == SkillLevel.INTERMEDIATE:
        profile.skill_level = SkillLevel.BEGINNER
    return profile
