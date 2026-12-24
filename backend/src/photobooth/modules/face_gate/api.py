"""FastAPI routes for Photobooth-APOE Face Gate (booth + admin)."""

from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel, Field

from photobooth.core.admin_gate import require_admin
from photobooth.core.web import provide, require_device
from photobooth.modules.face_gate.service import FaceGateService

GateSvc = Annotated[FaceGateService, Depends(provide(FaceGateService))]

booth_face_gate_router = APIRouter(
    prefix="/api/booth/face-gate",
    tags=["face-gate"],
    dependencies=[Depends(require_device)],
    include_in_schema=False,
)
admin_face_gate_router = APIRouter(
    prefix="/api/admin/face-gate",
    tags=["face-gate"],
    dependencies=[Depends(require_device), Depends(require_admin)],
    include_in_schema=False,
)


class CheckRequest(BaseModel):
    camera: str = ""


class BypassRequest(BaseModel):
    code: str = Field(min_length=1, max_length=64)


class PlayReport(BaseModel):
    play_id: str = Field(min_length=1, max_length=64)
    event: Literal["start", "end"]
    players: list[Annotated[str, Field(min_length=1, max_length=64)]] = Field(
        default_factory=list, max_length=8
    )
    guessed: bool = False


class FaceGateConfigUpdate(BaseModel):
    enabled: bool | None = None
    mode: Literal["auto", "hub", "direct"] | None = None
    hub_url: str | None = None
    direct_url: str | None = None
    enroll_url: str | None = None
    staff_bypass_code: str | None = None
    seconds_window: float | None = Field(default=None, ge=1.0, le=120.0)
    zone: str | None = Field(default=None, max_length=80)


@booth_face_gate_router.get("/status")
def booth_face_gate_status(svc: GateSvc) -> dict[str, object]:
    return svc.public_config()


@booth_face_gate_router.post("/check")
def booth_face_gate_check(body: CheckRequest, svc: GateSvc) -> dict[str, object]:
    return svc.check_access(camera=body.camera).to_dict()


@booth_face_gate_router.post("/bypass")
def booth_face_gate_bypass(body: BypassRequest, svc: GateSvc) -> dict[str, object]:
    return svc.verify_bypass(body.code).to_dict()


@booth_face_gate_router.get("/players")
def booth_face_gate_players(svc: GateSvc) -> dict[str, object]:
    return svc.players()


@booth_face_gate_router.post("/plays")
def booth_face_gate_play(body: PlayReport, svc: GateSvc) -> dict[str, object]:
    return {"ok": svc.report_play(body.play_id, body.event, body.players, body.guessed)}


@admin_face_gate_router.get("/config")
def admin_get_face_gate_config(svc: GateSvc) -> dict[str, object]:
    return svc.public_config()


@admin_face_gate_router.get("/places")
def admin_face_gate_places(svc: GateSvc) -> dict[str, object]:
    return svc.places()


@admin_face_gate_router.put("/config")
def admin_put_face_gate_config(body: FaceGateConfigUpdate, svc: GateSvc) -> dict[str, object]:
    cfg = svc.save_config(body.model_dump(exclude_none=True))
    return svc.public_config(cfg)


@admin_face_gate_router.get("/stats")
def admin_face_gate_stats(svc: GateSvc) -> dict[str, object]:
    return svc.stats_summary()


@admin_face_gate_router.get("/stats.csv")
def admin_face_gate_stats_csv(svc: GateSvc) -> Response:
    return Response(
        content=svc.export_csv().encode("utf-8-sig"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="photobooth_face_gate_stats.csv"'},
    )
