"""A three-shot visit can download locally and retry a partly uploaded Drive folder."""

import io
import json
import threading
from email import policy
from email.parser import BytesParser
from urllib.parse import urlsplit
from urllib.request import Request

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from photobooth.container import Container
from photobooth.modules.delivery import drive
from photobooth.modules.delivery.qr import SegnoQrEncoder
from photobooth.modules.frames.builtin import builtin_frame_id
from tests.integration.test_booth_sessions import (
    SESSIONS,
    activate,
    booth,
    choose,
    photo,
    send,
    start,
)
from tests.integration.test_outputs_delivery import render


@pytest.mark.parametrize(
    ("url", "seconds"),
    [
        ("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart", 60),
        ("https://www.googleapis.com/drive/v3/files/root?fields=shared", 12),
    ],
)
def test_sending_a_photo_may_take_a_minute(
    url: str, seconds: int, monkeypatch: pytest.MonkeyPatch
) -> None:
    waited: list[float] = []

    def open_url(request: Request, timeout: float) -> io.BytesIO:
        waited.append(timeout)
        return io.BytesIO(b"{}")

    monkeypatch.setattr(drive, "urlopen", open_url)
    assert drive._json_request(Request(url), "save file") == {}  # noqa: S310
    assert waited == [seconds]


def test_three_shots_keep_five_downloads_and_retry_the_same_drive_folder(
    kiosk_client: TestClient, container: Container, monkeypatch: pytest.MonkeyPatch
) -> None:
    layout = "strip_2x6_single"
    admin, device = booth(kiosk_client, container)
    activate(kiosk_client, admin, enabled_layouts=[layout])
    session = start(kiosk_client, device)
    session_id = session["id"]
    endpoint = f"{SESSIONS}/{session_id}"
    chosen = choose(kiosk_client, device, session_id, builtin_frame_id("midnight", layout))
    assert chosen["expected_captures"] == 3
    for shot in range(1, 4):
        assert send(kiosk_client, device, session_id, shot, data=photo(shot)).status_code == 200
    assert kiosk_client.post(f"{endpoint}/finish", headers=device).status_code == 200
    rendered = render(kiosk_client, device, session_id)
    assert rendered.status_code == 200, rendered.text
    finished = rendered.json()
    assert len(finished["outputs"]) == 1

    names = ["photo-01.jpg", "photo-02.jpg", "photo-03.jpg", "framed-01.jpg", "animation.gif"]
    urls = [
        *(f"captures/{shot['capture_id']}.jpg" for shot in finished["shots"]),
        f"outputs/{finished['outputs'][0]['id']}.jpg",
        "animation.gif",
    ]
    downloads = {}
    for name, url in zip(names, urls, strict=True):
        response = kiosk_client.get(f"{endpoint}/{url}", headers=device)
        assert response.status_code == 200
        image = Image.open(io.BytesIO(response.content))
        assert image.format == ("GIF" if name == "animation.gif" else "JPEG")
        if name == "animation.gif":
            assert image.n_frames == 3
        downloads[name] = response.content

    drive.save_json(
        container.settings.config_dir / drive.DRIVE_CONFIG_NAME,
        {
            "client_id": "client",
            "client_secret": "SYNTHETIC-TEST-VALUE",  # a placeholder the secrets guard accepts
            "refresh_token": "refresh",
            "root_id": "studio-root",
        },
    )
    files: dict[str, tuple[str, bytes]] = {}
    # How far the booth's waiting screen sees the upload, each time a photo goes up.
    seen: list[float | None] = []
    tries: list[str] = []
    progress = f"{endpoint}/delivery/progress"
    assert kiosk_client.get(progress, headers=device).json() == {"share": None}
    folder_created = False
    shared = False
    allocations = 0

    one_at_a_time = threading.Lock()
    lost: list[str] = []

    def google(request: Request, operation: str) -> dict:
        nonlocal folder_created, shared, allocations
        path = urlsplit(request.full_url).path
        if operation == "authorization":
            return {"access_token": "access", "expires_in": 3600}
        assert request.get_header("Authorization") == "Bearer access"
        if operation == "allocate file IDs":
            allocations += 1
            return {"ids": ["visit-folder", *(f"image-{i}" for i in range(5))]}
        if operation == "check the existing studio folder":
            assert path.endswith("/studio-root")
            return {
                "mimeType": "application/vnd.google-apps.folder",
                "trashed": False,
                "shared": False,
            }
        if operation == "save file" and path.startswith("/upload/"):
            content_type = request.get_header("Content-type")
            assert request.data and content_type
            message = BytesParser(policy=policy.default).parsebytes(
                f"Content-Type: {content_type}\r\n\r\n".encode() + request.data
            )
            metadata, payload = [part.get_payload(decode=True) for part in message.iter_parts()]
            assert metadata and payload
            seen.append(container.upload_progress.share(session_id))
            info = json.loads(metadata)
            assert info["parents"] == ["visit-folder"]
            with one_at_a_time:  # the booth sends several files at once
                tries.append(info["id"])
                if info["id"] in files:
                    raise drive.DriveError("already uploaded", 409)
                files[info["id"]] = (info["name"], payload)
                if len(files) == 2:
                    lost.append(info["id"])
                    raise drive.DriveError("lost response", 503)
            return {}
        if operation == "save file":
            assert request.data
            info = json.loads(request.data)
            assert info["parents"] == ["studio-root"] and info["id"] == "visit-folder"
            if folder_created:
                raise drive.DriveError("already created", 409)
            folder_created = True
            return {}
        if operation == "check folder sharing":
            return {"permissions": []}
        if operation == "share this visit":
            # Drive gets the single photos cut and mirrored like the preview; the booth screen's
            # own copies are cut the same way and mirrored by the page.
            sent = dict(files.values())
            assert sent.keys() == downloads.keys()
            assert sent["framed-01.jpg"] == downloads["framed-01.jpg"]
            for n in range(1, 4):
                name = f"photo-{n:02d}.jpg"
                shown = Image.open(io.BytesIO(downloads[name]))
                assert Image.open(io.BytesIO(sent[name])).size == shown.size
            assert path.endswith("/visit-folder/permissions")
            assert request.data and json.loads(request.data) == {
                "type": "anyone",
                "role": "reader",
                "allowFileDiscovery": False,
            }
            shared = True
            return {}
        assert operation == "get folder link"
        return {"resourceKey": "visit-key"}

    monkeypatch.setattr(drive, "_json_request", google)
    failed = kiosk_client.post(f"{endpoint}/delivery", headers=device)
    assert failed.status_code == 503
    assert not shared and len(files) == 5  # one lost answer does not stop the others
    retried = kiosk_client.post(f"{endpoint}/delivery", headers=device)
    assert retried.status_code == 200, retried.text
    expected_link = "https://drive.google.com/drive/folders/visit-folder?resourcekey=visit-key"
    result = retried.json()
    assert result["url"] == expected_link and result["expires_at"] is None
    assert result["qr_svg"] == SegnoQrEncoder().svg(expected_link)
    assert kiosk_client.post(f"{endpoint}/delivery", headers=device).json() == result
    assert shared and allocations == 1

    # The retry continued: confirmed photos were not sent again, and the one that was saved but
    # whose answer was lost was sent once more and accepted as already there.
    # The first try sends every file; the retry sends only the one Google did not confirm.
    assert sorted(tries[:5]) == [f"image-{i}" for i in range(5)]
    assert tries[5:] == lost
    # The waiting screen only goes forward within a try, by the bytes Drive has so far.
    first, second = seen[:5], seen[5:]
    assert first[0] == drive.SETUP_SHARE and len(second) == 1
    assert second[0] > max(first[0], drive.SETUP_SHARE)
    assert kiosk_client.get(progress, headers=device).json() == {"share": 1.0}
    # Another booth can not see how this visit's upload goes.
    _admin, other = booth(kiosk_client, container)
    assert kiosk_client.get(progress, headers=other).status_code == 404
