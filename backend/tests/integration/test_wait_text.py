"""The waiting screen the organizer chooses (and the words on it) while the photos are made."""

from __future__ import annotations

import json

from fastapi.testclient import TestClient

from photobooth.container import Container
from tests.integration.admin_support import login
from tests.integration.test_profile_sizes import MENU, PROFILES, activate, body, put


def test_an_event_has_no_words_until_the_organizer_writes_some(
    kiosk_client: TestClient, container: Container
) -> None:
    headers = login(kiosk_client, container)
    profile = kiosk_client.post(PROFILES, json=body(), headers=headers).json()
    assert profile["settings"]["wait_text"] == ""
    assert activate(kiosk_client, headers, profile).status_code == 200
    assert kiosk_client.get(MENU).json()["wait_text"] == ""

    profile = kiosk_client.get(f"{PROFILES}/{profile['id']}", headers=headers).json()
    written = put(kiosk_client, headers, profile, wait_text="  ซานต้ากำลังนำรูปมาส่ง 🎅  ")
    assert written.status_code == 200, written.text
    assert written.json()["settings"]["wait_text"] == "ซานต้ากำลังนำรูปมาส่ง 🎅"
    assert kiosk_client.get(MENU).json()["wait_text"] == "ซานต้ากำลังนำรูปมาส่ง 🎅"

    cleared = put(kiosk_client, headers, written.json(), wait_text="")
    assert cleared.status_code == 200, cleared.text
    assert kiosk_client.get(MENU).json()["wait_text"] == ""


def test_the_words_are_short_and_on_one_line(
    kiosk_client: TestClient, container: Container
) -> None:
    headers = login(kiosk_client, container)
    profile = kiosk_client.post(PROFILES, json=body(), headers=headers).json()
    assert put(kiosk_client, headers, profile, wait_text="x" * 81).status_code == 422
    assert put(kiosk_client, headers, profile, wait_text="two\nlines").status_code == 422


def test_the_event_chooses_its_waiting_screen(
    kiosk_client: TestClient, container: Container
) -> None:
    headers = login(kiosk_client, container)
    profile = kiosk_client.post(PROFILES, json=body(), headers=headers).json()
    assert profile["settings"]["wait_style"] == "santa"
    assert activate(kiosk_client, headers, profile).status_code == 200
    assert kiosk_client.get(MENU).json()["wait_style"] == "santa"

    profile = kiosk_client.get(f"{PROFILES}/{profile['id']}", headers=headers).json()
    kept = put(kiosk_client, headers, profile, wait_style="santa")
    assert kept.status_code == 200, kept.text
    assert kiosk_client.get(MENU).json()["wait_style"] == "santa"

    # Only the looks the booth has can be chosen.
    assert put(kiosk_client, headers, kept.json(), wait_style="spinner").status_code == 422


def test_every_waiting_screen_carries_the_organizers_words_and_colours(
    kiosk_client: TestClient, container: Container
) -> None:
    headers = login(kiosk_client, container)
    profile = kiosk_client.post(PROFILES, json=body(), headers=headers).json()
    standard = profile["settings"]["wait_look"]
    assert (standard["year_from"], standard["year_to"]) == ("2026", "2027")
    assert standard["wishes"] == ["Happiness", "Success", "Love", "Good Health"]
    assert activate(kiosk_client, headers, profile).status_code == 200
    profile = kiosk_client.get(f"{PROFILES}/{profile['id']}", headers=headers).json()

    look = {
        "font": "mali",
        "text_color": "#112233",
        "frame": "line",
        "frame_color": "#AABBCC",
        "year_from": " 2569 ",
        "year_to": "2570",
        "greeting": "สวัสดีปีใหม่",
        "wishes": ["สุขสันต์", "สำเร็จ", "", "แข็งแรง"],
        "show_photo": False,
        "almost": "ใกล้เสร็จแล้ว",
        "love_greeting": "สุขสันต์วันวาเลนไทน์",
        "sign": "ด้วยรักจากเรา",
        "santa_greeting": "สุขสันต์วันคริสต์มาส",
        "santa_call": "โฮ่ โฮ่ โฮ่!",
        "countdown": ["สาม", "สอง", "หนึ่ง"],
    }
    assert (standard["almost"], standard["love_greeting"], standard["sign"]) == (
        "Almost Ready",
        "Happy Valentine's Day",
        "Made with Love",
    )
    assert (standard["santa_greeting"], standard["santa_call"]) == ("Merry Christmas", "Ho Ho Ho!")
    assert standard["countdown"] == ["3", "2", "1"]
    for style in ("santa", "snowman", "gift", "valentine"):
        saved = put(kiosk_client, headers, profile, wait_style=style, wait_look=look)
        assert saved.status_code == 200, saved.text
        profile = saved.json()
        menu = kiosk_client.get(MENU).json()
        assert menu["wait_style"] == style
        assert menu["wait_look"] == {**look, "year_from": "2569"}

    for wrong in (
        {"font": "comic"},
        {"text_color": "red"},
        {"frame": "dots"},
        {"year_to": "x" * 15},
        {"greeting": "x" * 41},
        {"greeting": "two\nlines"},
        {"almost": "x" * 41},
        {"love_greeting": "x" * 41},
        {"sign": "two\nlines"},
        {"wishes": ["one", "two", "three"]},
        {"wishes": ["x" * 25, "", "", ""]},
        {"santa_greeting": "x" * 41},
        {"santa_call": "x" * 25},
        {"countdown": ["3", "2"]},
        {"countdown": ["x" * 7, "2", "1"]},
        {"unknown": 1},
    ):
        refused = put(kiosk_client, headers, profile, wait_look={**look, **wrong})
        assert refused.status_code == 422, wrong


