"""Asynchronous HTTP API client and state cache for Kanisaba Blender addon."""

from __future__ import annotations

import json
import threading
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from typing import Any, Callable, Optional


@dataclass
class AddonState:
    courses: list[dict[str, Any]] = field(default_factory=list)
    progress: dict[str, dict[str, bool]] = field(default_factory=dict)
    status_message: str = "未取得（「更新」を押して講座を読み込んでください）"
    is_loading: bool = False
    is_authenticating: bool = False


STATE = AddonState()


def dispatch_to_main_thread(fn: Callable[[], None]) -> None:
    """Schedule a callback on Blender's main UI thread (safe fallback outside Blender)."""
    try:
        import bpy  # type: ignore

        def _timer() -> None:
            fn()
            for window in bpy.context.window_manager.windows:
                for area in window.screen.areas:
                    if area.type == "VIEW_3D":
                        area.tag_redraw()
            return None

        bpy.app.timers.register(_timer, first_interval=0.0)
    except ImportError:
        fn()


def _request_json(
    url: str,
    method: str = "GET",
    token: str = "",
    payload: Optional[dict[str, Any]] = None,
    timeout: float = 15.0,
) -> dict[str, Any]:
    headers = {"Accept": "application/json", "User-Agent": "KanisabaBlenderAddon/0.2"}
    data = None
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if payload is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload).encode("utf-8")

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8")
        return json.loads(raw)


def fetch_courses(server_url: str) -> list[dict[str, Any]]:
    base = server_url.rstrip("/")
    data = _request_json(f"{base}/api/courses.json")
    return list(data.get("courses", []))


def fetch_progress(server_url: str, token: str) -> dict[str, dict[str, bool]]:
    if not token:
        return {}
    base = server_url.rstrip("/")
    data = _request_json(f"{base}/api/progress", token=token)
    if not data.get("authenticated"):
        return {}
    return dict(data.get("progress", {}))


def post_step_progress(
    server_url: str,
    token: str,
    course_slug: str,
    step_id: str,
    done: bool,
) -> dict[str, bool]:
    base = server_url.rstrip("/")
    data = _request_json(
        f"{base}/api/progress",
        method="POST",
        token=token,
        payload={"courseSlug": course_slug, "stepId": step_id, "done": done},
    )
    return dict(data.get("progress", {}))


def refresh_all_async(
    server_url: str,
    token: str,
    on_complete: Optional[Callable[[], None]] = None,
) -> None:
    if STATE.is_loading:
        return
    STATE.is_loading = True
    STATE.status_message = "講座データを取得中..."

    def _worker() -> None:
        try:
            courses = fetch_courses(server_url)
            progress = fetch_progress(server_url, token) if token else {}

            def _apply() -> None:
                STATE.courses = courses
                if token:
                    STATE.progress = progress
                STATE.status_message = f"{len(courses)} 件の講座を読み込みました"
                STATE.is_loading = False
                if on_complete:
                    on_complete()

            dispatch_to_main_thread(_apply)
        except (urllib.error.URLError, TimeoutError, ValueError) as exc:
            err_msg = f"通信エラー: {exc}"

            def _apply_err() -> None:
                STATE.status_message = err_msg
                STATE.is_loading = False
                if on_complete:
                    on_complete()

            dispatch_to_main_thread(_apply_err)

    threading.Thread(target=_worker, daemon=True).start()


def toggle_step_async(
    server_url: str,
    token: str,
    course_slug: str,
    step_id: str,
    done: bool,
) -> None:
    course_map = STATE.progress.setdefault(course_slug, {})
    course_map[step_id] = done

    if not token:
        STATE.status_message = "ローカルのみ更新（Discord連携でクラウド同期）"
        return

    STATE.status_message = "進捗を同期中..."

    def _worker() -> None:
        try:
            updated = post_step_progress(server_url, token, course_slug, step_id, done)

            def _apply() -> None:
                STATE.progress[course_slug] = updated
                STATE.status_message = "進捗を同期しました"

            dispatch_to_main_thread(_apply)
        except (urllib.error.URLError, TimeoutError, ValueError) as exc:
            err_msg = f"進捗の同期に失敗: {exc}"

            def _apply_err() -> None:
                STATE.status_message = err_msg

            dispatch_to_main_thread(_apply_err)

    threading.Thread(target=_worker, daemon=True).start()
