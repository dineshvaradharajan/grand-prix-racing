"""Local dev server for the game: like `python3 -m http.server`, but tells the browser not to cache,
so a refresh always picks up edited scripts instead of mixing old and new files."""
import http.server, sys

class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8123
http.server.ThreadingHTTPServer(('127.0.0.1', port), NoCache).serve_forever()