def test_the_zoom_step_is_on_until_the_event_switches_it_off(
    kiosk_client: TestClient, container: Container
) -> None:
    headers = login(kiosk_client, container)
    profile = kiosk_client.post(PROFILES, json=body(), headers=headers).json()
    assert profile["settings"]["zoom_step"] is True
    assert activate(kiosk_client, headers, profile).status_code == 200
    assert kiosk_client.get(MENU).json()["zoom_step"] is True

    profile = kiosk_client.get(f"{PROFILES}/{profile['id']}", headers=headers).json()
    saved = put(kiosk_client, headers, profile, zoom_step=False)
    assert saved.status_code == 200, saved.text
    assert saved.json()["settings"]["zoom_step"] is False
    assert kiosk_client.get(MENU).json()["zoom_step"] is False


def _gif() -> bytes:
    import io

    from PIL import Image

    buffer = io.BytesIO()
    frames = [Image.new("RGB", (60, 40), (i * 80, 30, 200 - i * 60)) for i in range(3)]
    frames[0].save(
        buffer,
        "GIF",
        save_all=True,
        append_images=frames[1:],
        duration=100,
        loop=0,
        comment=b"private note",
    )
    return buffer.getvalue()


def test_the_organizer_puts_a_moving_picture_behind_santa(
    kiosk_client: TestClient, container: Container
) -> None:
    headers = login(kiosk_client, container)
    profile = kiosk_client.post(PROFILES, json=body(), headers=headers).json()
    assert profile["settings"]["wait_background_asset_id"] is None
    assert activate(kiosk_client, headers, profile).status_code == 200
    assert kiosk_client.get(MENU).json()["wait_background_url"] is None

    gif = _gif()
    # Only the waiting background may move: the start background stays a still picture.
    refused = kiosk_client.post(
        "/api/admin/assets",
        data={"kind": "background"},
        files={"file": ("bg.gif", gif, "image/gif")},
        headers=headers,
    )
    assert refused.status_code == 422
    uploaded = kiosk_client.post(
        "/api/admin/assets",
        data={"kind": "wait"},
        files={"file": ("bg.gif", gif, "image/gif")},
        headers=headers,
    )
    assert uploaded.status_code == 201, uploaded.text
    asset = uploaded.json()
    assert (asset["kind"], asset["mime"]) == ("wait", "image/gif")

    profile = kiosk_client.get(f"{PROFILES}/{profile['id']}", headers=headers).json()
    chosen = put(kiosk_client, headers, profile, wait_background_asset_id=asset["id"])
    assert chosen.status_code == 200, chosen.text
    url = kiosk_client.get(MENU).json()["wait_background_url"]
    assert url is not None and url.startswith("/api/booth/start/wait?v=")

    shown = kiosk_client.get(url)
    assert shown.status_code == 200
    assert shown.headers["content-type"] == "image/gif"
    assert b"private note" not in shown.content
    assert shown.content.startswith(b"GIF8") and shown.content.count(b"\x2c\x00\x00") >= 1

    removed = put(kiosk_client, headers, chosen.json(), wait_background_asset_id=None)
    assert removed.status_code == 200, removed.text
    assert kiosk_client.get(MENU).json()["wait_background_url"] is None
    assert kiosk_client.get("/api/booth/start/wait").status_code == 404


