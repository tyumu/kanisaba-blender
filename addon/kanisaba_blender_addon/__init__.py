"""Kanisaba Blender 講座コンパニオン アドオン (Blender 4.2+)."""

from __future__ import annotations

import webbrowser
from typing import Optional
from urllib.parse import urlencode

import bpy  # type: ignore
from bpy.props import BoolProperty, EnumProperty, StringProperty  # type: ignore

from .api_client import STATE, dispatch_to_main_thread, refresh_all_async, toggle_step_async
from .auth_server import LoopbackAuthSession
from .ui_panel import VIEW3D_PT_kanisaba_panel, get_prefs
from .watchers import register_watchers, unregister_watchers

bl_info = {
    "name": "Kanisaba Blender 講座コンパニオン",
    "author": "tyumu",
    "version": (0, 3, 0),
    "blender": (4, 2, 0),
    "location": "View3D > Sidebar (N) > Blender講座",
    "description": "部内用Blender講座のステップ確認・ショートカット表示・操作自動検知・Web進捗同期を行うコンパニオンアドオン",
    "category": "3D View",
}

_ACTIVE_AUTH_SESSION: Optional[LoopbackAuthSession] = None


def _course_enum_items(_self, _context):
    if not STATE.courses:
        return [("none", "（未取得）", "講座を更新してください")]
    items = []
    for c in STATE.courses:
        slug = str(c.get("slug", ""))
        title = str(c.get("title", slug))
        order = c.get("order", "")
        label = f"L{order}: {title}" if order != "" else title
        items.append((slug, label, str(c.get("description", ""))))
    return items


class KanisabaAddonPreferences(bpy.types.AddonPreferences):
    bl_idname = __package__

    server_url: StringProperty(
        name="講座サイトURL",
        default="https://kanisaba.cloud.run",
        description="部内Blender講座サイトのベースURL",
    )
    api_token: StringProperty(
        name="連携トークン",
        default="",
        subtype="PASSWORD",
        description="ワンクリック連携で自動保存されるAPIトークン",
    )
    discord_username: StringProperty(
        name="Discordユーザー名",
        default="",
    )
    selected_course_slug: EnumProperty(
        name="選択中の講座",
        items=_course_enum_items,
    )
    auto_detect_enabled: BoolProperty(
        name="操作の自動検知",
        default=True,
        description="キューブ削除・モンキー追加・モディファイア追加などを自動でステップ完了にする",
    )

    def draw(self, context: bpy.types.Context) -> None:
        layout = self.layout
        layout.prop(self, "server_url")
        layout.prop(self, "auto_detect_enabled")
        if self.api_token:
            layout.label(text=f"連携済みアカウント: {self.discord_username or 'Discord'}", icon="CHECKMARK")
            layout.operator("kanisaba.logout", text="連携を解除", icon="X")
        else:
            layout.label(text="未連携（3DビューのNパネルからワンクリック連携できます）", icon="INFO")


class KANISABA_OT_login(bpy.types.Operator):
    bl_idname = "kanisaba.login"
    bl_label = "Discordでワンクリック連携"
    bl_description = "ブラウザを開いて講座サイトとBlenderアドオンを連携します"

    def execute(self, context: bpy.types.Context):
        global _ACTIVE_AUTH_SESSION
        prefs = get_prefs(context)
        if prefs is None:
            self.report({"ERROR"}, "アドオン設定を取得できませんでした")
            return {"CANCELLED"}

        if _ACTIVE_AUTH_SESSION is not None:
            _ACTIVE_AUTH_SESSION.cancel()

        server_url = prefs.server_url.rstrip("/")
        STATE.is_authenticating = True
        STATE.status_message = "ブラウザで連携を待機中..."

        def _on_success(token: str, username: str) -> None:
            def _apply() -> None:
                p = get_prefs(bpy.context)
                if p is not None:
                    p.api_token = token
                    p.discord_username = username
                STATE.is_authenticating = False
                STATE.status_message = f"{username or 'Discord'} と連携しました！"
                refresh_all_async(server_url, token)

            dispatch_to_main_thread(_apply)

        def _on_error(message: str) -> None:
            def _apply() -> None:
                STATE.is_authenticating = False
                STATE.status_message = message

            dispatch_to_main_thread(_apply)

        session = LoopbackAuthSession(on_success=_on_success, on_error=_on_error)
        port, state = session.start()
        _ACTIVE_AUTH_SESSION = session

        query = urlencode({"port": str(port), "state": state})
        webbrowser.open(f"{server_url}/auth/addon?{query}")
        return {"FINISHED"}


