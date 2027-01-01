"""Booth domain: what participants may choose and the plan a chosen frame implies.

Only what the active Event Profile offers is visible here, in its order. Nothing about files,
storage or whether a frame is built-in or uploaded reaches participants.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from typing import Literal, Protocol

from photobooth.core.start_notice import StartNotice


class BoothError(Exception):
    """Base error for participant booth operations."""


class NoActiveEventError(BoothError):
    def __init__(self) -> None:
        super().__init__("no event is active on this booth yet")


class PreviewBusyError(BoothError):
    """The renderer is busy; the participant screen retries shortly."""


class PreviewFailedError(BoothError):
    """The sample output could not be rendered."""


class ImageNotSetError(BoothError):
    def __init__(self, kind: str) -> None:
        super().__init__(f"the active event has no {kind} image")


StartImageKind = Literal[
    "logo", "background", "footer", "wait", "wait_middle", "wait_front", "notice"
]
# The stored picture's own kind: the bottom mark is an uploaded logo too.
AssetKind = Literal["logo", "background", "wait"]
DEFAULT_START_TEXT = "Start"


class FrameNotOfferedError(BoothError):
    def __init__(self, frame_id: str) -> None:
        super().__init__(f"frame {frame_id} is not offered by the active event")


@dataclass(frozen=True)
class PhotoSlot:
    """The shape of one photo in the finished output, in template pixels.

    The booth screen shows the camera in exactly this shape, so a participant sees the picture
    that will be kept rather than a wider view that is cropped away later.
    """

    width: int
    height: int


@dataclass(frozen=True)
class FramePlan:
    """What choosing this frame means for the session: captures and outputs."""

    frame_id: str
    template_key: str
    layout_label: str  # e.g. "2x6" written with a multiplication sign
    captures: int
    outputs: int
    photos_per_output: int
    output_capture_groups: tuple[tuple[int, ...], ...]
    photo_slot: PhotoSlot
    shot_slots: tuple[PhotoSlot, ...]  # the slot shape of each shot, shot 1 first

    @property
    def output_label(self) -> str | None:
        """Only mentioned when a session makes more than one output."""
        if self.outputs <= 1:
            return None
        noun = "strips" if self.template_key.startswith("strip") else "prints"
        return f"{self.outputs} {noun}"


@dataclass(frozen=True)
class BoothFrame:
    frame_id: str
    name: str
    version: str  # changes when the frame file changes (cache key for its preview)
    plan: FramePlan
    category: str = ""


@dataclass(frozen=True)
class StartScreen:
    """The participant start screen: background, logo, Start button and notice.

    Image versions change with the image content (cache keys); None means "not set" or
    "no longer available", and the screen falls back (theme colour, neutral mark).
    """

    start_text: str
    logo_version: str | None
    background_version: str | None
    notice: StartNotice = field(default_factory=StartNotice)
    title: str = ""
    subtitle: str = ""
    notice_image_version: str | None = None


@dataclass(frozen=True)
class Footer:
    """The client's mark in the band at the bottom of every booth screen."""

    mode: str  # text, image or none (an image that is no longer available falls back to text)
    text: str
    image_version: str | None
    height_pct: int


@dataclass(frozen=True)
class WaitLook:
    """Letters and words of the waiting screens (an empty word: the standard one)."""

    font: str = "mitr"
    text_color: str = "#FFF2D9"
    frame: str = "none"  # none, line or fill
    frame_color: str = "#F5B83D"
    year_from: str = ""
    year_to: str = ""
    greeting: str = ""
    wishes: tuple[str, ...] = ("", "", "", "")
    show_photo: bool = True
    almost: str = ""  # the Valentine carousel
    love_greeting: str = ""
    sign: str = ""
    santa_greeting: str = ""  # Santa
    santa_call: str = ""
    countdown: tuple[str, ...] = ("", "", "")  # the snowman


