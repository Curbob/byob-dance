#!/usr/bin/env python3
"""Tiny static server for the spike: correct .wasm MIME, no caching, 127.0.0.1 only."""
import http.server, os, sys
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8742
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))

class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.wasm': 'application/wasm', '.js': 'text/javascript', '.mjs': 'text/javascript',
                      '.json': 'application/json', '.mp3': 'audio/mpeg', '.wav': 'audio/wav'}
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Security-Policy', "connect-src 'self' data: blob:")  # also covers the workers
        super().end_headers()
    def log_message(self, *a):
        pass

http.server.ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
