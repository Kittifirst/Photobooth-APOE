"""Unit tests for Photobooth-APOE Face Gate (dual-mode, bypass, paper stats)."""

from __future__ import annotations

import shutil
import tempfile
import unittest
from pathlib import Path

from photobooth.modules.face_gate.service import FaceGateService


class FaceGateServiceTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = Path(tempfile.mkdtemp(prefix="pb_face_gate_"))

    def tearDown(self) -> None:
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_disabled_by_default_allows_booth(self) -> None:
        svc = FaceGateService(self.tmp)
        res = svc.check_access()
        self.assertTrue(res.allowed)
        self.assertEqual(res.outcome, "disabled")

    def test_auto_mode_falls_back_from_hub_to_direct_and_counts_group_unregistered(self) -> None:
        seen: list[str] = []

        def fake_get(url: str, timeout: float) -> tuple[int, dict[str, object]]:
            seen.append(url)
            if ":8642" in url:
                raise OSError("hub offline")
            return 200, {
                "people": [
                    {"who": "MiceGuest", "id": "P001", "known": True},
                    {"who": "", "id": "", "known": False},
                ]
            }

        svc = FaceGateService(self.tmp, http_get=fake_get)
        svc.save_config({"enabled": True, "mode": "auto", "staff_bypass_code": "1234"})

        res = svc.check_access()
        self.assertTrue(res.allowed)
        self.assertEqual(res.outcome, "matched")
        self.assertEqual(res.source, "direct")
        self.assertEqual(res.alias, "MiceGuest")
        self.assertEqual(res.total_faces, 2)
        self.assertEqual(res.matched_faces, 1)
        self.assertEqual(res.unregistered_faces, 1)
        self.assertEqual(len(seen), 2)

    def test_denied_returns_qr_enroll_url_and_staff_bypass_unlocks(self) -> None:
        def empty_get(url: str, timeout: float) -> tuple[int, dict[str, object]]:
            return 200, {"people": [{"who": "", "known": False}]}

        svc = FaceGateService(self.tmp, http_get=empty_get)
        svc.save_config(
            {
                "enabled": True,
                "mode": "direct",
                "enroll_url": "http://192.168.1.10:8642/app/faces/enroll.html",
                "staff_bypass_code": "9999",
            }
        )

        denied = svc.check_access()
        self.assertFalse(denied.allowed)
        self.assertEqual(denied.outcome, "denied")
        self.assertIn("enroll.html", denied.enroll_url)

        bad = svc.verify_bypass("0000")
        self.assertFalse(bad.allowed)

        ok = svc.verify_bypass("9999")
        self.assertTrue(ok.allowed)
        self.assertEqual(ok.outcome, "bypass")

        summary = svc.stats_summary()
        self.assertEqual(summary["total_checks"], 2)
        self.assertEqual(summary["denied"], 1)
        self.assertEqual(summary["bypass"], 1)
        self.assertEqual(summary["total_unregistered_faces"], 1)
        csv_text = svc.export_csv()
        self.assertIn("STAFF_BYPASS", csv_text)
        self.assertIn("denied", csv_text)

    def test_a_place_asks_by_name_and_never_takes_another_places_people(self) -> None:
        seen: list[str] = []
        guest = {"who": "MiceGuest", "id": "P001", "known": True}

        def present(url: str, timeout: float) -> tuple[int, dict[str, object]]:
            seen.append(url)
            if url.endswith("/zones"):
                return 200, {"zones": ["Central hall"], "why": ""}
            if ":8642" in url:  # an old Hub: ignores zone and answers for every camera
                return 200, {"from": "camera", "people": [guest]}
            return 200, {"from": "zone", "facesNow": 1, "unknownNow": 1, "people": []}

        svc = FaceGateService(self.tmp, http_get=present)
        svc.save_config({"enabled": True, "mode": "auto", "zone": " Central hall "})

        res = svc.check_access(camera="booth-cam")
        self.assertFalse(res.allowed)
        self.assertEqual((res.outcome, res.source), ("denied", "direct"))
        self.assertIn("zone=Central+hall", seen[0])
        self.assertNotIn("camera=", seen[0])
        self.assertEqual(svc.places(), {"zones": ["Central hall"], "why": ""})

        svc.save_config({"mode": "hub"})
        self.assertEqual(svc.check_access().outcome, "offline")

        svc.save_config({"zone": ""})
        res = svc.check_access(camera="booth-cam")
        self.assertEqual(res.outcome, "matched")
        self.assertIn("camera=booth-cam", seen[-1])

    def test_counts_strangers_the_faces_app_only_reports_as_a_number(self) -> None:
        # The MICE faces app lists only known people; strangers arrive as unknownNow.
        def present(url: str, timeout: float) -> tuple[int, dict[str, object]]:
            return 200, {
                "facesNow": 3,
                "unknownNow": 2,
                "people": [{"who": "MiceGuest", "id": "P001", "known": True}],
            }

        svc = FaceGateService(self.tmp, http_get=present)
        svc.save_config({"enabled": True, "mode": "direct"})

        res = svc.check_access()
        self.assertEqual(res.total_faces, 3)
        self.assertEqual(res.matched_faces, 1)
        self.assertEqual(res.unregistered_faces, 2)

    def test_guest_link_and_qr_use_the_lan_address_not_loopback(self) -> None:
        def svc_with(lan: str) -> FaceGateService:
            return FaceGateService(
                self.tmp, qr_svg=lambda text: f"<svg>{text}</svg>", lan_address=lambda: lan
            )

        public = svc_with("192.168.1.10").public_config()
        self.assertIn("//192.168.1.10:", str(public["guest_enroll_url"]))
        self.assertIn("192.168.1.10", str(public["enroll_qr_svg"]))
        # No network: a phone cannot open a loopback link, so no QR is offered.
        self.assertEqual(svc_with("127.0.0.1").public_config()["enroll_qr_svg"], "")

    def test_players_and_plays_go_to_the_face_app_of_this_place(self) -> None:
        sent: list[tuple[str, dict[str, object]]] = []
        asked: list[str] = []

        def fake_get(url: str, timeout: float) -> tuple[int, dict[str, object]]:
            asked.append(url)
            return 200, {
                "picker": {"enabled": True, "timeout_s": 900},
                "people": [
                    {"id": "a", "codename": "Amber", "photo": "http://elsewhere/x.jpg"},
                    {"codename": "no id"},
                ],
            }

        def fake_post(url: str, body: dict[str, object], timeout: float) -> int:
            sent.append((url, body))
            return 200

        svc = FaceGateService(self.tmp, http_get=fake_get, http_post=fake_post)
        # No place chosen: the face app is not asked at all.
        self.assertFalse(svc.players()["picker"]["enabled"])  # type: ignore[index]
        self.assertFalse(svc.report_play("p1", "start", [], False))
        self.assertEqual((asked, sent), ([], []))

        svc.save_config({"zone": "Central hall"})
        found = svc.players()
        self.assertEqual(found["picker"], {"enabled": True, "timeout_s": 60})
        self.assertEqual(
            found["people"], [{"id": "a", "codename": "Amber", "photo": "", "closest": False}]
        )
        self.assertIn("/players?zone=Central+hall", asked[0])
        self.assertTrue(svc.report_play("p1", "start", ["a"], True))
        self.assertEqual(sent[0][1]["app"], "photobooth")
        self.assertEqual(sent[0][1]["zone"], "Central hall")

    def test_picker_stays_off_when_the_face_app_is_down(self) -> None:
        def down(*_: object) -> tuple[int, dict[str, object]]:
            raise OSError("down")

        svc = FaceGateService(self.tmp, http_get=down, http_post=down)  # type: ignore[arg-type]
        svc.save_config({"zone": "Central hall"})
        self.assertEqual(svc.players()["people"], [])
        self.assertFalse(svc.players()["picker"]["enabled"])  # type: ignore[index]
        self.assertFalse(svc.report_play("p1", "end", [], False))


if __name__ == "__main__":
    unittest.main()