@dataclass(frozen=True)
class FrameMenu:
    frames: tuple[BoothFrame, ...]
    allow_surprise_me: bool  # already false when fewer than two frames are offered
    theme_tokens: Mapping[str, str]
    start_screen: StartScreen
    countdown_seconds: int
    footer: Footer = Footer("none", "", None, 10)
    wait_text: str = ""  # the words above the waiting animation (empty: none)
    wait_style: str = "santa"  # the waiting animation the event chose
    wait_background_version: str | None = None  # the picture behind it (None: its own sky)
    wait_middle_version: str | None = None  # behind the scene, in front of the background
    wait_front_version: str | None = None  # on top of the whole scene
    wait_look: WaitLook = WaitLook()
    page_zoom_locked: bool = True
    camera_zoom_mode: str = "off"  # "off" | "fixed" | "guest"
    camera_zoom: float = 1.0
    start_notice: StartNotice = field(default_factory=StartNotice)

    @property
    def layouts(self) -> list[str]:
        seen: list[str] = []
        for frame in self.frames:
            if frame.plan.template_key not in seen:
                seen.append(frame.plan.template_key)
        return seen


@dataclass(frozen=True)
class EventOffer:
    """The active profile's participant-facing choices (from the event_profiles module)."""

    layouts: Sequence[str]  # photo sizes: every valid frame of these is offered
    allow_surprise_me: bool
    theme_tokens: Mapping[str, str]
    start_button_text: str = DEFAULT_START_TEXT
    logo_asset_id: str | None = None
    background_asset_id: str | None = None
    countdown_seconds: int = 5
    hidden_frames: Sequence[str] = ()  # frames of those sizes this event does not show
    footer_mode: str = "text"  # the bottom band: the client's words, its picture, or nothing
    footer_text: str = "a Place on earth ."
    footer_logo_asset_id: str | None = None
    footer_height_pct: int = 10
    wait_text: str = ""
    wait_style: str = "santa"
    wait_background_asset_id: str | None = None
    wait_middle_asset_id: str | None = None
    wait_front_asset_id: str | None = None
    wait_look: WaitLook = WaitLook()
    page_zoom_locked: bool = True
    camera_zoom_mode: str = "off"  # "off" | "fixed" | "guest"
    camera_zoom: float = 1.0
    start_notice: StartNotice = field(default_factory=StartNotice)
    title: str = ""
    subtitle: str = ""


@dataclass(frozen=True)
class OfferedFrame:
    """A frame as the booth may describe it (from the frames module)."""

    frame_id: str
    name: str
    template_key: str
    template_version: int
    sha256: str
    category: str = ""


@dataclass(frozen=True)
class LayoutFacts:
    width_in: float
    height_in: float
    captures: int
    outputs: int
    photos_per_output: int
    output_capture_groups: tuple[tuple[int, ...], ...]
    photo_slot: PhotoSlot
    shot_slots: tuple[PhotoSlot, ...] = ()


@dataclass(frozen=True)
class EventImage:
    data: bytes
    media_type: str
    version: str


class EventImages(Protocol):
    """The active event's logo/background (from the assets module). None when unavailable."""

    def version(self, asset_id: str, kind: AssetKind) -> str | None: ...

    def image(self, asset_id: str, kind: AssetKind) -> EventImage | None: ...


class ActiveEvent(Protocol):
    """The event the booth runs, or (for the Admin test) a saved profile read by its id."""

    def offer(self, profile_id: str | None = None) -> EventOffer | None: ...


class FrameDirectory(Protocol):
    def offered(self, layouts: Sequence[str], hidden: Sequence[str] = ()) -> list[OfferedFrame]:
        """Every valid frame of these layouts, in a stable order (layouts first)."""
        ...


class LayoutDirectory(Protocol):
    def facts(self, template_key: str, version: int) -> LayoutFacts | None: ...


def layout_label(width_in: float, height_in: float) -> str:
    def number(value: float) -> str:
        value = round(value, 1)  # a frame uploaded at any size may be 3.6133 in wide
        return str(int(value)) if float(value).is_integer() else f"{value:g}"

    return f"{number(width_in)}\u00d7{number(height_in)}"  # 2 by 6 style label
