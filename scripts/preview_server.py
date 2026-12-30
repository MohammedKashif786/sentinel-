"""Static preview server with a same-origin proxy for the SentinelML FastAPI backend.

Vercel serves sentinelml-site directly to the production domain, which the backend
already allows through CORS. This script only makes local preview origins work too.
"""

import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1] / "sentinelml-site"
UPSTREAM = "https://sentinelml-api-0ja6.onrender.com"
API_PREFIX = "/ml-api"
PROXY_PATHS = {"/health", "/predict", "/replay", "/policy/dry-run"}
MAX_BODY_BYTES = 2_000_000


class PreviewHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_index(self):
        html = (ROOT / "index.html").read_text()
        html = html.replace(
            '<script src="./js/ml-backend.js"></script>',
            f'<script>window.SENTINEL_ML_API_BASE="{API_PREFIX}";</script>\n'
            '<script src="./js/ml-backend.js"></script>',
        )
        body = html.encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def proxy(self, upstream_path):
        if upstream_path not in PROXY_PATHS:
            self.send_error(404)
            return
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length > MAX_BODY_BYTES:
            self.send_error(413)
            return
        body = self.rfile.read(length) if length else None
        headers = {"Accept": "application/json"}
        if self.headers.get("Content-Type"):
            headers["Content-Type"] = self.headers["Content-Type"]
        query = urlsplit(self.path).query
        target = f"{UPSTREAM}{upstream_path}" + (f"?{query}" if query else "")
        request = Request(target, data=body, headers=headers, method=self.command)
        try:
            with urlopen(request, timeout=60) as response:
                payload = response.read()
                status = response.status
        except HTTPError as error:
            payload = error.read()
            status = error.code
        except (URLError, TimeoutError):
            payload = b'{"detail":"ML backend is unreachable"}'
            status = 502
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path in ("/", "/index.html"):
            self.send_index()
        elif path.startswith(f"{API_PREFIX}/"):
            self.proxy(path[len(API_PREFIX) :])
        else:
            super().do_GET()

    def do_POST(self):
        path = urlsplit(self.path).path
        if path.startswith(f"{API_PREFIX}/"):
            self.proxy(path[len(API_PREFIX) :])
        else:
            self.send_error(404)


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 4174
    print(f"SentinelML preview: http://localhost:{port}", flush=True)
    ThreadingHTTPServer(("0.0.0.0", port), PreviewHandler).serve_forever()
