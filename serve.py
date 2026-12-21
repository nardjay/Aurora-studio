"""Serve Aurora Studio locally during development."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class StudioHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def main():
    parser = argparse.ArgumentParser(description="Serve Aurora Studio over HTTP.")
    parser.add_argument("--host", default="0.0.0.0", help="Bind address (default: 0.0.0.0 for container/preview access)")
    parser.add_argument("--port", type=int, default=8080, help="Port to listen on (default: 8080)")
    args = parser.parse_args()

    root = Path(__file__).resolve().parent
    handler = partial(StudioHandler, directory=str(root))
    server = ThreadingHTTPServer((args.host, args.port), handler)
    display_host = "localhost" if args.host in ("0.0.0.0", "::") else args.host
    print(f"Aurora Studio: http://{display_host}:{args.port} (bound to {args.host})", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