class KANISABA_OT_logout(bpy.types.Operator):
    bl_idname = "kanisaba.logout"
    bl_label = "連携解除"
    bl_description = "保存されているアドオン連携トークンを削除します"

    def execute(self, context: bpy.types.Context):
        prefs = get_prefs(context)
        if prefs is not None:
            prefs.api_token = ""
            prefs.discord_username = ""
        STATE.progress = {}
        STATE.status_message = "連携を解除しました"
        return {"FINISHED"}


class KANISABA_OT_refresh(bpy.types.Operator):
    bl_idname = "kanisaba.refresh"
    bl_label = "講座を更新"
    bl_description = "サイトから最新の講座一覧と進捗を取得します"

    def execute(self, context: bpy.types.Context):
        prefs = get_prefs(context)
        if prefs is None:
            return {"CANCELLED"}
        refresh_all_async(prefs.server_url, prefs.api_token)
        return {"FINISHED"}


class KANISABA_OT_toggle_step(bpy.types.Operator):
    bl_idname = "kanisaba.toggle_step"
    bl_label = "ステップ完了切替"
    bl_description = "ステップの完了状態を切り替え、連携中はサイトと同期します"

    course_slug: StringProperty()
    step_id: StringProperty()
    next_done: BoolProperty()

    def execute(self, context: bpy.types.Context):
        prefs = get_prefs(context)
        if prefs is None:
            return {"CANCELLED"}
        toggle_step_async(
            prefs.server_url,
            prefs.api_token,
            self.course_slug,
            self.step_id,
            self.next_done,
        )
        return {"FINISHED"}


class KANISABA_OT_open_web(bpy.types.Operator):
    bl_idname = "kanisaba.open_web"
    bl_label = "Webで開く"
    bl_description = "選択中の講座ページをブラウザで開きます"

    def execute(self, context: bpy.types.Context):
        prefs = get_prefs(context)
        if prefs is None:
            return {"CANCELLED"}
        base = prefs.server_url.rstrip("/")
        slug = prefs.selected_course_slug
        url = f"{base}/courses/{slug}" if slug and slug != "none" else base
        webbrowser.open(url)
        return {"FINISHED"}


def _on_auto_step_detected(course_slug: str, step_id: str) -> None:
    prefs = get_prefs(bpy.context)
    if prefs is None:
        return
    STATE.status_message = f"操作を自動検知して完了にしました: {step_id}"
    toggle_step_async(prefs.server_url, prefs.api_token, course_slug, step_id, True)


CLASSES = (
    KanisabaAddonPreferences,
    KANISABA_OT_login,
    KANISABA_OT_logout,
    KANISABA_OT_refresh,
    KANISABA_OT_toggle_step,
    KANISABA_OT_open_web,
    VIEW3D_PT_kanisaba_panel,
)


def register() -> None:
    for cls in CLASSES:
        bpy.utils.register_class(cls)
    register_watchers(on_step_detected=_on_auto_step_detected)


def unregister() -> None:
    global _ACTIVE_AUTH_SESSION
    if _ACTIVE_AUTH_SESSION is not None:
        _ACTIVE_AUTH_SESSION.cancel()
        _ACTIVE_AUTH_SESSION = None
    unregister_watchers()
    for cls in reversed(CLASSES):
        bpy.utils.unregister_class(cls)
