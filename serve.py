"""Serve Aurora Studio locally during development."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from functools import partial

class StudioHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

if __name__ == "__main__":
    root = Path(__file__).resolve().parent
    handler = partial(StudioHandler, directory=str(root))
    print("Aurora Studio: http://localhost:8080", flush=True)
    ThreadingHTTPServer(("127.0.0.1", 8080), handler).serve_forever()
