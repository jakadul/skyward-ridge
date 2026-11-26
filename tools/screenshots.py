"""Take the entry's screenshots: serve game/ locally, open each ?shot= scene in Chromium at
1280x720, wait for the scene to finish staging, and save a JPEG under screenshots/.
Usage: python3 tools/screenshots.py [--only name] [--out dir]
"""
import argparse, http.server, os, socketserver, sys, threading, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = [("1-harbor-final.jpg", "approach"), ("2-ring-run.jpg", "rings"), ("3-sorties.jpg", "title"), ("4-landing-debrief.jpg", "debrief")]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve(port):
    handler = lambda *a, **k: Quiet(*a, directory=os.path.join(ROOT, "game"), **k)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", port), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only")
    ap.add_argument("--out", default=os.path.join(ROOT, "screenshots"))
    ap.add_argument("--port", type=int, default=8765)
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)
    httpd = serve(args.port)
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        errors = []
        page.on("console", lambda m: errors.append(m.text) if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        for name, scene in SHOTS:
            if args.only and args.only != scene:
                continue
            t0 = time.time()
            page.goto(f"http://127.0.0.1:{args.port}/index.html?shot={scene}")
            page.wait_for_function("window.__shotReady === true", timeout=180000)
            page.wait_for_timeout(400)
            path = os.path.join(args.out, name)
            page.screenshot(path=path, type="jpeg", quality=88)
            print(f"{name}: {os.path.getsize(path)} bytes in {time.time() - t0:.1f}s")
        for e in errors:
            print("console:", e, file=sys.stderr)
        browser.close()
    httpd.shutdown()


if __name__ == "__main__":
    main()
