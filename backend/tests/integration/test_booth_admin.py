"""The maintenance tool: frames and events without a sign-in, dry runs that change nothing."""

from __future__ import annotations

import importlib.util
from pathlib import Path

import pytest

from photobooth.core.config import AppSettings
from photobooth.core.migrations import Migrator
from photobooth.modules.event_profiles.domain import ProfileSettings
from tests.conftest import make_settings
from tests.integration.test_booth_flow_settings import _any_size_frame

_SPEC = importlib.util.spec_from_file_location(
    "booth_admin", Path(__file__).parents[3] / "scripts" / "booth_admin.py"
)
assert _SPEC and _SPEC.loader
booth_admin = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(booth_admin)


def test_frames_events_and_settings_without_a_sign_in(
    thai_root: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    settings = make_settings(thai_root)
    Migrator(settings.db_path).upgrade("head")
    with booth_admin.opened(settings) as container:
        container.system_service.stamp_instance()
        container.restore_builtin_files()
        created = container.profile_service.create(
            ProfileSettings(name="base", title="Hi", enabled_layouts=("strip_2x6",))
        )
        container.profile_service.activate(created.id)

    def fake(cls: type, env_file: Path, git_commit: str | None = None) -> AppSettings:
        return settings

    monkeypatch.setattr(booth_admin.AppSettings, "from_env_file", classmethod(fake))
    monkeypatch.setattr(booth_admin, "APP", thai_root)
    frame = thai_root / "frame.png"
    frame.write_bytes(_any_size_frame(720, 700, [(40, 40, 300, 200), (40, 300, 640, 300)]))

    def run(*words: str) -> str:
        code = booth_admin.main(list(words))
        out = capsys.readouterr()
        assert code == 0, out.err
        return str(out.out)

    assert "2 photos" in run("--dry-run", "add-frame", str(frame), "--name", "NY")
    assert "NY = " not in run("list")

    run("add-frame", str(frame), "--name", "NY")
    run("new-event", "New Year", "--copy-from", "base", "--frames", "NY")
    run("activate", "new year")
    run("set", "countdown_seconds=5", "mirror=false", "wait_style=gift", "title=สวัสดี")
    shown = run("show")
    assert "countdown_seconds = 5" in shown
    assert "mirror = False" in shown
    assert "title = 'สวัสดี'" in shown
    run("enable", "--event", "base", "NY")
    assert "base: " in run("disable", "--event", "base", "NY")
    listed = run("list")
    assert "* New Year: custom_" in listed
    assert "  base: strip_2x6" in listed
    assert list((thai_root / ".local" / "backups" / "booth-admin").iterdir())

    assert "NY -> New Year NY" in run("rename-frame", "NY", "New Year NY")
    run("rename-frame", "New Year NY", "NY")

    # Refusals: a frame still offered, an unknown setting, a wrong value.
    assert booth_admin.main(["remove-frame", "NY"]) == 1
    assert booth_admin.main(["set", "nonsense=1"]) == 1
    assert booth_admin.main(["set", "countdown_seconds=soon"]) == 1
