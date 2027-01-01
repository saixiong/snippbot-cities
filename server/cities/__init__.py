"""The rules of the five cities: their people, days, trade and rooms, in plain code.

Standard library only. ``filters`` holds what a text must keep to before the city shows it.
"""

from __future__ import annotations

import json
import unicodedata
from pathlib import Path
from typing import Any

DATA = Path(__file__).parent / "data"


class TownError(ValueError):
    """Something the person asked for can't be done. The text is a plain sentence for them."""

    def __init__(self, message: str, code: str = "invalid") -> None:
        super().__init__(message)
        self.code = code


def load_data(name: str) -> Any:
    """One of the shared data files, by name without the ending."""
    return json.loads((DATA / f"{name}.json").read_text(encoding="utf-8"))


def clean_text(value: Any, label: str, limit: int, *, empty: bool = False) -> str:
    """A single line of ordinary text within its limit, or a clear refusal."""
    if not isinstance(value, str):
        raise TownError(f"{label} must be text.")
    # Line breaks and tabs become spaces. Hidden and control characters are dropped: they could
    # make a card read differently to a person and to a model. The two joiners stay for scripts
    # and emoji that need them.
    joiners = "\u200c\u200d"
    text = "".join(
        " " if c.isspace() else c
        for c in value[: limit * 8 + 1000]
        if c.isspace() or c in joiners or unicodedata.category(c)[0] != "C"
    )
    text = " ".join(text.split())
    if len(text) > limit:
        raise TownError(f"{label} can be up to {limit} characters. This one has {len(text)}.")
    if not text.strip(joiners) and not empty:
        raise TownError(f"{label} can't be empty.")
    return text


def known_keys(raw: Any, allowed: Any, label: str) -> dict[str, Any]:
    """``raw`` as a dict, refusing anything that isn't a setting we know."""
    if not isinstance(raw, dict):
        raise TownError(f"{label} must be a list of named settings.")
    extra = sorted(str(k)[:40] for k in raw if k not in allowed)
    if extra:
        raise TownError(
            f"{label} has something I don't know: {', '.join(extra[:5])}.", "unknown_key"
        )
    return raw


def whole(value: Any, label: str, low: int, high: int) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
        raise TownError(f"{label} must be a whole number from {low} to {high}.")
    return value


def yes_no(value: Any, label: str) -> bool:
    if not isinstance(value, bool):
        raise TownError(f"{label} must be on or off.")
    return value
