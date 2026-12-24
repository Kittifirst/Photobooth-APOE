"""Domain models for Photobooth-APOE Face Gate and paper statistics."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Literal

GateMode = Literal["auto", "hub", "direct"]
GateOutcome = Literal["disabled", "matched", "denied", "bypass", "offline"]


@dataclass(frozen=True)
class FaceGateConfig:
    enabled: bool = False
    mode: GateMode = "auto"
    hub_url: str = "http://127.0.0.1:8642"
    direct_url: str = "http://127.0.0.1:8769"
    enroll_url: str = "http://127.0.0.1:8642/app/faces/enroll.html"
    staff_bypass_code: str = ""
    seconds_window: float = 10.0
    # A place set up in the face app. Empty means every camera, as before.
    zone: str = ""

    def public_dict(self) -> dict[str, object]:
        return {
            "enabled": self.enabled,
            "mode": self.mode,
            "hub_url": self.hub_url,
            "direct_url": self.direct_url,
            "enroll_url": self.enroll_url,
            "has_staff_bypass_code": bool(self.staff_bypass_code),
            "seconds_window": self.seconds_window,
            "zone": self.zone,
        }

    def storage_dict(self) -> dict[str, object]:
        return asdict(self)

    @classmethod
    def from_dict(cls, raw: dict[str, object] | None) -> FaceGateConfig:
        d = raw if isinstance(raw, dict) else {}
        mode = str(d.get("mode") or "auto")
        if mode not in ("auto", "hub", "direct"):
            mode = "auto"
        raw_secs = d.get("seconds_window", 10.0)
        try:
            secs = (
                max(1.0, min(120.0, float(raw_secs)))
                if isinstance(raw_secs, (int, float, str))
                else 10.0
            )
        except ValueError:
            secs = 10.0
        return cls(
            enabled=bool(d.get("enabled", False)),
            mode=mode,  # type: ignore[arg-type]
            hub_url=str(d.get("hub_url") or "http://127.0.0.1:8642").rstrip("/"),
            direct_url=str(d.get("direct_url") or "http://127.0.0.1:8769").rstrip("/"),
            enroll_url=str(
                d.get("enroll_url") or "http://127.0.0.1:8642/app/faces/enroll.html"
            ).strip(),
            staff_bypass_code=str(d.get("staff_bypass_code") or "").strip(),
            seconds_window=secs,
            zone=str(d.get("zone") or "").strip()[:80],
        )


@dataclass(frozen=True)
class FaceGateCheckResult:
    allowed: bool
    outcome: GateOutcome
    alias: str = ""
    person_id: str = ""
    source: str = ""
    enroll_url: str = ""
    enroll_qr_svg: str = ""
    total_faces: int = 0
    matched_faces: int = 0
    unregistered_faces: int = 0
    error: str = ""

    def to_dict(self) -> dict[str, object]:
        return asdict(self)


@dataclass(frozen=True)
class FaceGateEvent:
    timestamp: str
    outcome: GateOutcome
    alias: str
    person_id: str
    source: str
    total_faces: int
    matched_faces: int
    unregistered_faces: int

    def to_dict(self) -> dict[str, object]:
        return asdict(self)
