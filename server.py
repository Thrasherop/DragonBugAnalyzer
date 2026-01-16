#!/usr/bin/env python3
"""
Lightweight HTTP server to host the Ender Dragon 3D viewer without any
external dependencies. It serves static files (HTML/JS/CSS), exposes a
JSON API to list available datasets, and returns CSV data as JSON. The
datasets are packaged in the static/data folder and referenced by the
viewer.

To run the server locally, execute this script:

    python server.py

Then open http://localhost:8000/ in your browser. The port can be
overridden by setting the PORT environment variable.
"""

import http.server
import os
import json
import urllib.parse
import socketserver
import csv

# Determine the base directory of the application.
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(BASE_DIR)
DATA_DIR = os.path.join(BASE_DIR, 'static', 'data')


class DragonRequestHandler(http.server.SimpleHTTPRequestHandler):
    """Custom HTTP request handler for serving data and static files."""

    def __init__(self, *args, **kwargs):
        # Serve files relative to the application directory
        super().__init__(*args, directory=STATIC_DIR, **kwargs)

    def do_GET(self):
        parsed_path = urllib.parse.urlparse(self.path)
        path = parsed_path.path
        # Serve the HTML interface at the root path. This prevents directory
        # listings from appearing when visiting '/'.
        if path in ('', '/'):  # root path
            index_path = os.path.join(BASE_DIR, 'templates', 'index.html')
            try:
                with open(index_path, 'rb') as f:
                    content = f.read()
            except FileNotFoundError:
                self.send_error(404, "Index file not found")
                return
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(content)))
            self.end_headers()
            self.wfile.write(content)
            return
        if path == '/datasets':
            # Return a list of CSV files in the data directory
            datasets = [
                f for f in os.listdir(DATA_DIR)
                if f.lower().endswith('.csv') and os.path.isfile(os.path.join(DATA_DIR, f))
            ]
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps(datasets).encode('utf-8'))
            return
        elif path.startswith('/data/'):
            # Extract filename after /data/
            filename = path[len('/data/'):]
            filename = urllib.parse.unquote(filename)
            # Prevent directory traversal by normalising and ensuring it stays in DATA_DIR
            safe_path = os.path.normpath(filename)
            file_path = os.path.join(DATA_DIR, safe_path)
            if not file_path.startswith(DATA_DIR) or not file_path.lower().endswith('.csv'):
                self.send_error(400, "Invalid file path")
                return
            if not os.path.exists(file_path):
                self.send_error(404, "File not found")
                return
            # Read CSV using built‑in csv module to avoid external dependencies
            try:
                with open(file_path, newline='', encoding='utf-8') as f:
                    reader = csv.DictReader(f)
                    records = []
                    for row in reader:
                        # Convert numeric fields to floats where possible
                        converted = {}
                        for key, value in row.items():
                            try:
                                converted[key] = float(value)
                            except (ValueError, TypeError):
                                converted[key] = value
                        records.append(converted)
            except Exception as exc:
                self.send_error(500, f"Unable to read file: {exc}")
                return
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps(records).encode('utf-8'))
            return
        else:
            # Delegate to default handler for static assets (HTML/JS/CSS)
            super().do_GET()


def run_server(port=8000):
    """Run the HTTP server on the specified port."""
    # Use ThreadingHTTPServer for better concurrency (Python 3.7+)
    server_address = ('', port)
    HandlerClass = DragonRequestHandler
    # Try to import ThreadingHTTPServer if available
    try:
        from http.server import ThreadingHTTPServer
        httpd = ThreadingHTTPServer(server_address, HandlerClass)
    except ImportError:
        httpd = http.server.HTTPServer(server_address, HandlerClass)
    print(f"Serving on http://localhost:{port}/ (Press Ctrl+C to stop)")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()


if __name__ == '__main__':
    # Allow overriding port via environment variable
    port_str = os.environ.get('PORT', '8000')
    try:
        port = int(port_str)
    except ValueError:
        port = 8000
    run_server(port)