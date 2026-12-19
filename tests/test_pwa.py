"""Local Chromium/WebKit integration test for the isolated PWA layer (no Supabase calls).

Requires Python playwright and Chromium. Run from the repository root:
  python tests/test_pwa.py
Set PWA_BROWSER=webkit to run with Playwright WebKit.
Set CHROMIUM_PATH if the binary is not at /usr/bin/chromium.
"""
import contextlib
import functools
import http.server
import json
import os
from pathlib import Path
import shutil
import tempfile
import threading
from urllib.parse import urljoin

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = json.loads((ROOT / "manifest.webmanifest").read_text())
assert MANIFEST["start_url"] == MANIFEST["scope"] == "./"
assert MANIFEST["display"] == "standalone"
for icon in MANIFEST["icons"]:
    assert (ROOT / icon["src"]).exists()

# Use the exact PWA head markup from ATLAS but not the rest of the application:
# tests must not contact real Supabase or load player data.
source = (ROOT / "index.html").read_text()
head = source.split("<!-- ATLAS PWA:", 1)[1].split("<title>", 1)[0]
fixture = '<!doctype html><html lang="ru"><head><meta charset="utf-8"><!-- ATLAS PWA:' + head + '</head><body><input id="draft" value=""><h1>ATLAS online</h1></body></html>'

class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def do_GET(self):
        if getattr(self.server, "offline", False):
            self.close_connection = True
            return
        if self.path.endswith(("/manifest.webmanifest", "/pwa/offline.html")) and "preview=ok" not in self.headers.get("Cookie", ""):
            self.send_error(403)
            return
        if self.path.endswith("/private-test"):
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(b'{"private":"mock"}')
        else:
            super().do_GET()

def wait_controller(page):
    page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=15000)

def cache_entries(page):
    return page.evaluate("""async () => Promise.all((await caches.keys()).map(async name => ({
      name, urls: (await (await caches.open(name)).keys()).map(r => r.url)
    })))""")

def test(browser, root, path):
    app = root / path
    app.mkdir(parents=True, exist_ok=True)
    shutil.copytree(ROOT / "pwa", app / "pwa")
    for file in ("manifest.webmanifest", "sw.js"):
        shutil.copy(ROOT / file, app)
    (app / "index.html").write_text(fixture)
    handler = functools.partial(Handler, directory=str(root))
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        t = threading.Thread(target=server.serve_forever, daemon=True)
        t.start()
        try:
            webkit = browser.name == "webkit"
            url = f"http://127.0.0.1:{server.server_port}/" + (path.strip("/") + "/" if path else "")
            # Chromium rejects PWA installation in an incognito context.
            ctx = browser.launch_persistent_context(
                "", executable_path=(os.getenv("WEBKIT_PATH") if webkit else
                                     os.getenv("CHROMIUM_PATH", "/usr/bin/chromium")),
                viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True,
            )
            ctx.add_cookies([dict(name="preview", value="ok", url=url, httpOnly=True)])
            page = ctx.new_page()
            page.goto(url)
            wait_controller(page)
            assert page.locator("h1").inner_text() == "ATLAS online"
            manifest = page.evaluate("async () => (await fetch(document.querySelector('link[rel=manifest]').href)).json()")
            assert urljoin(url, manifest["start_url"]) == url
            if not webkit:
                cdp = ctx.new_cdp_session(page)
                errors = cdp.send("Page.getInstallabilityErrors")["installabilityErrors"]
                assert not errors, errors
            assert page.evaluate("async () => (await (await fetch('private-test')).json()).private") == "mock"
            entries = cache_entries(page)
            assert len(entries) == 1 and entries[0]["urls"] == [url + "pwa/offline.html"], entries
            if webkit:
                # WebKit's offline emulation can abort before SW dispatch.
                server.offline = True
                page.goto(url + "?connection=lost")
            else:
                ctx.set_offline(True)
                page.reload()
            assert page.locator("h1").inner_text() == "Нет подключения к интернету"
            assert page.locator("#retry").is_visible()
            assert page.evaluate("async () => { try { await fetch('private-test'); return false; } catch { return true; }}")
            if webkit:
                server.offline = False
            else:
                ctx.set_offline(False)
            page.locator("#retry").click()
            page.wait_for_selector("#draft")
            assert page.locator("h1").inner_text() == "ATLAS online"
            page.fill("#draft","unsaved text")
            # Simulate a new SW release; installed update must wait without reloading.
            worker = app / "sw.js"
            worker.write_text(worker.read_text().replace("cachePrefix + 'v1'", "cachePrefix + 'v2'"))
            page.evaluate("async () => (await navigator.serviceWorker.ready).update()")
            page.wait_for_function("async () => !!(await navigator.serviceWorker.ready).waiting")
            assert page.locator("#draft").input_value() == "unsaved text"
            page.close()
            fresh = ctx.new_page()
            fresh.goto(url)
            wait_controller(fresh)
            fresh.wait_for_function("async () => (await caches.keys()).some(k => k.endsWith(':v2')) && !(await caches.keys()).some(k => k.endsWith(':v1'))")
            assert cache_entries(fresh)[0]["urls"] == [url + "pwa/offline.html"]
            ctx.close()
            print(f"PASS {browser.name} {path or '/'}: manifest, cache isolation, offline/retry, safe update")
        finally:
            server.shutdown()
            t.join()

with sync_playwright() as p, tempfile.TemporaryDirectory() as tmp:
    browser = {"webkit": p.webkit, "chromium": p.chromium}[os.getenv("PWA_BROWSER", "chromium")]
    test(browser, Path(tmp) / "root", "")
    test(browser, Path(tmp) / "nested", "preview/atlas")
