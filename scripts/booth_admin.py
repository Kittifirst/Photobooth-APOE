"""Booth maintenance from this PC: frames, events and event settings, through the app's services.

No sign-in and no stored password: it works on the instance's own files, so only someone who can
already run programs on the booth PC can use it. Run it through booth-admin.ps1, which stops the
booth around a change. Usage and limits: BOOTH-ADMIN.md.
"""

from __future__ import annotations

import argparse
import dataclasses
import json
import shutil
import sqlite3
import sys
import tempfile
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from enum import Enum
from pathlib import Path
from typing import Any

APP = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(APP / "backend" / "src"))

from photobooth.container import Container  # noqa: E402
from photobooth.core.config import AppSettings  # noqa: E402
from photobooth.core.instance_guard import InstanceLock  # noqa: E402

DRIVE_FOLDERS = "google-drive-events.json"
READ_ONLY = {"list", "show"}
# Settings with their own commands, or that point at files this tool does not upload.
NOT_SETTABLE = {"name", "enabled_layouts"}


class Problem(Exception):
    """Something the person asking has to fix; printed without a traceback."""


def busy_minutes_ago(db: Path) -> float | None:
    """Minutes since a guest last touched the booth, or None when nobody ever did."""
    with sqlite3.connect(f"file:{db.as_posix()}?mode=ro", uri=True) as con:
        last = con.execute("select max(last_activity_at) from booth_sessions").fetchone()[0]
    if not last:
        return None
    seen = datetime.fromisoformat(last).replace(tzinfo=UTC)
    return (datetime.now(UTC) - seen).total_seconds() / 60


def _rebased(settings: AppSettings, root: Path) -> AppSettings:
    """The same settings with every data and config path under another folder."""
    paths: dict[str, Path] = {"instance_root": root}
    for name in ("data_dir", "db_path", "storage_dir", "backups_dir", "logs_dir", "config_dir"):
        value: Path = getattr(settings, name)
        inside = value.is_relative_to(settings.instance_root)
        paths[name] = root / (value.relative_to(settings.instance_root) if inside else name)
    return settings.model_copy(update=paths)


def _copy_state(settings: AppSettings, target: Path, *, everything_in_config: bool) -> None:
    """The database (a consistent copy), the frame and picture files, and the config."""
    moved = _rebased(settings, target)
    db = moved.db_path
    db.parent.mkdir(parents=True, exist_ok=True)
    source = sqlite3.connect(f"file:{settings.db_path.as_posix()}?mode=ro", uri=True)
    copy = sqlite3.connect(db)
    try:
        source.backup(copy)
    finally:
        source.close()
        copy.close()
    assets = settings.storage_dir / "assets"
    if assets.is_dir():
        shutil.copytree(assets, moved.storage_dir / "assets", dirs_exist_ok=True)
    config = moved.config_dir
    config.mkdir(parents=True, exist_ok=True)
    for item in settings.config_dir.glob("*"):
        # A dry run takes no sign-in or password file with it.
        if item.is_file() and (everything_in_config or item.name == DRIVE_FOLDERS):
            shutil.copy2(item, config / item.name)


@contextmanager
def opened(settings: AppSettings) -> Iterator[Container]:
    with InstanceLock(settings.lock_path):
        container = Container(settings)
        try:
            yield container
        finally:
            container.close()


@contextmanager
def trial_copy(settings: AppSettings) -> Iterator[AppSettings]:
    """The same instance copied to a temporary folder, so nothing real can change."""
    with tempfile.TemporaryDirectory(prefix="pb-booth-admin-", ignore_cleanup_errors=True) as tmp:
        _copy_state(settings, Path(tmp), everything_in_config=False)
        yield _rebased(settings, Path(tmp))


def find_event(container: Container, name: str | None) -> Any:
    events = container.profile_service.list_profiles()
    if name is None:
        active = container.profile_service.get_active()
        if active is None:
            raise Problem("no event is active; name one with --event")
        return active
    wanted = " ".join(name.split()).casefold()
    for event in events:
        if event.settings.name_key == wanted:
            return event
    raise Problem(f"no event '{name}'. Events: {', '.join(e.settings.name for e in events)}")


def frame_keys(container: Container, names: list[str]) -> list[str]:
    """Each name is a frame's name or its photo-size key; the event stores the key."""
    frames = container.frame_service.list_frames()
    keys: list[str] = []
    for name in names:
        by_key = {f.template_key for f in frames if f.template_key == name}
        by_name = {f.template_key for f in frames if f.name.casefold() == name.casefold()}
        found = by_key or by_name
        if len(found) != 1:
            why = "matches several sizes, use the key" if found else "is not a frame"
            raise Problem(f"'{name}' {why} (see: list)")
        keys.extend(found)
    return keys


