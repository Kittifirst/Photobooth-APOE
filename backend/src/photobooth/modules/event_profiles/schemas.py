"""Event Profile API schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field

from photobooth.core.start_notice import StartNotice
from photobooth.modules.event_profiles.domain import (
    COUNTDOWN_MAX_S,
    COUNTDOWN_MIN_S,
    COUNTDOWN_SECONDS,
    DECORATE_MAX_S,
    DECORATE_MIN_S,
    DECORATE_SECONDS,
    FOOTER_HEIGHT_MAX,
    FOOTER_HEIGHT_MIN,
    FOOTER_HEIGHT_PCT,
    FOOTER_TEXT,
    FOOTER_TEXT_MAX,
    INACTIVITY_MAX_S,
    INACTIVITY_MIN_S,
    MAX_LAYOUTS,
    RETAKES_MAX,
    RETAKES_MIN,
    RETAKES_PER_PHOTO,
    WAIT_CALL_MAX,
    WAIT_COUNT_MAX,
    WAIT_COUNTS,
    WAIT_GREETING_MAX,
    WAIT_TEXT_MAX,
    WAIT_WISH_MAX,
    WAIT_WISHES,
    WAIT_YEAR_MAX,
    CameraZoom,
    DeliveryMode,
    EventProfile,
    FooterMode,
    ProfileSettings,
    RetakeLimit,
    RetakeMode,
    ShotAdvance,
    WaitFont,
    WaitFrame,
    WaitLook,
    WaitStyle,
)
from photobooth.modules.themes.domain import (
    PALETTE_MAX,
    TOKEN_KEYS,
    EventTheme,
    ThemeSource,
    default_theme,
)

Color = Annotated[str, Field(pattern=r"^#[0-9A-Fa-f]{6}$", examples=["#2F6FD6"])]
AssetId = Annotated[
    str, Field(pattern=r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
]
LayoutKey = Annotated[str, Field(pattern=r"^[a-z0-9_]{1,64}$")]
FrameId = Annotated[str, Field(pattern=r"^[0-9a-f-]{36}$")]
TokenKey = Annotated[str, Field(pattern=r"^[a-z_]{1,40}$")]


class EventThemeBody(BaseModel):
    """Complete event theme: one colour per semantic token (every key in `tokens` is required)."""

    model_config = ConfigDict(extra="forbid")

    tokens: dict[TokenKey, Color] = Field(
        min_length=len(TOKEN_KEYS),
        max_length=len(TOKEN_KEYS),
        description="Every semantic token, e.g. background, primary_bg, primary_text, ...",
    )
    source: ThemeSource = ThemeSource.CUSTOM
    preset: str | None = Field(default=None, max_length=40)
    palette: list[Color] = Field(
        default_factory=list,
        max_length=PALETTE_MAX,
        description="Swatches extracted from the background image (source=extracted)",
    )

    text_outline: Color | None = None
    countdown_colour: Color | None = None
    countdown_outline: Color | None = None

    def to_domain(self) -> EventTheme:
        return EventTheme(
            tokens=dict(self.tokens),
            source=self.source,
            preset=self.preset,
            palette=tuple(self.palette),
            text_outline=self.text_outline,
            countdown_colour=self.countdown_colour,
            countdown_outline=self.countdown_outline,
        )

    @classmethod
    def of(cls, theme: EventTheme) -> EventThemeBody:
        return cls(
            tokens=dict(theme.tokens),
            source=theme.source,
            preset=theme.preset,
            palette=list(theme.palette),
            text_outline=theme.text_outline,
            countdown_colour=theme.countdown_colour,
            countdown_outline=theme.countdown_outline,
        )


class WaitLookBody(BaseModel):
    """Letters and words of every waiting screen. An empty word means the standard one."""

    model_config = ConfigDict(extra="forbid")

    font: WaitFont = Field(default=WaitFont.MITR, description="Letters of the words (wait_text)")
    text_color: Color = "#FFF2D9"
    frame: WaitFrame = Field(default=WaitFrame.NONE, description="Around the words")
    frame_color: Color = "#F5B83D"
    year_from: str = Field(default="2026", max_length=WAIT_YEAR_MAX)
    year_to: str = Field(default="2027", max_length=WAIT_YEAR_MAX)
    greeting: str = Field(default="Happy New Year", max_length=WAIT_GREETING_MAX)
    wishes: list[Annotated[str, Field(max_length=WAIT_WISH_MAX)]] = Field(
        default_factory=lambda: list(WaitLook().wishes),
        min_length=WAIT_WISHES,
        max_length=WAIT_WISHES,
        description="The four cards of the gift box: smile, trophy, heart, apple",
    )
    show_photo: bool = Field(
        default=True,
        description="Snowman, gift box and carousel: the guest's photo comes out last",
    )
    almost: str = Field(
        default="Almost Ready",
        max_length=WAIT_GREETING_MAX,
        description="The carousel: words once the photo is nearly ready",
    )
    love_greeting: str = Field(
        default="Happy Valentine's Day",
        max_length=WAIT_GREETING_MAX,
        description="The carousel: the greeting at the end",
    )
    sign: str = Field(
        default="Made with Love", max_length=WAIT_GREETING_MAX, description="The carousel's sign"
    )
    santa_greeting: str = Field(
        default="Merry Christmas",
        max_length=WAIT_GREETING_MAX,
        description="Santa: the greeting at the end",
    )
    santa_call: str = Field(
        default="Ho Ho Ho!",
        max_length=WAIT_CALL_MAX,
        description="Santa: the call in its speech bubble",
    )
    countdown: list[Annotated[str, Field(max_length=WAIT_COUNT_MAX)]] = Field(
        default_factory=lambda: list(WaitLook().countdown),
        min_length=WAIT_COUNTS,
        max_length=WAIT_COUNTS,
        description="The snowman: the three steps its sign counts down",
    )

    def to_domain(self) -> WaitLook:
        return WaitLook(
            font=self.font,
            text_color=self.text_color,
            frame=self.frame,
            frame_color=self.frame_color,
            year_from=self.year_from.strip(),
            year_to=self.year_to.strip(),
            greeting=self.greeting.strip(),
            wishes=tuple(wish.strip() for wish in self.wishes),
            show_photo=self.show_photo,
            almost=self.almost.strip(),
            love_greeting=self.love_greeting.strip(),
            sign=self.sign.strip(),
            santa_greeting=self.santa_greeting.strip(),
            santa_call=self.santa_call.strip(),
            countdown=tuple(step.strip() for step in self.countdown),
        )

    @classmethod
    def of(cls, look: WaitLook) -> WaitLookBody:
        return cls(
            font=look.font,
            text_color=look.text_color,
            frame=look.frame,
            frame_color=look.frame_color,
            year_from=look.year_from,
            year_to=look.year_to,
            greeting=look.greeting,
            wishes=list(look.wishes),
            show_photo=look.show_photo,
            almost=look.almost,
            love_greeting=look.love_greeting,
            sign=look.sign,
            santa_greeting=look.santa_greeting,
            santa_call=look.santa_call,
            countdown=list(look.countdown),
        )


class ProfileSettingsBody(BaseModel):
    """Every field an organizer can set. Unknown fields are refused."""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=1, max_length=120, description="Preparation screen title")
    subtitle: str = Field(default="", max_length=240, description="Preparation screen text")
    start_button_text: str = Field(default="Start", min_length=1, max_length=40)
    start_notice: StartNotice | None = Field(
        default=None,
        description=(
            "Optional Start-screen notice and per-display overrides. "
            "Omit on update to keep existing."
        ),
    )
    logo_asset_id: AssetId | None = None
    background_asset_id: AssetId | None = None
    theme: EventThemeBody | None = Field(
        default=None, description="Omit to use the default preset theme"
    )
    enabled_layouts: list[LayoutKey] | None = Field(
        default=None,
        max_length=MAX_LAYOUTS,
        description=(
            "Photo sizes (layout keys) participants may use; every valid frame of these sizes is "
            "offered. Omit when creating a profile to offer every size."
        ),
    )
    allow_surprise_me: bool = Field(
        default=False, description="Offer a random 'Surprise me' choice (needs two frames)"
    )
    page_zoom_locked: bool = Field(
        default=True, description="The booth screen itself cannot be zoomed"
    )
    camera_zoom_mode: CameraZoom = Field(
        default=CameraZoom.OFF, description="Camera zoom: off, a fixed value, or the guest's choice"
    )
    camera_zoom: float = Field(default=1.0, ge=1.0, le=3.0, description="Used when fixed")
    countdown_seconds: int = Field(
        default=COUNTDOWN_SECONDS,
        ge=COUNTDOWN_MIN_S,
        le=COUNTDOWN_MAX_S,
        strict=True,
        description="Seconds counted down before each photo (whole number)",
    )
    mirror: bool = True
    inactivity_timeout_s: int = Field(default=120, ge=INACTIVITY_MIN_S, le=INACTIVITY_MAX_S)
    retake_mode: RetakeMode = RetakeMode.PER_PHOTO
    retakes_per_photo: int = Field(
        default=RETAKES_PER_PHOTO,
        ge=RETAKES_MIN,
        le=RETAKES_MAX,
        description="How many retakes a guest has: per photo, or for the whole visit "
        "(see retake_limit)",
    )
    retake_limit: RetakeLimit = Field(
        default=RetakeLimit.PER_PHOTO,
        description="per_photo: each photo may be taken again retakes_per_photo times; total: "
        "retakes_per_photo retakes for the whole visit, shared by its photos",
    )
    shot_advance: ShotAdvance = Field(
        default=ShotAdvance.FIRST,
        description="auto: each photo's countdown starts by itself; tap: the guest presses "
        "Start before each photo; first: the guest presses Start once, then the others start "
        "by themselves",
    )
    decorate_seconds: int = Field(
        default=DECORATE_SECONDS,
        ge=DECORATE_MIN_S,
        le=DECORATE_MAX_S,
        description="Seconds a guest has to decorate before the booth moves on",
    )
    hidden_frames: list[FrameId] = Field(
        default_factory=list,
        max_length=500,
        description="Frames of the chosen photo sizes this event does not show",
    )
    footer_mode: FooterMode = Field(
        default=FooterMode.TEXT,
        description="The bottom band of the booth: the client's words, its picture, or nothing",
    )
    footer_text: str = Field(default=FOOTER_TEXT, max_length=FOOTER_TEXT_MAX)
    footer_logo_asset_id: AssetId | None = Field(
        default=None, description="An uploaded logo shown in the bottom band (footer_mode image)"
    )
    footer_height_pct: int = Field(
        default=FOOTER_HEIGHT_PCT,
        ge=FOOTER_HEIGHT_MIN,
        le=FOOTER_HEIGHT_MAX,
        description="Height of the bottom mark as a share of the screen height (%)",
    )
    wait_text: str = Field(
        default="",
        max_length=WAIT_TEXT_MAX,
        description="Words at the top of the screen while the guest waits for the finished "
        "photos (empty: none)",
    )
    wait_style: WaitStyle = Field(
        default=WaitStyle.SANTA,
        description="The waiting screen while the photos are made: santa (Santa delivers the "
        "photo down a chimney), snowman (counts down to the New Year), gift (a gift box "
        "opens) or valentine (a love carousel)",
    )
    wait_background_asset_id: AssetId | None = Field(
        default=None,
        description="An uploaded picture or GIF behind the waiting animation (null: its own sky)",
    )
    wait_middle_asset_id: AssetId | None = Field(
        default=None,
        description="An uploaded picture or GIF behind the scene, in front of the background",
    )
    wait_front_asset_id: AssetId | None = Field(
        default=None,
        description="An uploaded picture or GIF on top of the whole waiting scene",
    )
    wait_look: WaitLookBody = Field(
        default_factory=WaitLookBody,
        description="Letters, colours and words of the waiting screens",
    )
    delivery_mode: DeliveryMode = DeliveryMode.LOCAL_LINK
    retention_policy_id: str | None = Field(
        default=None,
        pattern=r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
        description=(
            "The retention policy its visits keep (frozen in each visit when it starts). Omit: "
            "a new profile takes the default policy, an edit keeps its own."
        ),
    )

    def to_domain(
        self, default_layouts: tuple[str, ...] = (), fallback_notice: StartNotice | None = None
    ) -> ProfileSettings:
        layouts = default_layouts if self.enabled_layouts is None else tuple(self.enabled_layouts)
        return ProfileSettings(
            name=self.name,
            title=self.title,
            subtitle=self.subtitle,
            start_button_text=self.start_button_text,
            start_notice=(
                self.start_notice
                if self.start_notice is not None
                else (fallback_notice if fallback_notice is not None else StartNotice())
            ),
            logo_asset_id=self.logo_asset_id,
            background_asset_id=self.background_asset_id,
            theme=default_theme() if self.theme is None else self.theme.to_domain(),
            enabled_layouts=layouts,
            allow_surprise_me=self.allow_surprise_me,
            page_zoom_locked=self.page_zoom_locked,
            camera_zoom_mode=self.camera_zoom_mode,
            camera_zoom=self.camera_zoom,
            countdown_seconds=self.countdown_seconds,
            mirror=self.mirror,
            inactivity_timeout_s=self.inactivity_timeout_s,
            retake_mode=self.retake_mode,
            retakes_per_photo=self.retakes_per_photo,
            retake_limit=self.retake_limit,
            shot_advance=self.shot_advance,
            decorate_seconds=self.decorate_seconds,
            hidden_frames=tuple(self.hidden_frames),
            footer_mode=self.footer_mode,
            footer_text=self.footer_text.strip(),
            footer_logo_asset_id=self.footer_logo_asset_id,
            footer_height_pct=self.footer_height_pct,
            wait_text=self.wait_text.strip(),
            wait_style=self.wait_style,
            wait_background_asset_id=self.wait_background_asset_id,
            wait_middle_asset_id=self.wait_middle_asset_id,
            wait_front_asset_id=self.wait_front_asset_id,
            wait_look=self.wait_look.to_domain(),
            delivery_mode=self.delivery_mode,
            retention_policy_id=self.retention_policy_id,
        )

    @classmethod
    def of(cls, settings: ProfileSettings) -> ProfileSettingsBody:
        return cls(
            name=settings.name,
            title=settings.title,
            subtitle=settings.subtitle,
            start_button_text=settings.start_button_text,
            start_notice=settings.start_notice,
            logo_asset_id=settings.logo_asset_id,
            background_asset_id=settings.background_asset_id,
            theme=EventThemeBody.of(settings.theme),
            enabled_layouts=list(settings.enabled_layouts),
            allow_surprise_me=settings.allow_surprise_me,
            page_zoom_locked=settings.page_zoom_locked,
            camera_zoom_mode=settings.camera_zoom_mode,
            camera_zoom=settings.camera_zoom,
            countdown_seconds=settings.countdown_seconds,
            mirror=settings.mirror,
            inactivity_timeout_s=settings.inactivity_timeout_s,
            retake_mode=settings.retake_mode,
            retakes_per_photo=settings.retakes_per_photo,
            retake_limit=settings.retake_limit,
            shot_advance=settings.shot_advance,
            decorate_seconds=settings.decorate_seconds,
            hidden_frames=list(settings.hidden_frames),
            footer_mode=settings.footer_mode,
            footer_text=settings.footer_text,
            footer_logo_asset_id=settings.footer_logo_asset_id,
            footer_height_pct=settings.footer_height_pct,
            wait_text=settings.wait_text,
            wait_style=settings.wait_style,
            wait_background_asset_id=settings.wait_background_asset_id,
            wait_middle_asset_id=settings.wait_middle_asset_id,
            wait_front_asset_id=settings.wait_front_asset_id,
            wait_look=WaitLookBody.of(settings.wait_look),
            delivery_mode=settings.delivery_mode,
            retention_policy_id=settings.retention_policy_id,
        )


class ProfileSettingsResponse(ProfileSettingsBody):
    """Stored settings; the theme is always present."""

    theme: EventThemeBody  # narrowed: never omitted in responses
    enabled_layouts: list[LayoutKey]  # narrowed: always the stored list
    start_notice: StartNotice  # narrowed: always present in responses
    retention_policy_id: str | None = None  # the stored policy (never omitted once 0012 ran)


class ProfileUpdateBody(ProfileSettingsBody):
    revision: int = Field(ge=1, description="Revision the edit was based on (optimistic lock)")
    enabled_layouts: list[LayoutKey] = Field(  # required: an edit always sends the full list
        max_length=MAX_LAYOUTS,
        description="Photo sizes (layout keys) participants may use",
    )


class DuplicateBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=80)


class EventProfileResponse(BaseModel):
    id: str
    settings: ProfileSettingsResponse
    is_active: bool
    revision: int
    created_at: datetime
    updated_at: datetime
    deleted_at: datetime | None

    @classmethod
    def of(cls, profile: EventProfile) -> EventProfileResponse:
        return cls(
            id=profile.id,
            settings=ProfileSettingsResponse.of(profile.settings),
            is_active=profile.is_active,
            revision=profile.revision,
            created_at=profile.created_at,
            updated_at=profile.updated_at,
            deleted_at=profile.deleted_at,
        )


class ProblemResponse(BaseModel):
    detail: str
