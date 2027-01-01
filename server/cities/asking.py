"""What is needed to ask a model for something in a fixed form. The model itself is handed in by whoever runs the city."""

from __future__ import annotations

import json
from typing import Any


def is_away(error: BaseException) -> bool:
    """The model couldn't be asked, or its answer couldn't be used. Known by name, because this package doesn't import
    a model."""
    return any(c.__name__ in ("ModelAway", "ModelError") for c in type(error).__mro__)


def shape(**properties: Any) -> dict[str, Any]:
    """A form. The model fills it in this order."""
    return {
        "type": "object",
        "properties": properties,
        "required": list(properties),
        "additionalProperties": False,
    }


def text(limit: int) -> dict[str, Any]:
    """Room for twice what is kept. At the form's own end a model is cut in the middle of a word and tends to go on with
    its JSON inside the text; ``filters.clean`` cuts after a whole sentence."""
    return {"type": "string", "maxLength": 2 * limit}


def as_data(**values: Any) -> str:
    return json.dumps({k: v for k, v in values.items() if v}, ensure_ascii=False)
