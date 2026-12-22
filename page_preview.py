import base64
import re
import shutil
import subprocess
import threading
from pathlib import Path
from urllib.parse import urlsplit

from covers import PAGE_HOSTS, ROOT, decode_preview
from library import Problem, url_key


CHROME = Path('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
HOSTS = {name.removeprefix('www.') for name in PAGE_HOSTS}
PATH = re.compile(r'/[a-zA-Z0-9_./~-]{0,1023}')
PRIVATE = re.compile(r'/(?:auth|oauth|logout|login|sign[-_]?out|sign[-_]?in|admin|account|invite|reset|settings|unsubscribe|delete|token|callback|confirm|verify|private|billing|download|redirect)(?:[./_-]|$)', re.I)


def allowed_page(url):
    url_key(url)
    parts = urlsplit(url)
    path = parts.path or '/'
    if (not url.startswith('https://') or parts.hostname.removeprefix('www.') not in HOSTS
            or parts.netloc != parts.hostname or '?' in url or '#' in url
            or not PATH.fullmatch(path) or '//' in path or PRIVATE.search(path)
            or any(part in ('.', '..') for part in path.split('/'))):
        raise Problem('仅支持清单中的公开 HTTPS 页面，不能带参数、片段或敏感路径。可改用标签页截图或本机图片。')
    return url


def resolve_target(library, inbox, data):
    if data.get('confirmed') is not True:
        raise Problem('请先确认允许访问这一个公开网址。')
    if 'snapshot_id' in data:
        identity = data['snapshot_id']
        inbox.path(identity)
        batch = next((entry for entry in inbox.listing()['batches'] if entry['id'] == identity), None)
        index = data.get('snapshot_index')
        if not batch or type(index) is not int or not 0 <= index < batch['count']:
            raise Problem('找不到待审条目，请刷新。', 409)
        item = inbox.read(batch)['rows'][index]
    elif isinstance(data.get('id'), str):
        item = library.get(data['id'])
    else:
        raise Problem('请先选择一条资源。')
    if item['url'] != data.get('url'):
        raise Problem('网址已变化，请刷新后重新核对。', 409)
    return allowed_page(item['url'])


class PagePreview:
    def __init__(self):
        self.slot = threading.BoundedSemaphore(1)
        self.node = shutil.which('node')

    def options(self):
        return dict(hosts=sorted(HOSTS), available=self.available())

    def available(self):
        return bool(self.node and CHROME.is_file())

    def eligible(self, url):
        try:
            return self.available() and urlsplit(allowed_page(url)).path not in ('', '/')
        except Problem:
            return False

    def capture(self, library, inbox, data):
        url = resolve_target(library, inbox, data)
        if not self.available():
            raise Problem('本机截图工具不可用，请使用标签页截图或本机图片。', 503)
        if not self.slot.acquire(blocking=False):
            raise Problem('另一张截图正在生成，请稍后再试。', 429)
        try:
            result = subprocess.run([self.node, str(ROOT / 'capture_public.mjs'), '--single'],
                                    input=url.encode(), stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                    cwd=ROOT, timeout=35)
            if result.returncode:
                raise Problem('未能截取该页面，可能发生跳转、验证、超时或内容未加载。请改用标签页截图或本机图片。', 422)
            encoded = base64.b64encode(result.stdout).decode('ascii')
            decode_preview(encoded)
            return dict(jpeg=encoded)
        except (OSError, subprocess.TimeoutExpired):
            raise Problem('本机截图工具超时或不可用。原封面已保留。', 503)
        finally:
            self.slot.release()
