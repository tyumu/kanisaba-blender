"""N-panel UI for Kanisaba Blender course companion."""

from __future__ import annotations

import bpy  # type: ignore

from .api_client import STATE


def get_prefs(context: bpy.types.Context):
    addon = context.preferences.addons.get(__package__)
    return addon.preferences if addon else None


class VIEW3D_PT_kanisaba_panel(bpy.types.Panel):
    bl_label = "部内 Blender 講座"
    bl_idname = "VIEW3D_PT_kanisaba_panel"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Blender講座"

    def draw(self, context: bpy.types.Context) -> None:
        layout = self.layout
        prefs = get_prefs(context)
        if prefs is None:
            layout.label(text="アドオン設定を読み込めませんでした", icon="ERROR")
            return

        # 1. Auth box
        auth_box = layout.box()
        if prefs.api_token:
            row = auth_box.row(align=True)
            label = f"連携中: {prefs.discord_username or 'Discord'}"
            row.label(text=label, icon="USER")
            row.operator("kanisaba.logout", text="", icon="X")
        else:
            if STATE.is_authenticating:
                auth_box.label(text="ブラウザで連携を許可してください...", icon="TIME")
            else:
                auth_box.operator("kanisaba.login", text="Discordでワンクリック連携", icon="URL")

        # 2. Refresh & auto-detect toggle
        ctrl_row = layout.row(align=True)
        ctrl_row.operator(
            "kanisaba.refresh",
            text="更新中..." if STATE.is_loading else "講座を更新",
            icon="FILE_REFRESH",
        )
        if prefs.selected_course_slug:
            ctrl_row.operator("kanisaba.open_web", text="Webで開く", icon="WORLD")

        layout.prop(prefs, "auto_detect_enabled", text="操作の自動検知（Phase 3）")

        if STATE.status_message:
            layout.label(text=STATE.status_message, icon="INFO")

        if not STATE.courses:
            return

        # 3. Course selector
        layout.separator()
        layout.prop(prefs, "selected_course_slug", text="講座")

        current = next(
            (c for c in STATE.courses if c.get("slug") == prefs.selected_course_slug),
            STATE.courses[0],
        )
        slug = str(current.get("slug", ""))
        steps = current.get("steps") or []
        progress_map = STATE.progress.get(slug, {})
        done_count = sum(1 for s in steps if progress_map.get(s.get("id", ""), False))

        # 4. Step checklist
        step_box = layout.box()
        header = step_box.row()
        header.label(text=f"ステップ ({done_count}/{len(steps)})", icon="CHECKBOX_HLT")

        for step in steps:
            step_id = str(step.get("id", ""))
            step_label = str(step.get("label", ""))
            shortcut = str(step.get("shortcut", "") or "")
            has_detector = bool(step.get("detector"))
            is_done = bool(progress_map.get(step_id, False))

            col = step_box.column(align=True)
            prefix = "⚡ " if (has_detector and not is_done) else ""
            op = col.operator(
                "kanisaba.toggle_step",
                text=f"{prefix}{step_label}",
                icon="CHECKBOX_HLT" if is_done else "CHECKBOX_DEHLT",
                depress=is_done,
            )
            op.course_slug = slug
            op.step_id = step_id
            op.next_done = not is_done

            if shortcut:
                sub = col.row()
                sub.label(text=f"   ⌨ {shortcut}")
