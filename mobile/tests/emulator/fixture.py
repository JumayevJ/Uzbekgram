"""Disposable UI fixtures. No real email, user credentials or database access."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json

USER = dict(id='fixture-user', username='emulator', firstName='Emulyator', lastName='Sinov', bio='', email='android@example.test')

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        data = {'user': USER} if self.path == '/api/auth/me' else []
        if self.path == '/api/conversations':
            data = [dict(id='fixture-chat', peer=dict(id='fixture-peer', username='sinov', firstName='Sinov', lastName='Suhbat'), lastMessage=None, unreadCount=0)]
        elif self.path.startswith('/api/conversations/fixture-chat/messages'):
            data = dict(messages=[], nextCursor=None)
        self.respond(data)

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get('Content-Length', '0'))) or '{}')
        if self.path.endswith('/start'):
            self.respond(dict(attemptId='fixture-attempt', resendAfter=1))
        elif self.path.endswith('/verify'):
            self.respond(dict(token='fixture-session', user=USER) if body.get('code') == '012345' else {'message': 'Kod noto‘g‘ri.'}, 201 if body.get('code') == '012345' else 401)
        else:
            self.respond({})

    def do_PATCH(self):
        body = json.loads(self.rfile.read(int(self.headers.get('Content-Length', '0'))))
        USER.update({key: value for key, value in body.items() if key in ('firstName', 'lastName', 'bio')})
        self.respond(USER)

    def respond(self, data, status=200):
        encoded = json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

ThreadingHTTPServer(('127.0.0.1', 8765), Handler).serve_forever()
