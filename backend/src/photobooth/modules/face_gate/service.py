"""Face Gate service: dual-mode Hub/Direct face check, Staff Bypass, and paper stats ledger."""

from __future__ import annotations

import contextlib
import csv
import hmac
import io
import json
import threading
import urllib.request
from collections.abc import Callable
from dataclasses import replace
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import urlencode, urlparse, urlsplit, urlunsplit

from photobooth.modules.face_gate.domain import (
    FaceGateCheckResult,
    FaceGateConfig,
    FaceGateEvent,
)

HttpGetter = Callable[[str, float], tuple[int, dict[str, object]]]
HttpPoster = Callable[[str, dict[str, object], float], int]

# "Who is playing?": the booth waits this long at most, then starts without asking.
_PICKER_TIMEOUT_S = 2.0
_PICKER_MOST_PEOPLE = 8

_LOOPBACK = {"127.0.0.1", "localhost", "::1"}


def _count(value: object) -> int | None:
    return value if isinstance(value, int) and not isinstance(value, bool) and value >= 0 else None


def _default_http_get(url: str, timeout: float = 4.0) -> tuple[int, dict[str, object]]:
    scheme = urlparse(url).scheme.lower()
    if scheme not in ("http", "https"):
        raise ValueError(f"unsupported url scheme: {scheme}")
    req = urllib.request.Request(  # noqa: S310
        url, method="GET", headers={"Accept": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310
        raw = resp.read().decode("utf-8") or "{}"
        return int(resp.getcode() or 200), json.loads(raw)


def _default_http_post(url: str, body: dict[str, object], timeout: float = 4.0) -> int:
    scheme = urlparse(url).scheme.lower()
    if scheme not in ("http", "https"):
        raise ValueError(f"unsupported url scheme: {scheme}")
    req = urllib.request.Request(  # noqa: S310
        url,
        data=json.dumps(body).encode("utf-8"),
        method="POST",
        headers={"Content-Type": "application/json", "Accept": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310
        return int(resp.getcode() or 200)


class FaceGateService:
    """Persists Face Gate settings & JSONL statistics under `<data_dir>/face_gate/`."""

    def __init__(
        self,
        data_dir: Path,
        http_get: HttpGetter | None = None,
        qr_svg: Callable[[str], str] | None = None,
        lan_address: Callable[[], str] | None = None,
        http_post: HttpPoster | None = None,
    ) -> None:
        self._http_post: HttpPoster = http_post or _default_http_post
        self._qr_svg = qr_svg
        self._lan_address = lan_address
        self._dir = data_dir / "face_gate"
        self._cfg_path = self._dir / "config.json"
        self._log_path = self._dir / "stats.jsonl"
        self._http_get: HttpGetter = http_get or _default_http_get
        self._lock = threading.RLock()

    def guest_enroll_url(self, url: str) -> str:
        """The enroll address a guest's phone can open: a loopback host becomes the LAN one."""
        parts = urlsplit(url)
        if parts.hostname not in _LOOPBACK or self._lan_address is None:
            return url
        host = self._lan_address()
        if not host or host in _LOOPBACK:
            return url
        netloc = f"{host}:{parts.port}" if parts.port else host
        return urlunsplit((parts.scheme, netloc, parts.path, parts.query, parts.fragment))

    def _enroll_qr(self, url: str) -> str:
        # A loopback address would send the phone to itself, so it gets no QR at all.
        if self._qr_svg is None or urlsplit(url).hostname in _LOOPBACK | {None}:
            return ""
        return self._qr_svg(url)

    def public_config(self, cfg: FaceGateConfig | None = None) -> dict[str, object]:
        cfg = cfg or self.get_config()
        url = self.guest_enroll_url(cfg.enroll_url)
        return {**cfg.public_dict(), "guest_enroll_url": url, "enroll_qr_svg": self._enroll_qr(url)}

    def _with_enroll(self, result: FaceGateCheckResult) -> FaceGateCheckResult:
        url = self.guest_enroll_url(result.enroll_url)
        return replace(result, enroll_url=url, enroll_qr_svg=self._enroll_qr(url))

    def get_config(self) -> FaceGateConfig:
        with self._lock:
            if not self._cfg_path.is_file():
                return FaceGateConfig()
            try:
                raw = json.loads(self._cfg_path.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                return FaceGateConfig()
            return FaceGateConfig.from_dict(raw)

    def save_config(self, updates: dict[str, object]) -> FaceGateConfig:
        with self._lock:
            cur = self.get_config().storage_dict()
            for key in (
                "enabled",
                "mode",
                "hub_url",
                "direct_url",
                "enroll_url",
                "seconds_window",
                "zone",
            ):
                if key in updates and updates[key] is not None:
                    cur[key] = updates[key]
            if "staff_bypass_code" in updates and updates["staff_bypass_code"] is not None:
                cur["staff_bypass_code"] = str(updates["staff_bypass_code"]).strip()
            cfg = FaceGateConfig.from_dict(cur)
            self._dir.mkdir(parents=True, exist_ok=True)
            tmp = self._cfg_path.with_suffix(".tmp")
            tmp.write_text(json.dumps(cfg.storage_dict(), indent=2), encoding="utf-8")
            tmp.replace(self._cfg_path)
            return cfg

    def _candidate_urls(self, cfg: FaceGateConfig, camera: str) -> list[tuple[str, str]]:
        params: dict[str, str] = {"seconds": str(cfg.seconds_window)}
        # A place covers its own cameras, so the booth camera is not sent with it.
        if cfg.zone:
            params["zone"] = cfg.zone
        elif camera:
            params["camera"] = camera
        qs = urlencode(params)
        hub = f"{cfg.hub_url}/api/faces/present?{qs}" if cfg.hub_url else ""
        direct = f"{cfg.direct_url}/present?{qs}" if cfg.direct_url else ""
        if cfg.mode == "hub":
            return [("hub", hub)] if hub else []
        if cfg.mode == "direct":
            return [("direct", direct)] if direct else []
        out: list[tuple[str, str]] = []
        if hub:
            out.append(("hub", hub))
        if direct and direct != hub:
            out.append(("direct", direct))
        return out

    def _record(self, event: FaceGateEvent) -> None:
        with self._lock:
            self._dir.mkdir(parents=True, exist_ok=True)
            with self._log_path.open("a", encoding="utf-8") as fh:
                fh.write(json.dumps(event.to_dict(), ensure_ascii=False) + "\n")

    @staticmethod
    def _now_iso() -> str:
        return datetime.now(UTC).isoformat()

    def places(self) -> dict[str, object]:
        """The place names set up in the face app, for the admin page to pick from."""
        cfg = self.get_config()
        urls = []
        if cfg.mode != "direct" and cfg.hub_url:
            urls.append(f"{cfg.hub_url}/api/faces/zones")
        if cfg.mode != "hub" and cfg.direct_url:
            urls.append(f"{cfg.direct_url}/zones")
        why = "face recognition service unreachable"
        for url in urls:
            try:
                code, payload = self._http_get(url, 4.0)
            except Exception as exc:
                why = str(exc) or why
                continue
            names = payload.get("zones") if code == 200 and isinstance(payload, dict) else None
            if isinstance(names, list):
                said = str(payload.get("why") or "")
                if names or not said:
                    return {"zones": [n for n in names if isinstance(n, str) and n], "why": ""}
                why = said
            else:
                why = f"HTTP {code}"
        return {"zones": [], "why": why}

    def players(self) -> dict[str, object]:
        """Who the camera sees at this booth's place, for the guest to pick themself.

        The face app decides per place whether to ask. No place, no answer or a broken
        answer all mean "do not ask": the booth starts as before.
        """
        off: dict[str, object] = {"picker": {"enabled": False, "timeout_s": 0}, "people": []}
        cfg = self.get_config()
        if not cfg.zone or not cfg.direct_url:
            return off
        query = urlencode({"zone": cfg.zone, "seconds": str(cfg.seconds_window)})
        try:
            code, payload = self._http_get(f"{cfg.direct_url}/players?{query}", _PICKER_TIMEOUT_S)
        except Exception:
            return off
        picker = payload.get("picker") if code == 200 and isinstance(payload, dict) else None
        if not isinstance(picker, dict) or picker.get("enabled") is not True:
            return off
        wait = _count(picker.get("timeout_s")) or 10
        rows = payload.get("people")
        people: list[dict[str, object]] = []
        for row in rows if isinstance(rows, list) else []:
            if not isinstance(row, dict) or not isinstance(row.get("id"), str) or not row["id"]:
                continue
            photo = row.get("photo")
            people.append(
                {
                    "id": row["id"][:64],
                    "codename": str(row.get("codename") or "")[:60],
                    "photo": photo
                    if isinstance(photo, str) and photo.startswith("data:image/jpeg;base64,")
                    else "",
                    "closest": row.get("closest") is True,
                }
            )
        return {
            "picker": {"enabled": True, "timeout_s": max(3, min(wait, 60))},
            "people": people[:_PICKER_MOST_PEOPLE],
        }

    def report_play(self, play_id: str, event: str, players: list[str], guessed: bool) -> bool:
        """Tell the face app that a visit started or ended. Never stops the booth."""
        cfg = self.get_config()
        if not cfg.zone or not cfg.direct_url:
            return False
        body: dict[str, object] = {
            "zone": cfg.zone,
            "app": "photobooth",
            "play_id": play_id,
            "event": event,
            "players": players,
            "guessed": guessed,
        }
        try:
            return self._http_post(f"{cfg.direct_url}/plays", body, _PICKER_TIMEOUT_S) == 200
        except Exception:
            return False

    def check_access(self, camera: str = "") -> FaceGateCheckResult:
        cfg = self.get_config()
        if not cfg.enabled:
            return FaceGateCheckResult(allowed=True, outcome="disabled", enroll_url=cfg.enroll_url)

        last_err = "face recognition service unreachable"
        for source, url in self._candidate_urls(cfg, camera):
            try:
                code, payload = self._http_get(url, 4.0)
            except Exception as exc:
                last_err = str(exc) or last_err
                continue
            if code != 200 or not isinstance(payload, dict):
                last_err = f"HTTP {code}"
                continue
            # A service that ignores `zone` answers for every camera: somebody at
            # another place must not open this booth.
            if cfg.zone and payload.get("from") != "zone":
                last_err = str(payload.get("why") or "this face service has no places yet")
                continue

            people = payload.get("people")
            rows = people if isinstance(people, list) else []
            known_rows = [
                r
                for r in rows
                if isinstance(r, dict)
                and r.get("known") is not False
                and str(r.get("who") or r.get("name") or r.get("id") or "").strip()
            ]
            # The face service lists only known people in `people`; strangers are only
            # counted, in `unknownNow`. An older feed may still list them, so take both.
            matched_faces = len(known_rows)
            unknown_now = _count(payload.get("unknownNow"))
            unregistered_faces = (
                unknown_now if unknown_now is not None else max(0, len(rows) - matched_faces)
            )
            total_faces = max(
                _count(payload.get("facesNow")) or 0, matched_faces + unregistered_faces
            )

            if known_rows:
                first = known_rows[0]
                alias = str(first.get("who") or first.get("name") or first.get("id") or "").strip()
                pid = str(first.get("id") or "").strip()
                res = FaceGateCheckResult(
                    allowed=True,
                    outcome="matched",
                    alias=alias,
                    person_id=pid,
                    source=source,
                    enroll_url=cfg.enroll_url,
                    total_faces=total_faces,
                    matched_faces=matched_faces,
                    unregistered_faces=unregistered_faces,
                )
            else:
                res = FaceGateCheckResult(
                    allowed=False,
                    outcome="denied",
                    source=source,
                    enroll_url=cfg.enroll_url,
                    total_faces=total_faces,
                    matched_faces=0,
                    unregistered_faces=unregistered_faces,
                )
            self._record(
                FaceGateEvent(
                    timestamp=self._now_iso(),
                    outcome=res.outcome,
                    alias=res.alias,
                    person_id=res.person_id,
                    source=res.source,
                    total_faces=res.total_faces,
                    matched_faces=res.matched_faces,
                    unregistered_faces=res.unregistered_faces,
                )
            )
            return self._with_enroll(res)

        offline = FaceGateCheckResult(
            allowed=False,
            outcome="offline",
            enroll_url=cfg.enroll_url,
            error=last_err,
        )
        self._record(
            FaceGateEvent(
                timestamp=self._now_iso(),
                outcome="offline",
                alias="",
                person_id="",
                source="",
                total_faces=0,
                matched_faces=0,
                unregistered_faces=0,
            )
        )
        return self._with_enroll(offline)

    def verify_bypass(self, code: str) -> FaceGateCheckResult:
        cfg = self.get_config()
        given = (code or "").strip()
        if not cfg.staff_bypass_code or not given:
            return FaceGateCheckResult(
                allowed=False,
                outcome="denied",
                enroll_url=cfg.enroll_url,
                error="invalid staff bypass code",
            )
        if not hmac.compare_digest(given, cfg.staff_bypass_code):
            return FaceGateCheckResult(
                allowed=False,
                outcome="denied",
                enroll_url=cfg.enroll_url,
                error="invalid staff bypass code",
            )
        self._record(
            FaceGateEvent(
                timestamp=self._now_iso(),
                outcome="bypass",
                alias="STAFF_BYPASS",
                person_id="",
                source="staff",
                total_faces=0,
                matched_faces=0,
                unregistered_faces=0,
            )
        )
        return FaceGateCheckResult(
            allowed=True,
            outcome="bypass",
            alias="STAFF_BYPASS",
            source="staff",
            enroll_url=cfg.enroll_url,
        )

    def read_events(self, limit: int = 500) -> list[dict[str, object]]:
        with self._lock:
            if not self._log_path.is_file():
                return []
            rows: list[dict[str, object]] = []
            for line in self._log_path.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if not line:
                    continue
                try:
                    item = json.loads(line)
                    if isinstance(item, dict):
                        rows.append(item)
                except ValueError:
                    continue
            return rows[-limit:] if limit > 0 else rows

    def stats_summary(self) -> dict[str, object]:
        rows = self.read_events(limit=0)
        counts = {"matched": 0, "denied": 0, "bypass": 0, "offline": 0}
        aliases: set[str] = set()
        unregistered_total = 0
        for row in rows:
            out = str(row.get("outcome") or "")
            if out in counts:
                counts[out] += 1
            if out == "matched":
                alias = str(row.get("alias") or "").strip()
                if alias:
                    aliases.add(alias)
            raw_u = row.get("unregistered_faces")
            if isinstance(raw_u, (int, str)):
                with contextlib.suppress(ValueError):
                    unregistered_total += int(raw_u)
        return {
            "total_checks": len(rows),
            "matched": counts["matched"],
            "denied": counts["denied"],
            "bypass": counts["bypass"],
            "offline": counts["offline"],
            "unique_registered_aliases": len(aliases),
            "total_unregistered_faces": unregistered_total,
            "recent": rows[-50:],
        }

    def export_csv(self) -> str:
        fields = [
            "timestamp",
            "outcome",
            "alias",
            "person_id",
            "source",
            "total_faces",
            "matched_faces",
            "unregistered_faces",
        ]
        buf = io.StringIO()
        writer = csv.DictWriter(buf, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        for row in self.read_events(limit=0):
            writer.writerow(row)
        return buf.getvalue()
