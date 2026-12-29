"""Connecting Google Drive again keeps the booth's main folder instead of making a new one."""

from __future__ import annotations

import json
import threading
from collections.abc import Callable
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener, urlopen

import pytest

from photobooth.modules.delivery import drive_oauth
from photobooth.modules.delivery.drive import DriveError, GoogleDrive
from photobooth.modules.delivery.drive_setup import LocalDriveSetup
from tests.integration.test_drive_setup_api import KEY, settle


class FakeGoogle:
    """Drive folders per account. An account sees only its own, as with the drive.file scope."""

    def __init__(self) -> None:
        self.account = "studio"
        self.folders: dict[str, str] = {}
        self.problem: DriveError | None = None

    def allocate(self, _count: int) -> list[str]:
        return [f"folder-{len(self.folders) + 1}"]

    def folder(self, file_id: str, _name: str, _parent: str | None = None) -> None:
        self.folders[file_id] = self.account

    def check_root(self, file_id: str) -> None:
        if self.problem:
            raise self.problem
        if self.folders.get(file_id) != self.account:
            raise DriveError("Google Drive: check failed (HTTP 404)", 404)


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *_args: Any, **_kwargs: Any) -> Request | None:
        return None


def _approve(login_url: str) -> None:
    """What the organizer's browser does: open the sign-in link and come back with a code."""
    from urllib.error import HTTPError

    with pytest.raises(HTTPError) as redirect:
        build_opener(_NoRedirect).open(login_url)
    query = parse_qs(urlsplit(redirect.value.headers["Location"]).query)
    answer = urlencode({"state": query["state"][0], "code": "synthetic"})
    urlopen(f"{query['redirect_uri'][0]}?{answer}").read()  # noqa: S310 - loopback


@pytest.fixture
def google(monkeypatch: pytest.MonkeyPatch) -> FakeGoogle:
    fake = FakeGoogle()
    monkeypatch.setattr(drive_oauth, "GoogleDrive", lambda _credentials: fake)
    monkeypatch.setattr(
        drive_oauth,
        "exchange_token",
        lambda _form: {"refresh_token": "synthetic", "scope": drive_oauth.DRIVE_SCOPE},
    )
    browser: Callable[[str], None] = lambda url: threading.Thread(  # noqa: E731
        target=_approve, args=(url,)
    ).start()
    monkeypatch.setattr(drive_oauth.webbrowser, "open", browser)
    return fake


def sign_in(setup: LocalDriveSetup) -> str | None:
    """Connect with the saved key and no folder link; the main folder's ID, or None if refused."""
    setup.connect("" if setup.status().client_saved else KEY, "")
    if settle(setup, 1000) != "connected":
        return None
    return (setup.status().folder_url or "").rsplit("/", 1)[-1]


def test_connecting_again_keeps_the_folder(tmp_path: Path, google: FakeGoogle) -> None:
    setup = LocalDriveSetup(tmp_path)
    first = sign_in(setup)
    assert sign_in(setup) == first  # Reconnect
    off = setup.disconnect()
    assert (off.connected, off.folder_url) == (
        False,
        f"https://drive.google.com/drive/folders/{first}",
    )
    assert sign_in(setup) == first  # Disconnect, then connect
    assert list(google.folders) == [first]


def test_each_account_gets_its_own_folder_back(tmp_path: Path, google: FakeGoogle) -> None:
    setup = LocalDriveSetup(tmp_path)
    studio = sign_in(setup)
    setup.disconnect()
    google.account = "other"
    other = sign_in(setup)
    assert other != studio
    setup.disconnect()
    google.account = "studio"
    assert sign_in(setup) == studio
    assert len(google.folders) == 2


def test_reconnect_with_another_account_is_refused(tmp_path: Path, google: FakeGoogle) -> None:
    setup = LocalDriveSetup(tmp_path)
    sign_in(setup)
    before = (tmp_path / "google-drive.json").read_text(encoding="utf-8")
    google.account = "other"
    assert sign_in(setup) is None
    assert "Google account used before" in (setup.status().error or "")
    assert (tmp_path / "google-drive.json").read_text(encoding="utf-8") == before
    assert len(google.folders) == 1


@pytest.mark.parametrize(
    "problem",
    [
        DriveError("Restore the APOE Photobooth folder in Google Drive and try again"),
        DriveError("Google Drive: check could not be completed"),
        DriveError("Google Drive: check failed (HTTP 500)", 500),
    ],
)
def test_a_folder_that_cannot_be_used_now_is_not_replaced(
    tmp_path: Path, google: FakeGoogle, problem: DriveError
) -> None:
    setup = LocalDriveSetup(tmp_path)
    first = sign_in(setup)
    setup.disconnect()
    google.problem = problem
    assert sign_in(setup) is None
    assert setup.status().error == str(problem)
    google.problem = None
    assert sign_in(setup) == first
    assert len(google.folders) == 1


def test_disconnect_forgets_the_account(tmp_path: Path, google: FakeGoogle) -> None:
    setup = LocalDriveSetup(tmp_path)
    first = sign_in(setup)
    setup.disconnect()
    assert not (tmp_path / "google-drive.json").exists()
    kept = json.loads((tmp_path / "google-drive-past-folders.json").read_text(encoding="utf-8"))
    assert kept == {"roots": [first]}


def test_a_broken_connection_file_can_still_be_disconnected(tmp_path: Path) -> None:
    (tmp_path / "google-drive.json").write_text("not json", encoding="utf-8")
    off = LocalDriveSetup(tmp_path).disconnect()
    assert (off.state, off.folder_url) == ("off", None)


@pytest.mark.parametrize("role", ["reader", "writer"])
def test_a_visit_open_through_the_shared_main_folder_is_not_shared_twice(
    monkeypatch: pytest.MonkeyPatch, role: str
) -> None:
    asked: list[str] = []

    def answer(_self: GoogleDrive, _url: str, *, operation: str, **_kwargs: Any) -> dict[str, Any]:
        asked.append(operation)
        return {"permissions": [{"type": "anyone", "role": role, "allowFileDiscovery": False}]}

    monkeypatch.setattr(GoogleDrive, "_request", answer)
    GoogleDrive({}).share_visit("visit-folder")
    assert asked == ["check folder sharing"]
