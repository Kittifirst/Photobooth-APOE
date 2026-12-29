"""Connect Google Drive from the admin page (paired device + admin session).

- GET  /api/admin/drive           is Drive connected, or is a sign-in waiting
- POST /api/admin/drive/connect   keep the Desktop OAuth key file and open Google's sign-in
- PUT  /api/admin/drive/wifi-note what guests read when only the Wi-Fi QR works

No key, token or file path is ever sent back.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import asdict
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field

from photobooth.core.admin_gate import require_admin
from photobooth.core.web import provide, require_device
from photobooth.modules.delivery.drive import WIFI_NOTE_MAX
from photobooth.modules.delivery.drive_setup_domain import (
    DriveSetup,
    DriveSetupBusyError,
    DriveSetupRefusedError,
    DriveSetupStatus,
)

router = APIRouter(
    prefix="/api/admin/drive",
    tags=["admin-drive"],
    dependencies=[Depends(require_device), Depends(require_admin)],
)

Setup = Annotated[DriveSetup, Depends(provide(DriveSetup))]


class DriveConnectBody(BaseModel):
    client_json: str = Field(default="", max_length=20_000)
    folder_url: str = Field(default="", max_length=500)


class DriveStatusResponse(BaseModel):
    state: str
    connected: bool
    client_saved: bool
    login_url: str | None
    folder_url: str | None
    error: str | None
    event_folders: dict[str, str]
    wifi_note: str
    wifi_note_default: str


class WifiNoteBody(BaseModel):
    text: str = Field(default="", max_length=WIFI_NOTE_MAX)


class DriveEventFolderBody(BaseModel):
    folder_url: str = Field(default="", max_length=500)


def _answer(value: DriveSetupStatus, response: Response) -> DriveStatusResponse:
    response.headers["Cache-Control"] = "no-store"
    return DriveStatusResponse(**asdict(value))


@router.get("", response_model=DriveStatusResponse)
def drive_status(setup: Setup, response: Response) -> DriveStatusResponse:
    return _answer(setup.status(), response)


def _change(action: Callable[[], DriveSetupStatus], response: Response) -> DriveStatusResponse:
    try:
        return _answer(action(), response)
    except DriveSetupRefusedError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)) from exc
    except DriveSetupBusyError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, detail=str(exc)) from exc


@router.post("/connect", response_model=DriveStatusResponse)
def drive_connect(body: DriveConnectBody, setup: Setup, response: Response) -> DriveStatusResponse:
    return _change(lambda: setup.connect(body.client_json, body.folder_url), response)


@router.post("/disconnect", response_model=DriveStatusResponse)
def drive_disconnect(setup: Setup, response: Response) -> DriveStatusResponse:
    return _change(setup.disconnect, response)


@router.put("/wifi-note", response_model=DriveStatusResponse)
def drive_wifi_note(body: WifiNoteBody, setup: Setup, response: Response) -> DriveStatusResponse:
    return _change(lambda: setup.set_wifi_note(body.text), response)


@router.put("/events/{event_id}", response_model=DriveStatusResponse)
def drive_event_folder(
    event_id: UUID, body: DriveEventFolderBody, setup: Setup, response: Response
) -> DriveStatusResponse:
    return _change(lambda: setup.set_event_folder(str(event_id), body.folder_url), response)
