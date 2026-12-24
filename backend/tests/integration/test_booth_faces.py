"""The booth asks where the faces are in a still from its camera, to suggest a zoom.

The face finder itself is OpenCV's YuNet; these tests prove the route around it: only a paired
booth may ask, a picture without faces answers an empty list, and bytes that are not a picture
are refused rather than crashing the server.
"""

from __future__ import annotations

import io

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from photobooth.container import Container
from photobooth.modules.framing.domain import FaceBox, StillRefusedError
from photobooth.modules.framing.service import FramingService
from tests.integration.admin_support import adopt_device, device_headers

FACES = "/api/booth/faces"


def still(size: tuple[int, int] = (1280, 720)) -> bytes:
    data = io.BytesIO()
    Image.new("RGB", size, (90, 120, 160)).save(data, "JPEG", quality=85)
    return data.getvalue()


def test_a_booth_hears_that_a_picture_has_no_faces(
    kiosk_client: TestClient, container: Container
) -> None:
    key = adopt_device(kiosk_client, container)
    answer = kiosk_client.post(
        FACES, files={"file": ("still.jpg", still(), "image/jpeg")}, headers=device_headers(key)
    )
    assert answer.status_code == 200, answer.text
    assert answer.json() == {"faces": []}


def test_bytes_that_are_not_a_picture_are_refused(
    kiosk_client: TestClient, container: Container
) -> None:
    key = adopt_device(kiosk_client, container)
    answer = kiosk_client.post(
        FACES,
        files={"file": ("still.jpg", b"not a picture at all", "image/jpeg")},
        headers=device_headers(key),
    )
    assert answer.status_code == 422


def test_only_a_paired_booth_may_ask(kiosk_client: TestClient) -> None:
    answer = kiosk_client.post(FACES, files={"file": ("still.jpg", still(), "image/jpeg")})
    assert answer.status_code == 401


class _Finder:
    def __init__(self, faces: list[FaceBox]) -> None:
        self.faces = faces

    def find(self, data: bytes) -> list[FaceBox]:
        return self.faces


def test_the_biggest_face_comes_first() -> None:
    small = FaceBox(0.1, 0.1, 0.05, 0.08, 0.9)
    big = FaceBox(0.4, 0.3, 0.15, 0.25, 0.95)
    assert FramingService(_Finder([small, big])).faces(b"x") == [big, small]


def test_an_empty_or_huge_still_is_refused() -> None:
    service = FramingService(_Finder([]))
    with pytest.raises(StillRefusedError):
        service.faces(b"")
    with pytest.raises(StillRefusedError):
        service.faces(b"x" * (3 * 1024 * 1024))