def save_event(container: Container, event: Any, **changes: Any) -> Any:
    settings = dataclasses.replace(event.settings, **changes)
    return container.profile_service.update(event.id, settings, event.revision)


def parsed(current: Any, text: str) -> Any:
    """The typed value of one setting, shaped like the value it has now."""
    if isinstance(current, str) and not isinstance(current, Enum):
        return text
    try:
        value = json.loads(text)
    except json.JSONDecodeError:
        value = text
    if isinstance(current, Enum):
        try:
            return type(current)(value)
        except ValueError as exc:
            choices = ", ".join(str(m.value) for m in type(current))
            raise Problem(f"choose one of: {choices}") from exc
    if dataclasses.is_dataclass(current) and isinstance(value, dict):
        unknown = set(value) - {f.name for f in dataclasses.fields(current)}
        if unknown:
            raise Problem(f"unknown part: {', '.join(sorted(unknown))}")
        return dataclasses.replace(
            current, **{k: parsed(getattr(current, k), _text(v)) for k, v in value.items()}
        )
    if isinstance(current, tuple) and isinstance(value, list):
        return tuple(value)
    if isinstance(current, bool):
        if isinstance(value, bool):
            return value
        raise Problem("write true or false")
    if isinstance(current, int | float) and isinstance(value, int | float):
        return value
    if current is None:
        return value
    raise Problem(f"'{text}' does not fit this setting (now: {current!r})")


def _text(value: Any) -> str:
    return value if isinstance(value, str) else json.dumps(value)


def show_list(container: Container) -> None:
    events = container.profile_service.list_profiles()
    frames = container.frame_service.list_frames()
    print("events:")
    for event in events:
        mark = "* " if event.is_active else "  "
        layouts = event.settings.enabled_layouts
        print(f"{mark}{event.settings.name}: {', '.join(layouts) or '(no frames)'}")
    print("frames (name = key):")
    for frame in frames:
        print(f"  {frame.name} = {frame.template_key}{' (built in)' if frame.builtin else ''}")


def run(container: Container, args: argparse.Namespace) -> None:
    service = container.profile_service
    frames = container.frame_service
    if args.command == "list":
        show_list(container)
    elif args.command == "show":
        event = find_event(container, args.event)
        for field in dataclasses.fields(event.settings):
            print(f"{field.name} = {getattr(event.settings, field.name)!r}")
    elif args.command == "add-frame":
        event = find_event(container, args.event) if args.event else None
        data = Path(args.file).read_bytes()
        frame = frames.upload("auto", args.name, data)
        slots = len(container.template_service.get(frame.template_key).slots)
        print(f"added {frame.name} = {frame.template_key}: {slots} photos")
        if event:
            layouts = event.settings.enabled_layouts
            save_event(container, event, enabled_layouts=(*layouts, frame.template_key))
            print(f"offered in {event.settings.name}")
    elif args.command in ("enable", "disable"):
        event = find_event(container, args.event)
        keys = frame_keys(container, args.frames)
        layouts = event.settings.enabled_layouts
        if args.command == "enable":
            new = (*layouts, *[k for k in dict.fromkeys(keys) if k not in layouts])
        else:
            new = tuple(k for k in layouts if k not in keys)
        saved = save_event(container, event, enabled_layouts=new)
        count = len(saved.settings.enabled_layouts)
        print(f"{event.settings.name}: {len(layouts)} -> {count} sizes")
    elif args.command == "remove-frame":
        matches = [f for f in frames.list_frames() if f.name.casefold() == args.name.casefold()]
        if len(matches) != 1:
            raise Problem(f"'{args.name}' is not one uploaded frame (see: list)")
        used = [
            e.settings.name
            for e in service.list_profiles()
            if matches[0].template_key in e.settings.enabled_layouts
        ]
        if used:
            raise Problem(f"still offered in {', '.join(used)}: disable it there first")
        frames.delete(matches[0].id)
        print(f"removed {matches[0].name}")
    elif args.command == "rename-frame":
        matches = [f for f in frames.list_frames() if f.name.casefold() == args.name.casefold()]
        if len(matches) != 1:
            raise Problem(f"'{args.name}' is not one uploaded frame (see: list)")
        saved = frames.rename(matches[0].id, args.new_name)
        print(f"{matches[0].name} -> {saved.name}")
    elif args.command == "category":
        put = getattr(frames, "set_category", None)
        if put is None:
            raise Problem("this version of the app has no frame categories yet")
        wanted = {n.casefold() for n in args.frames}
        found = [f for f in frames.list_frames() if f.name.casefold() in wanted]
        missing = wanted - {f.name.casefold() for f in found}
        if missing:
            raise Problem(f"not a frame: {', '.join(sorted(missing))} (see: list)")
        for frame in found:
            saved = put(frame.id, args.category)
            print(f"{saved.name}: category '{saved.category}'")
    elif args.command == "new-event":
        source = find_event(container, args.copy_from)
        keys = frame_keys(container, args.frames) if args.frames else None
        event = service.duplicate(source.id, args.name)
        if keys:
            event = save_event(container, event, enabled_layouts=tuple(dict.fromkeys(keys)))
        folders_file = container.settings.config_dir / DRIVE_FOLDERS
        if folders_file.is_file():
            folders = json.loads(folders_file.read_text(encoding="utf-8"))
            if source.id in folders:
                folders[event.id] = folders[source.id]
                folders_file.write_text(json.dumps(folders, indent=2), encoding="utf-8")
        print(f"created {event.settings.name} from {source.settings.name} (not active yet)")
    elif args.command == "activate":
        event = find_event(container, args.event_name)
        before = service.get_active()
        service.activate(event.id)
        was = before.settings.name if before else "none"
        print(f"active event: {was} -> {event.settings.name}")
    elif args.command == "set":
        event = find_event(container, args.event)
        changes: dict[str, Any] = {}
        names = {f.name for f in dataclasses.fields(event.settings)} - NOT_SETTABLE
        for pair in args.pairs:
            key, sep, text = pair.partition("=")
            if not sep or key not in names:
                raise Problem(f"write key=value; keys: {', '.join(sorted(names))}")
            changes[key] = parsed(getattr(event.settings, key), text)
        saved = save_event(container, event, **changes)
        for key in changes:
            was, now = getattr(event.settings, key), getattr(saved.settings, key)
            print(f"{event.settings.name}.{key}: {was!r} -> {now!r}")


