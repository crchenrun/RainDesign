import argparse
import io
import ipaddress
import subprocess
import sys
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
         '.svg': 'image/svg+xml', '.json': 'application/json', '.md': 'text/plain'}


class PreviewServer(ThreadingHTTPServer):
    request_queue_size = 64


class Preview(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *args):
        pass

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        path = urlsplit(self.path).path
        name = path[1:] if path.startswith('/') else ''
        if path == '/':
            name = 'index.html'
        elif '/' not in name and name != '404' and name + '.html' in self.server.files:
            name += '.html'
        found = name in self.server.files
        if not found:
            name = '404.html'
        body = self.server.files[name]
        self.send_response(200 if found else 404)
        self.send_header('Content-Type', TYPES[Path(name).suffix] + '; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)


def cloud_shell_address():
    networks = [ipaddress.ip_network(block) for block in ('10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16')]
    addresses = subprocess.check_output(['hostname', '-I'], text=True, timeout=5).split()
    private = {value for value in addresses if any(ipaddress.ip_address(value) in net for net in networks)}
    if len(private) != 1:
        raise ValueError('无法确定唯一的 Cloud Shell 内网 IPv4 地址，已停止预览。')
    return private.pop()


def preview(data, port, *, cloud_shell=False):
    host = cloud_shell_address() if cloud_shell else '127.0.0.1'
    with PreviewServer((host, port), Preview) as server:
        with zipfile.ZipFile(io.BytesIO(data)) as package:
            server.files = {name: package.read(name) for name in package.namelist()}
        if cloud_shell:
            print('阿里云 Cloud Shell 请在「网页预览」中选择端口 60000。按 Ctrl+C 停止。', flush=True)
        else:
            print(f'http://127.0.0.1:{server.server_port} RainDesign showcase', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--port', type=int, default=60000)
    mode.add_argument('--cloud-shell', action='store_true', help='仅在阿里云临时实例中启用内网预览')
    options = parser.parse_args()
    with zipfile.ZipFile(sys.argv[0]) as app:
        data = app.read('site.zip')
    preview(data, options.port, cloud_shell=options.cloud_shell)
