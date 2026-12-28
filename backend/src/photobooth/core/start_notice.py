"""Start-screen notice and display overrides shared by event profiles and the booth."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Literal

DEFAULT_NOTICE = "Research Data Notice\nWe collect data for research when you use this photo booth."
_HEX_COLOR = re.compile(r"#[0-9a-fA-F]{6}")
_UUID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")

NoticeBackgroundMode = Literal["auto", "color", "transparent"]


@dataclass(frozen=True)
class NoticeLayout:
    text: str = DEFAULT_NOTICE
    color: str = "#a81728"
    size: int = 16
    x: int = 100
    y: int = 0
    bg_mode: NoticeBackgroundMode = "auto"
    bg_color: str = "#ffffff"
    border_color: str | None = None
    text_outline: str | None = None
    width_pct: int = 0
    min_height_px: int = 0
    scroll: bool = False

    def __post_init__(self) -> None:
        if len(self.text) > 2000:
            raise ValueError("Notice text must be at most 2000 characters")
        if not _HEX_COLOR.fullmatch(self.color):
            raise ValueError("Notice color must be a six-digit hex color")
        if not 6 <= self.size <= 64:
            raise ValueError("Notice size must be between 6 and 64")
        if not (0 <= self.x <= 100 and 0 <= self.y <= 100):
            raise ValueError("Notice position must be between 0 and 100")
        if self.bg_mode not in ("auto", "color", "transparent"):
            raise ValueError("Notice background mode must be auto, color, or transparent")
        if not _HEX_COLOR.fullmatch(self.bg_color):
            raise ValueError("Notice background color must be a six-digit hex color")
        if self.border_color is not None and not _HEX_COLOR.fullmatch(self.border_color):
            raise ValueError("Notice border color must be a six-digit hex color")
        if self.text_outline is not None and not _HEX_COLOR.fullmatch(self.text_outline):
            raise ValueError("Notice text outline color must be a six-digit hex color")
        if self.width_pct != 0 and not 10 <= self.width_pct <= 100:
            raise ValueError("Notice width must be 0 (auto) or between 10 and 100 percent")
        if self.min_height_px != 0 and not 20 <= self.min_height_px <= 600:
            raise ValueError("Notice minimum height must be 0 (auto) or between 20 and 600 px")


@dataclass(frozen=True)
class StartNotice:
    default: NoticeLayout = field(default_factory=NoticeLayout)
    displays: dict[str, NoticeLayout] = field(default_factory=dict)
    image_asset_id: str | None = None
    header_text: str = "Photobooth"

    def __post_init__(self) -> None:
        if len(self.displays) > 32 or any(not _display_size(key) for key in self.displays):
            raise ValueError("Use up to 32 notice display sizes from 320 to 3840 pixels per side")
        if self.image_asset_id is not None and not _UUID_RE.fullmatch(self.image_asset_id):
            raise ValueError("Notice image_asset_id must be a valid asset UUID")
        if len(self.header_text) > 80 or any(ord(ch) < 32 for ch in self.header_text):
            raise ValueError("Start screen header text must be at most 80 printable characters")


def _display_size(key: str) -> bool:
    match = re.fullmatch(r"([1-9][0-9]{2,3})x([1-9][0-9]{2,3})", key)
    return match is not None and all(320 <= int(side) <= 3840 for side in match.groups())
