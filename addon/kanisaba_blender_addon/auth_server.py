"""Loopback OAuth HTTP server for one-click Blender addon linking."""

from __future__ import annotations

import hmac
import secrets
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from typing import Callable, Optional
from urllib.parse import parse_qs, urlparse

SUCCESS_HTML = """<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8" />
  <title>連携完了 | 部内Blender講座</title>
  <style>
    body { font-family: sans-serif; background: #1d1d1d; color: #f0f0f0; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }
    .card { background: #282828; border: 1px solid #3d3d3d; border-radius: 12px; padding: 32px; max-width: 420px; text-align: center; }
    h1 { color: #ea7600; font-size: 20px; margin: 0 0 12px; }
    p { font-size: 14px; line-height: 1.6; color: #cccccc; margin: 0; }
  </style>
</head>
<body>
  <div class="card">
    <h1>連携完了！</h1>
    <p>Blender アドオンとの連携が完了しました。<br />このタブを閉じて Blender に戻ってください。</p>
  </div>
</body>
</html>
"""

ERROR_HTML = """<!doctype html>
<html lang="ja">
<head><meta charset="utf-8" /><title>連携エラー</title></head>
<body style="font-family:sans-serif;background:#1d1d1d;color:#f0f0f0;padding:40px;">
  <h1 style="color:#ff5555;">連携に失敗しました</h1>
  <p>パラメータが無効です。Blender の N パネルからもう一度お試しください。</p>
</body>
</html>
"""


class LoopbackAuthSession:
    """Starts a short-lived 127.0.0.1 HTTP server to receive the OAuth token."""

    def __init__(
        self,
        on_success: Callable[[str, str], None],
        on_error: Callable[[str], None],
        timeout_seconds: float = 60.0,
    ) -> None:
        self.state = secrets.token_urlsafe(24)
        self.timeout_seconds = timeout_seconds
        self._on_success = on_success
        self._on_error = on_error
        self._done = threading.Event()
        self._result: Optional[tuple[str, str]] = None
        self._error: Optional[str] = None
        self._server: Optional[HTTPServer] = None
        self._thread: Optional[threading.Thread] = None
        self.port: int = 0

    def start(self) -> tuple[int, str]:
        outer = self

        class CallbackHandler(BaseHTTPRequestHandler):
            def log_message(self, format: str, *args: object) -> None:  # noqa: A002
                return

            def do_GET(self) -> None:  # noqa: N802
                parsed = urlparse(self.path)
                if parsed.path != "/callback":
                    self.send_response(404)
                    self.end_headers()
                    return

                qs = parse_qs(parsed.query)
                token = (qs.get("token") or [""])[0]
                recv_state = (qs.get("state") or [""])[0]
                username = (qs.get("username") or [""])[0]

                if not token or not hmac.compare_digest(recv_state, outer.state):
                    outer._error = "認証 state の検証に失敗しました。"
                    body = ERROR_HTML.encode("utf-8")
                    self.send_response(400)
                    self.send_header("Content-Type", "text/html; charset=utf-8")
                    self.send_header("Content-Length", str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)
                    outer._done.set()
                    return

                outer._result = (token, username)
                body = SUCCESS_HTML.encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                outer._done.set()

        self._server = HTTPServer(("127.0.0.1", 0), CallbackHandler)
        self._server.timeout = 0.5
        self.port = int(self._server.server_address[1])

        self._thread = threading.Thread(target=self._serve_loop, daemon=True)
        self._thread.start()
        return self.port, self.state

    def _serve_loop(self) -> None:
        assert self._server is not None
        deadline = time.monotonic() + self.timeout_seconds
        try:
            while not self._done.is_set() and time.monotonic() < deadline:
                self._server.handle_request()
        finally:
            try:
                self._server.server_close()
            except Exception:
                pass

        if self._result is not None:
            token, username = self._result
            self._on_success(token, username)
        elif self._error is not None:
            self._on_error(self._error)
        else:
            self._on_error("連携がタイムアウトしました（60秒）。もう一度お試しください。")

    def cancel(self) -> None:
        self._done.set()
