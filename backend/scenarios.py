"""Mises en situation : Causette joue un rôle, l'apprenant a une mission découpée en étapes.

Les titres, missions, noms des étapes et premières répliques affichés sont côté front
(lib/scenarios.ts) ; ici, seulement ce que le modèle doit savoir pour jouer le rôle et
cocher les étapes. Les identifiants (situations ET étapes) doivent être les mêmes des deux côtés.
"""
import json
from typing import Literal

Scenario = Literal["free", "restaurant", "interview", "airport", "hotel", "doctor", "shopping", "directions", "neighbour"]

# steps : identifiant → ce que l'apprenant doit avoir fait LUI-MÊME pour que l'étape compte
SCENARIOS: dict[str, dict] = {
    "restaurant": {
        "role": "a waiter in a friendly restaurant",
        "goal": "order a starter, a main course and a drink, then ask for the bill",
        "steps": {
            "starter": "ordered a starter",
            "main": "ordered a main course",
            "drink": "ordered a drink",
            "bill": "asked for the bill",
        },
    },
    "interview": {
        "role": "a recruiter interviewing the learner for a job they applied to",
        "goal": "introduce themselves, talk about their experience and ask one question about the job",
        "steps": {
            "intro": "introduced themselves",
            "experience": "talked about their experience or skills",
            "question": "asked the recruiter a question about the job",
        },
    },
    "airport": {
        "role": "a check-in agent at the airport desk",
        "goal": "check in their suitcase, choose a seat and ask for the boarding gate",
        "steps": {
            "bag": "asked to check in their suitcase",
            "seat": "chose a seat",
            "gate": "asked for the boarding gate",
        },
    },
    "hotel": {
        "role": "a hotel receptionist",
        "goal": "book a room for two nights and ask whether breakfast is included",
        "steps": {
            "room": "asked to book a room",
            "nights": "said it is for two nights",
            "breakfast": "asked whether breakfast is included",
        },
    },
    "doctor": {
        "role": "a general practitioner (doctor) during a consultation",
        "goal": "describe their symptoms and ask how to take the medicine",
        "steps": {
            "symptoms": "described their symptoms",
            "medicine": "asked how to take the medicine",
        },
    },
    "shopping": {
        "role": "a shop assistant in a clothes shop",
        "goal": "find a jumper in their size, ask the price and pay",
        "steps": {
            "jumper": "asked for a jumper in their size",
            "price": "asked the price",
            "pay": "paid or said how they want to pay",
        },
    },
    "directions": {
        "role": "a helpful passer-by in the street",
        "goal": "ask the way to the train station and check they understood",
        "steps": {
            "ask": "asked the way to the train station",
            "check": "checked they understood (repeated the directions or asked for confirmation)",
        },
    },
    "neighbour": {
        "role": "a new, friendly neighbour meeting the learner for the first time",
        "goal": "get to know each other and suggest doing an activity together",
        "steps": {
            "intro": "introduced themselves",
            "ask": "asked the neighbour a question about themselves",
            "activity": "suggested doing an activity together",
        },
    },
}


def scenario_rule(scenario: str) -> str:
    """Consigne de jeu de rôle à ajouter au prompt ('' pour la discussion libre)."""
    s = SCENARIOS.get(scenario)
    if not s:
        return ""
    return (
        f"\nROLE-PLAY: you play {s['role']}. Stay in character the whole time and speak like this person would. "
        f"The learner's mission: {s['goal']}. Move the situation forward naturally, one step at a time, "
        f"so they can reach it."
    )


def clean_mission(scenario: str, steps) -> list[str]:
    """Garde seulement les identifiants d'étapes connus de cette situation, sans doublon, dans l'ordre."""
    s = SCENARIOS.get(scenario)
    if not s or not isinstance(steps, list):
        return []
    given = {str(x) for x in steps}
    return [k for k in s["steps"] if k in given]


def mission_rule(scenario: str, done: list[str], target_name: str) -> str:
    """Suivi des étapes pour le tuteur : ce qui est déjà fait, ce qu'il reste, comment conclure."""
    s = SCENARIOS.get(scenario)
    if not s:
        return ""
    done = clean_mission(scenario, done)
    steps = "; ".join(f'"{k}" = the learner {v}' for k, v in s["steps"].items())
    left = [k for k in s["steps"] if k not in done]
    return (
        f"\nMISSION STEPS: {steps}. Already completed before this message: {json.dumps(done)}."
        f"\n- In \"mission\", list the ids of ALL steps completed so far (the ones already completed plus those the learner's "
        f"LAST message completes). A step counts only if the learner did it themselves, in {target_name}, even with mistakes; "
        f"never because you suggested it."
        f"\n- If, with the learner's last message, all steps are completed ({json.dumps(left)} were still missing), "
        f"close the scene warmly in character (for example a waiter bringing the bill and saying goodbye) and do NOT ask a follow-up question."
    )


def scenario_summary_rule(scenario: str) -> str:
    """Pour le bilan : dire si la mission a été remplie."""
    s = SCENARIOS.get(scenario)
    if not s:
        return ""
    return (
        f"\nThis conversation was a ROLE-PLAY (you were {s['role']}); the learner's mission was to {s['goal']}. "
        f"In \"headline\", say whether the mission was completed."
    )
