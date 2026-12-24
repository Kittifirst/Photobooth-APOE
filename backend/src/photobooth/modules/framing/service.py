"""Finding the faces in one still from the booth camera."""

from __future__ import annotations

from photobooth.modules.framing.domain import (
    MAX_STILL_BYTES,
    FaceBox,
    FaceFinder,
    StillRefusedError,
)


class FramingService:
    def __init__(self, finder: FaceFinder) -> None:
        self._finder = finder

    def faces(self, data: bytes) -> list[FaceBox]:
        """The faces in this still, biggest first. Nothing is kept."""
        if not data:
            raise StillRefusedError("the still is empty")
        if len(data) > MAX_STILL_BYTES:
            raise StillRefusedError("the still is too large")
        return sorted(self._finder.find(data), key=lambda face: face.h, reverse=True)