def test_only_an_uploaded_waiting_background_can_be_chosen(
    kiosk_client: TestClient, container: Container
) -> None:
    headers = login(kiosk_client, container)
    profile = kiosk_client.post(PROFILES, json=body(), headers=headers).json()
    logo = kiosk_client.post(
        "/api/admin/assets",
        data={"kind": "logo"},
        files={"file": ("l.png", _png(), "image/png")},
        headers=headers,
    ).json()
    wrong = put(kiosk_client, headers, profile, wait_background_asset_id=logo["id"])
    assert wrong.status_code == 422


def test_pictures_go_in_front_of_and_behind_the_scene(
    kiosk_client: TestClient, container: Container
) -> None:
    headers = login(kiosk_client, container)
    profile = kiosk_client.post(PROFILES, json=body(), headers=headers).json()
    assert profile["settings"]["wait_middle_asset_id"] is None
    assert profile["settings"]["wait_front_asset_id"] is None
    assert activate(kiosk_client, headers, profile).status_code == 200
    menu = kiosk_client.get(MENU).json()
    assert (menu["wait_middle_url"], menu["wait_front_url"]) == (None, None)

    def upload(name: str) -> str:
        done = kiosk_client.post(
            "/api/admin/assets",
            data={"kind": "wait"},
            files={"file": (name, _gif(), "image/gif")},
            headers=headers,
        )
        assert done.status_code == 201, done.text
        return str(done.json()["id"])

    middle, front = upload("middle.gif"), upload("front.gif")
    profile = kiosk_client.get(f"{PROFILES}/{profile['id']}", headers=headers).json()
    chosen = put(
        kiosk_client, headers, profile, wait_middle_asset_id=middle, wait_front_asset_id=front
    )
    assert chosen.status_code == 200, chosen.text
    menu = kiosk_client.get(MENU).json()
    assert menu["wait_middle_url"].startswith("/api/booth/start/wait_middle?v=")
    assert menu["wait_front_url"].startswith("/api/booth/start/wait_front?v=")
    for url in (menu["wait_middle_url"], menu["wait_front_url"]):
        shown = kiosk_client.get(url)
        assert shown.status_code == 200
        assert shown.headers["content-type"] == "image/gif"

    removed = put(kiosk_client, headers, chosen.json(), wait_front_asset_id=None)
    assert removed.status_code == 200, removed.text
    menu = kiosk_client.get(MENU).json()
    assert menu["wait_front_url"] is None and menu["wait_middle_url"] is not None
    assert kiosk_client.get("/api/booth/start/wait_front").status_code == 404

    logo = kiosk_client.post(
        "/api/admin/assets",
        data={"kind": "logo"},
        files={"file": ("l.png", _png(), "image/png")},
        headers=headers,
    ).json()
    for field in ("wait_middle_asset_id", "wait_front_asset_id"):
        wrong = put(kiosk_client, headers, removed.json(), **{field: logo["id"]})
        assert wrong.status_code == 422, field


def _png() -> bytes:
    import io

    from PIL import Image

    buffer = io.BytesIO()
    Image.new("RGB", (32, 32), (10, 20, 30)).save(buffer, "PNG")
    return buffer.getvalue()


def test_a_look_saved_before_the_carousel_gets_its_standard_words() -> None:
    from photobooth.modules.event_profiles.domain import WaitLook
    from photobooth.modules.event_profiles.repository import _wait_look

    old = {"font": "k2d", "text_color": "#000000", "frame": "fill", "frame_color": "#FFFFFF"}
    old |= {"year_from": "1", "year_to": "2", "greeting": "Hi", "wishes": ["a", "b", "c", "d"]}
    look = _wait_look(json.dumps({**old, "show_photo": False}))
    assert (look.greeting, look.show_photo) == ("Hi", False)
    assert (look.almost, look.love_greeting, look.sign) == (
        WaitLook.almost,
        WaitLook.love_greeting,
        WaitLook.sign,
    )
    assert (look.santa_greeting, look.santa_call, look.countdown) == (
        WaitLook.santa_greeting,
        WaitLook.santa_call,
        WaitLook.countdown,
    )
