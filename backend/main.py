"""TripSphere Python Backend Entry Point.

Runs as a full FastAPI + Uvicorn application when `fastapi` and `uvicorn` are installed
(e.g. local development / production deployment via `pip install -r requirements.txt`),
and seamlessly falls back to a multi-threaded Python 3.11 HTTP server sharing the exact
same SQLite/MySQL database layer, security engine, integrations, and API dispatcher.
"""

from __future__ import annotations

import json
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict
from urllib.parse import parse_qs, urlparse

# Ensure workspace root is importable when executed as `python3 backend/main.py`
_ROOT = str(Path(__file__).resolve().parent.parent)
if _ROOT not in sys.path:
    sys.path.insert(0, _ROOT)

from backend.config import settings
from backend.database import init_database
from backend.routers.api_dispatcher import dispatch_request

# Initialize normalized 20-table database and demo schedules on import/startup
init_database()


def create_fastapi_app() -> Any:
    """Create a FastAPI ASGI application if FastAPI is installed."""
    from fastapi import FastAPI, Request, Response  # type: ignore

    fastapi_app = FastAPI(
        title="TripSphere API",
        description="Unified Bus, Train & Flight Booking Platform — Python Backend",
        version="1.0.0",
    )

    @fastapi_app.api_route("/api/{full_path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
    async def catch_all_api(request: Request, full_path: str) -> Response:
        body_json: Dict[str, Any] = {}
        raw = await request.body()
        if raw:
            try:
                body_json = json.loads(raw.decode("utf-8"))
            except Exception:
                body_json = {}

        query = dict(request.query_params)
        headers = dict(request.headers)
        client_ip = request.client.host if request.client else "127.0.0.1"
        resp = dispatch_request(
            method=request.method,
            path=f"/api/{full_path}",
            query=query,
            headers=headers,
            body_json=body_json,
            client_ip=client_ip,
        )
        return Response(
            content=resp.to_bytes(),
            status_code=resp.status_code,
            media_type=resp.content_type.split(";")[0],
            headers=resp.extra_headers,
        )

    return fastapi_app


try:
    app = create_fastapi_app()
except ImportError:
    app = None


class TripSphereHTTPHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        # Keep logs concise and never print Authorization headers or payloads
        sys.stdout.write(f"[TripSphere Python API] {self.command} {self.path.split('?')[0]}\n")
        sys.stdout.flush()

    def _handle(self) -> None:
        parsed = urlparse(self.path)
        query = {k: v[0] for k, v in parse_qs(parsed.query).items() if v}

        body_json: Dict[str, Any] = {}
        content_len = int(self.headers.get("Content-Length", "0") or "0")
        if content_len > 0:
            if content_len > 1_048_576:
                self._send_json(413, {"detail": "Request payload too large."})
                return
            raw = self.rfile.read(content_len)
            try:
                body_json = json.loads(raw.decode("utf-8"))
            except Exception:
                self._send_json(400, {"detail": "Request body must be valid JSON."})
                return

        headers = {k: v for k, v in self.headers.items()}
        client_ip = self.headers.get("X-Forwarded-For", self.client_address[0]).split(",")[0].strip()

        resp = dispatch_request(
            method=self.command,
            path=parsed.path,
            query=query,
            headers=headers,
            body_json=body_json,
            client_ip=client_ip,
        )
        payload = resp.to_bytes()
        self.send_response(resp.status_code)
        self.send_header("Content-Type", resp.content_type)
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        for hk, hv in resp.extra_headers.items():
            self.send_header(hk, hv)
        self.end_headers()
        self.wfile.write(payload)

    def _send_json(self, code: int, obj: Dict[str, Any]) -> None:
        raw = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:
        self._handle()

    def do_POST(self) -> None:
        self._handle()

    def do_PUT(self) -> None:
        self._handle()

    def do_PATCH(self) -> None:
        self._handle()

    def do_DELETE(self) -> None:
        self._handle()


def run_server(host: str = "127.0.0.1", port: int = 8765) -> None:
    if app is not None:
        try:
            import uvicorn  # type: ignore
            uvicorn.run(app, host=host, port=port, log_level="info")
            return
        except ImportError:
            pass

    server = ThreadingHTTPServer((host, port), TripSphereHTTPHandler)
    sys.stdout.write(f"TripSphere Python backend listening on http://{host}:{port}\n")
    sys.stdout.flush()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    run_server(host="127.0.0.1", port=settings.python_backend_port)