def parser() -> argparse.ArgumentParser:
    top = argparse.ArgumentParser(prog="booth-admin", description=__doc__)
    top.add_argument("--env-file", default=str(APP / ".local/Main/config/photobooth.env"))
    top.add_argument("--dry-run", action="store_true", help="try it on a throwaway copy")
    top.add_argument("--force", action="store_true", help="change even if a guest was just here")
    top.add_argument("--check-idle", action="store_true", help=argparse.SUPPRESS)
    sub = top.add_subparsers(dest="command", required=True)
    sub.add_parser("list")
    sub.add_parser("show").add_argument("--event")
    add = sub.add_parser("add-frame")
    add.add_argument("file")
    add.add_argument("--name", required=True)
    add.add_argument("--event")
    for name in ("enable", "disable"):
        cmd = sub.add_parser(name)
        cmd.add_argument("frames", nargs="+")
        cmd.add_argument("--event")
    sub.add_parser("remove-frame").add_argument("name")
    rename = sub.add_parser("rename-frame")
    rename.add_argument("name")
    rename.add_argument("new_name")
    group = sub.add_parser("category")
    group.add_argument("category", help='group name, or "" to take the frames out')
    group.add_argument("frames", nargs="+")
    new = sub.add_parser("new-event")
    new.add_argument("name")
    new.add_argument("--copy-from")
    new.add_argument("--frames", nargs="+")
    sub.add_parser("activate").add_argument("event_name")
    change = sub.add_parser("set")
    change.add_argument("pairs", nargs="+", metavar="key=value")
    change.add_argument("--event")
    return top


def main(argv: list[str] | None = None) -> int:
    args = parser().parse_args(argv)
    try:
        settings = AppSettings.from_env_file(Path(args.env_file))
        writes = args.command not in READ_ONLY and not args.dry_run
        if writes and not args.force:
            minutes = busy_minutes_ago(settings.db_path)
            if minutes is not None and minutes < 5:
                raise Problem(f"a guest used the booth {minutes:.0f} min ago; wait, or use --force")
        if args.check_idle:
            return 0
        if writes:
            stamp = datetime.now().strftime("%Y%m%d-%H%M%S-%f")
            backup = APP / ".local" / "backups" / "booth-admin" / stamp
            _copy_state(settings, backup, everything_in_config=True)
            print(f"backup: {backup}")
            with opened(settings) as container:
                run(container, args)
        else:
            if args.dry_run:
                print("DRY RUN: on a copy, nothing real changes")
            with trial_copy(settings) as copy, opened(copy) as container:
                run(container, args)
    except Exception as exc:  # the services explain refusals in their own words
        print(f"error: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")  # Thai names on a cp1252 console
    sys.exit(main())
