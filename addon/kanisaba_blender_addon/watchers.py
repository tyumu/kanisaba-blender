"""Phase 3 automatic Blender operation watchers via depsgraph_update_post."""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Any, Callable, Optional


@dataclass(frozen=True)
class SceneSnapshot:
    object_names: frozenset[str] = field(default_factory=frozenset)
    modifier_types: frozenset[str] = field(default_factory=frozenset)
    active_mode: str = "OBJECT"


def matches_detector(
    detector: str,
    prev: Optional[SceneSnapshot],
    curr: SceneSnapshot,
) -> bool:
    """Evaluate a single detector string against previous and current scene snapshots.

    Supported detector formats:
      - object_deleted:<NamePrefix>   (e.g. object_deleted:Cube)
      - object_added:<NamePrefix>     (e.g. object_added:Suzanne)
      - modifier_added:<ModifierType> (e.g. modifier_added:MIRROR / BEVEL / SUBSURF)
      - mode_entered:<Mode>           (e.g. mode_entered:EDIT)
    """
    if ":" not in detector:
        return False
    kind, target = detector.split(":", 1)
    kind = kind.strip().lower()
    target = target.strip()
    if not target:
        return False

    if kind == "object_deleted":
        if prev is None:
            return False
        had_before = any(name == target or name.startswith(f"{target}.") for name in prev.object_names)
        has_now = any(name == target or name.startswith(f"{target}.") for name in curr.object_names)
        return had_before and not has_now

    if kind == "object_added":
        has_now = any(name == target or name.startswith(f"{target}.") for name in curr.object_names)
        if prev is None:
            return has_now
        had_before = any(name == target or name.startswith(f"{target}.") for name in prev.object_names)
        return has_now and not had_before

    if kind == "modifier_added":
        return target.upper() in curr.modifier_types

    if kind == "mode_entered":
        return curr.active_mode.upper() == target.upper()

    return False


def evaluate_steps(
    steps: list[dict[str, Any]],
    completed_map: dict[str, bool],
    prev: Optional[SceneSnapshot],
    curr: SceneSnapshot,
) -> list[str]:
    """Return newly completed step IDs whose detector condition is now satisfied."""
    newly_done: list[str] = []
    for step in steps:
        step_id = str(step.get("id", ""))
        detector = str(step.get("detector", "") or "").strip()
        if not step_id or not detector or completed_map.get(step_id, False):
            continue
        if matches_detector(detector, prev, curr):
            newly_done.append(step_id)
    return newly_done


_LAST_SNAPSHOT: Optional[SceneSnapshot] = None
_LAST_CHECK_TS: float = 0.0
_MIN_INTERVAL_SEC: float = 0.5
_CALLBACK: Optional[Callable[[str, str], None]] = None


def _capture_blender_snapshot(scene: Any) -> SceneSnapshot:
    obj_names = frozenset(obj.name for obj in scene.objects)
    mod_types = frozenset(
        mod.type
        for obj in scene.objects
        for mod in getattr(obj, "modifiers", ())
    )
    active_mode = "OBJECT"
    try:
        import bpy  # type: ignore

        active = getattr(bpy.context, "active_object", None)
        if active is not None and hasattr(active, "mode"):
            active_mode = str(active.mode)
    except Exception:
        pass
    return SceneSnapshot(object_names=obj_names, modifier_types=mod_types, active_mode=active_mode)


def _depsgraph_handler(scene: Any, _depsgraph: Any = None) -> None:
    global _LAST_SNAPSHOT, _LAST_CHECK_TS
    now = time.monotonic()
    if now - _LAST_CHECK_TS < _MIN_INTERVAL_SEC:
        return
    _LAST_CHECK_TS = now

    try:
        import bpy  # type: ignore
        from .api_client import STATE
        from .ui_panel import get_prefs

        prefs = get_prefs(bpy.context)
        if prefs is None or not getattr(prefs, "auto_detect_enabled", True):
            return

        curr = _capture_blender_snapshot(scene)
        prev = _LAST_SNAPSHOT
        _LAST_SNAPSHOT = curr

        if not STATE.courses:
            return

        selected_slug = getattr(prefs, "selected_course_slug", "")
        current = next(
            (c for c in STATE.courses if c.get("slug") == selected_slug),
            STATE.courses[0],
        )
        slug = str(current.get("slug", ""))
        steps = current.get("steps") or []
        completed_map = STATE.progress.get(slug, {})

        matched_ids = evaluate_steps(steps, completed_map, prev, curr)
        if matched_ids and _CALLBACK is not None:
            for step_id in matched_ids:
                _CALLBACK(slug, step_id)
    except Exception:
        return


def register_watchers(on_step_detected: Optional[Callable[[str, str], None]] = None) -> None:
    """Register depsgraph_update_post handler for automatic step detection."""
    global _CALLBACK, _LAST_SNAPSHOT
    _CALLBACK = on_step_detected
    _LAST_SNAPSHOT = None
    try:
        import bpy  # type: ignore

        if _depsgraph_handler not in bpy.app.handlers.depsgraph_update_post:
            bpy.app.handlers.depsgraph_update_post.append(_depsgraph_handler)
    except ImportError:
        pass


def unregister_watchers() -> None:
    """Unregister depsgraph_update_post handler cleanly."""
    global _CALLBACK, _LAST_SNAPSHOT
    _CALLBACK = None
    _LAST_SNAPSHOT = None
    try:
        import bpy  # type: ignore

        if _depsgraph_handler in bpy.app.handlers.depsgraph_update_post:
            bpy.app.handlers.depsgraph_update_post.remove(_depsgraph_handler)
    except ImportError:
        pass
