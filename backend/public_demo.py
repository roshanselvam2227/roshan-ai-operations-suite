"""Public demo boundary. One event loop owns the session registry."""
import asyncio
from collections import deque
from contextlib import contextmanager
from contextvars import ContextVar
from functools import lru_cache
import os
import re
import secrets
import sqlite3
import threading
from time import monotonic

from fastapi.responses import HTMLResponse, JSONResponse
from paths import WEB

COOKIE = "__Host-roshan-demo"
TTL = 1800
MAX_GUESTS = 96
READ = {"briefing", "overview", "inventory", "options", "documents", "benchmark"}
WRITE = {"ask", "inventory/report", "analyst/preview", "analyst/analyse", "analyst/chart",
         "analyst/ask", "analyst/report", "documents/read", "documents/ask", "workflow/start",
         "workflow/progress", "benchmark"}
current = ContextVar("demo_visitor")
visitors = {}
recent = deque()
workers = asyncio.Semaphore(3)


def hostname():
    host = os.environ.get("RENDER_EXTERNAL_HOSTNAME", "")
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]*\.onrender\.com", host):
        raise RuntimeError("Set RENDER_EXTERNAL_HOSTNAME to the service's onrender.com hostname.")
    return host


class Guest:
    def __init__(self):
        self.lock = threading.RLock()
        self.owner = secrets.token_urlsafe(24)
        self.used = monotonic()
        self.active = 0
        self.rate = deque()
        self.expensive = deque()
        self.db = None

    @contextmanager
    def connection(self):
        # One connection per visitor. SQLite enforces a 256 KiB upper bound.
        with self.lock:
            if self.db is None:
                self.db = sqlite3.connect(":memory:", check_same_thread=False)
                self.db.execute("PRAGMA page_size=4096")
                self.db.execute("PRAGMA max_page_count=64")
                self.db.execute("PRAGMA temp_store=MEMORY")
            try:
                yield self.db
            except sqlite3.DatabaseError as exc:
                raise ValueError("This demo comparison is full. Remove an entry or use shorter replies.") from exc


def expire(now):
    for key, guest in list(visitors.items()):
        if not guest.active and now - guest.used >= TTL:
            visitors.pop(key)
            if guest.db is not None:
                guest.db.close()


def allowed(queue, now, limit, interval=60):
    while queue and queue[0] <= now - interval:
        queue.popleft()
    if len(queue) >= limit:
        return False
    queue.append(now)
    return True


def deny(message, status=403):
    return JSONResponse({"error": message}, status_code=status, headers={"Cache-Control": "no-store"})


def protect(response, asset=False):
    response.headers.update({
        "Cache-Control": "public, max-age=31536000, immutable" if asset else "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "no-referrer",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
        "Content-Security-Policy": (
            "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
            "worker-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; "
            "base-uri 'none'; form-action 'self'"
        ),
    })
    return response


@lru_cache(1)
def index():
    return (WEB / "index.html").read_text("utf-8").replace('<html ', '<html data-demo="public" ', 1)


async def gate(request, call_next):
    path, method, headers = request.scope["path"], request.method, request.headers
    if path == "/api/health" and method in ("GET", "HEAD"):
        # Render health probes may use an internal hostname.
        return JSONResponse({"suite": "Roshan", "version": 3}, headers={"Cache-Control": "no-store"})
    host = hostname()
    origin = "https://" + host
    if headers.get("host") != host or headers.get("origin", origin) != origin:
        return deny("Use the official demo address.")
    now = monotonic()
    expire(now)
    guest = visitors.get(request.cookies.get(COOKIE))
    if method in ("GET", "HEAD") and path in ("/", "/index.html"):
        page = protect(HTMLResponse(index()))
        if method == "GET" and not guest:
            if len(visitors) >= MAX_GUESTS:
                return deny("All demo sessions are busy. Please try again later.", 429)
            token = secrets.token_urlsafe(32)
            visitors[token] = Guest()
            page.set_cookie(COOKIE, token, secure=True, httponly=True, samesite="lax", path="/")
        elif guest:
            guest.used = now
        return page
    if not path.startswith("/api/"):
        if method not in ("GET", "HEAD") or not path.endswith((".svg", ".jpg", ".png", ".webp", ".js", ".css")):
            return deny("Page unavailable.", 404)
        response = await call_next(request)
        return protect(response, path.startswith("/assets/") and response.status_code == 200)
    action = path[5:]
    if action not in {"GET": READ, "POST": WRITE}.get(method, set()):
        return deny("This action is unavailable in the public demo.", 404)
    if headers.get("x-roshan") != "2":
        return deny("Open the portfolio demo first.")
    if not guest:
        return deny("Your demo session ended. Refresh this page to start again.", 401)
    if method == "POST":
        if headers.get("origin") != origin or headers.get("content-type", "").split(";")[0] != "application/json":
            return deny("Use the demo controls.")
        size = headers.get("content-length", "")
        if not size.isdecimal() or len(size) > 6 or int(size) > 32768 or "transfer-encoding" in headers:
            return deny("Use a shorter entry.", 413)
    if not allowed(recent, now, 320, 10) or not allowed(guest.rate, now, 100, 10):
        return deny("Please wait a moment and try again.", 429)
    if action in ("analyst/analyse", "workflow/start") and not allowed(guest.expensive, now, 12):
        return deny("Please wait a minute before another review.", 429)
    guest.active += 1
    guest.used = now
    marker = current.set(guest)
    try:
        async with workers:
            response = await call_next(request)
        if response.status_code >= 500:
            return deny("The demo is temporarily unavailable. Retry shortly.", 503)
        return protect(response)
    except Exception:
        return deny("The demo could not complete this request.", 500)
    finally:
        current.reset(marker)
        guest.active -= 1
