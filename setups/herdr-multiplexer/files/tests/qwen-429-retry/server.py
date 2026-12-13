import http.server, json, pathlib, sys
COUNT = pathlib.Path(sys.argv[1])
class H(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        n = int(COUNT.read_text()) if COUNT.exists() else 0
        COUNT.write_text(str(n + 1))
        self.rfile.read(int(self.headers.get("Content-Length", 0)))
        if n == 0:
            body = json.dumps({"error": {"message": "Allocated quota exceeded, please increase your quota limit.", "code": "insufficient_quota", "type": "invalid_request_error"}}).encode()
            self.send_response(429); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
        else:
            self.send_response(200); self.send_header("Content-Type", "text/event-stream"); self.end_headers()
            chunks = [
                {"id": "c1", "object": "chat.completion.chunk", "model": "fake-max", "choices": [{"index": 0, "delta": {"role": "assistant", "content": "OK"}, "finish_reason": None}]},
                {"id": "c1", "object": "chat.completion.chunk", "model": "fake-max", "choices": [{"index": 0, "delta": {}, "finish_reason": "stop"}], "usage": {"prompt_tokens": 5, "completion_tokens": 1, "total_tokens": 6}},
            ]
            for c in chunks: self.wfile.write(b"data: " + json.dumps(c).encode() + b"\n\n")
            self.wfile.write(b"data: [DONE]\n\n")
    def log_message(self, *a): pass
http.server.HTTPServer(("127.0.0.1", 8787), H).serve_forever()
