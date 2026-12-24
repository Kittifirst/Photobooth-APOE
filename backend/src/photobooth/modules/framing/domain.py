"""What a face finder reports: where each face is, as shares of the picture (0 to 1)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol

# A still from the live preview is small; anything larger is not what this is for.
MAX_STILL_BYTES = 2 * 1024 * 1024


@dataclass(frozen=True)
class FaceBox:
    """One face: left, top, width and height as shares of the picture, and how sure it is."""

    x: float
    y: float
    w: float
    h: float
    score: float


class StillRefusedError(ValueError):
    """The bytes are not a picture this booth can look at."""


class FaceFinder(Protocol):
    def find(self, data: bytes) -> list[FaceBox]:
        """Every face in one JPEG or PNG still (raises StillRefusedError if it is not one)."""
        ...
