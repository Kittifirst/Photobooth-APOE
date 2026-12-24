"""How far a visit's upload to Google Drive has come, for the booth's waiting screen.

The upload runs while the visit is locked (one request does it all); the booth asks how far it is
from a second request that must not wait for that lock. So the numbers live here, in memory: a
share from 0 to 1 per visit, kept for a short while after it ends, never anything about the files.
"""

from __future__ import annotations

import threading
import time

# A visit's share is forgotten this long after its last change (the booth only asks while waiting).
KEEP_SECONDS = 600


class UploadProgress:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._shares: dict[str, tuple[float, float]] = {}
        self._now = time.monotonic

    def report(self, session_id: str, share: float) -> None:
        """Record how far the upload is (0 to 1)."""
        share = min(1.0, max(0.0, float(share)))
        now = self._now()
        with self._lock:
            self._forget_old(now)
            self._shares[session_id] = (share, now)

    def started(self, session_id: str) -> None:
        """A new upload of this visit begins (a retry starts again from nothing)."""
        with self._lock:
            self._shares[session_id] = (0.0, self._now())

    def share(self, session_id: str) -> float | None:
        """How far the visit's upload is, or None when no upload is known for it."""
        with self._lock:
            self._forget_old(self._now())
            found = self._shares.get(session_id)
        return None if found is None else found[0]

    def _forget_old(self, now: float) -> None:
        stale = [key for key, (_share, at) in self._shares.items() if now - at > KEEP_SECONDS]
        for key in stale:
            del self._shares[key]
