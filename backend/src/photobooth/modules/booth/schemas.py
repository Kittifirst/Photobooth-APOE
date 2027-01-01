"""Booth API schemas (participant-safe: no files, storage or frame origin)."""

from __future__ import annotations

from dataclasses import replace
from typing import Annotated, Literal, cast

from pydantic import BaseModel, Field

from photobooth.core.start_notice import StartNotice
from photobooth.modules.booth.domain import (
    BoothFrame,
    Footer,
    FrameMenu,
    FramePlan,
    PhotoSlot,
    StartScreen,
    WaitLook,
)

FrameIdField = Annotated[
    str, Field(pattern=r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
]


class PhotoSlotResponse(BaseModel):
    """The shape of one photo in the finished output, so the booth can show that exact frame."""

    width: int = Field(description="Slot width in template pixels", examples=[810])
    height: int = Field(description="Slot height in template pixels", examples=[540])

    @classmethod
    def of(cls, slot: PhotoSlot) -> PhotoSlotResponse:
        return cls(width=slot.width, height=slot.height)


class FramePlanResponse(BaseModel):
    frame_id: str
    template_key: str
    layout_label: str = Field(examples=["2\u00d76"])
    captures: int = Field(description="Photos taken in the session")
    outputs: int = Field(description="Prints/strips made from them")
    photos_per_output: int
    output_capture_groups: list[list[int]]
    output_label: str | None = Field(description="e.g. '2 strips'; null for a single output")
    photo_slot: PhotoSlotResponse
    shot_slots: list[PhotoSlotResponse]

    @classmethod
    def of(cls, plan: FramePlan) -> FramePlanResponse:
        return cls(
            frame_id=plan.frame_id,
            template_key=plan.template_key,
            layout_label=plan.layout_label,
            captures=plan.captures,
            outputs=plan.outputs,
            photos_per_output=plan.photos_per_output,
            output_capture_groups=[list(group) for group in plan.output_capture_groups],
            output_label=plan.output_label,
            photo_slot=PhotoSlotResponse.of(plan.photo_slot),
            shot_slots=[PhotoSlotResponse.of(slot) for slot in plan.shot_slots],
        )


class BoothFrameResponse(BaseModel):
    id: str
    name: str
    preview_url: str
    plan: FramePlanResponse
    category: str = ""

    @classmethod
    def of(cls, frame: BoothFrame) -> BoothFrameResponse:
        return cls(
            id=frame.frame_id,
            name=frame.name,
            preview_url=f"/api/booth/frames/{frame.frame_id}/preview.jpg?v={frame.version}",
            plan=FramePlanResponse.of(frame.plan),
            category=frame.category,
        )


class StartScreenResponse(BaseModel):
    """Presentation data of the participant start screen, nothing else."""

    start_button_text: str
    title: str = ""
    subtitle: str = ""
    notice: StartNotice = Field(default_factory=StartNotice)
    logo_url: str | None = Field(description="The event logo, or null for the neutral mark")
    background_url: str | None = Field(description="The event background, or null for none")
    notice_image_url: str | None = Field(
        default=None, description="Optional uploaded Start-screen notice image, or null"
    )

    @classmethod
    def of(cls, screen: StartScreen) -> StartScreenResponse:
        def url(kind: str, version: str | None) -> str | None:
            return None if version is None else f"/api/booth/start/{kind}?v={version}"

        return cls(
            start_button_text=screen.start_text,
            title=screen.title,
            subtitle=screen.subtitle,
            notice=replace(screen.notice, image_asset_id=None),
            logo_url=url("logo", screen.logo_version),
            background_url=url("background", screen.background_version),
            notice_image_url=url("notice", screen.notice_image_version),
        )


class FooterResponse(BaseModel):
    """The client's mark in the band at the bottom of the booth screens."""

    mode: Literal["text", "image", "none"]
    text: str
    image_url: str | None = Field(description="The uploaded mark when mode is image")
    height_pct: int = Field(description="Height of the mark as a share of the screen height")

    @classmethod
    def of(cls, footer: Footer) -> FooterResponse:
        image = None
        if footer.image_version is not None:
            image = f"/api/booth/start/footer?v={footer.image_version}"
        mode = cast(Literal["text", "image", "none"], footer.mode)
        return cls(mode=mode, text=footer.text, image_url=image, height_pct=footer.height_pct)


class WaitLookResponse(BaseModel):
    """Letters and words of the waiting screens (an empty word: the standard one)."""

    font: Literal["mitr", "mali", "k2d", "pacifico"]
    text_color: str
    frame: Literal["none", "line", "fill"]
    frame_color: str
    year_from: str
    year_to: str
    greeting: str
    wishes: list[str] = Field(description="The gift box's cards: smile, trophy, heart, apple")
    show_photo: bool = Field(
        description="Snowman, gift box and carousel: the guest's photo comes out last"
    )
    almost: str = Field(description="The carousel: words once the photo is nearly ready")
    love_greeting: str = Field(description="The carousel: the greeting at the end")
    sign: str = Field(description="The carousel's sign")
    santa_greeting: str = Field(default="", description="Santa: the greeting at the end")
    santa_call: str = Field(default="", description="Santa: the call in its speech bubble")
    countdown: list[str] = Field(
        default_factory=lambda: ["", "", ""], description="The snowman's three countdown steps"
    )

    @classmethod
    def of(cls, look: WaitLook) -> WaitLookResponse:
        return cls(
            font=cast(Literal["mitr", "mali", "k2d", "pacifico"], look.font),
            text_color=look.text_color,
            frame=cast(Literal["none", "line", "fill"], look.frame),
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


class FrameMenuResponse(BaseModel):
    frames: list[BoothFrameResponse] = Field(description="Offered frames in a stable order")
    layouts: list[str] = Field(description="Layouts with at least one offered frame")
    allow_surprise_me: bool
    theme: dict[str, str] = Field(description="Event theme tokens for the participant screens")
    start_screen: StartScreenResponse
    countdown_seconds: int = Field(description="Seconds counted down before each photo")
    footer: FooterResponse
    wait_text: str = Field(
        default="", description="Words above the waiting animation (empty: none)"
    )
    wait_style: Literal["santa", "snowman", "gift", "valentine"] = Field(
        default="santa", description="The waiting screen while the photos are made"
    )
    wait_background_url: str | None = Field(
        default=None, description="A picture or GIF behind the waiting screen, or null for none"
    )
    wait_middle_url: str | None = Field(
        default=None, description="A picture or GIF behind the scene, in front of the background"
    )
    wait_front_url: str | None = Field(
        default=None, description="A picture or GIF on top of the whole waiting scene"
    )
    wait_look: WaitLookResponse
    page_zoom_locked: bool = Field(default=True, description="Keep the booth page from zooming")
    camera_zoom_mode: Literal["off", "fixed", "guest"] = Field(
        default="off", description="Who sets how close the photos are"
    )
    camera_zoom: float = Field(default=1.0, description="The camera zoom when the mode is fixed")

    @classmethod
    def of(cls, menu: FrameMenu) -> FrameMenuResponse:
        return cls(
            frames=[BoothFrameResponse.of(frame) for frame in menu.frames],
            layouts=menu.layouts,
            allow_surprise_me=menu.allow_surprise_me,
            theme=dict(menu.theme_tokens),
            start_screen=StartScreenResponse.of(menu.start_screen),
            countdown_seconds=menu.countdown_seconds,
            footer=FooterResponse.of(menu.footer),
            wait_text=menu.wait_text,
            page_zoom_locked=menu.page_zoom_locked,
            camera_zoom_mode=cast(Literal["off", "fixed", "guest"], menu.camera_zoom_mode),
            camera_zoom=menu.camera_zoom,
            wait_style=cast(Literal["santa", "snowman", "gift", "valentine"], menu.wait_style),
            wait_background_url=(
                None
                if menu.wait_background_version is None
                else f"/api/booth/start/wait?v={menu.wait_background_version}"
            ),
            wait_middle_url=(
                None
                if menu.wait_middle_version is None
                else f"/api/booth/start/wait_middle?v={menu.wait_middle_version}"
            ),
            wait_front_url=(
                None
                if menu.wait_front_version is None
                else f"/api/booth/start/wait_front?v={menu.wait_front_version}"
            ),
            wait_look=WaitLookResponse.of(menu.wait_look),
        )
