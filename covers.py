import base64
import binascii
import hashlib
import json
import os
import re
import secrets
import sqlite3
from contextlib import closing
from pathlib import Path
from urllib.parse import urlsplit

from library import Problem, now, text_field, url_key


ROOT = Path(__file__).resolve().parent
LIMIT = 512 * 1024
PAGE_HOSTS = json.loads((ROOT / 'public_sites.json').read_text(encoding='utf-8'))
DEMOS = json.loads((ROOT / 'public_demos.json').read_text(encoding='utf-8'))
PUBLIC = {**PAGE_HOSTS, **json.loads((ROOT / 'reference_sites.json').read_text(encoding='utf-8')), **DEMOS}


def decode_preview(encoded):
    if not isinstance(encoded, str) or len(encoded) > 700000:
        raise Problem('请提供不超过 512 KiB 的缩略图。')
    try:
        content = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error):
        raise Problem('无法解码缩略图。')
    if len(content) > LIMIT or not content.startswith(b'\xff\xd8\xff') or not content.endswith(b'\xff\xd9'):
        raise Problem('缩略图不是有效的 JPEG。')
    index = 2
    while index + 8 < len(content) and content[index] == 255:
        marker = content[index + 1]
        size = int.from_bytes(content[index+2:index+4], 'big')
        if size < 2 or index + size + 2 > len(content):
            break
        if marker in (192, 194):
            if size >= 11 and content[index+4:index+9] == b'\x08\x01\xb8\x02\xd0' and b'\xff\xda' in content[index+size+2:]:
                return content
            break
        index += size + 2
    raise Problem('只接收由预览框生成的 720 × 440 JPEG。')


def approve_public(directory, host):
    pending = directory / 'pending'
    if host not in PUBLIC or directory.is_symlink() or pending.is_symlink():
        raise Problem('只能启用清单内、待审目录中的截图。')
    source = pending / (host + '.jpg')
    if source.is_symlink() or not source.is_file():
        raise Problem('找不到待审图片或图片为链接。')
    with source.open('rb') as stream:
        decode_preview(base64.b64encode(stream.read(LIMIT + 1)).decode('ascii'))
    try:
        os.link(source, directory / source.name, follow_symlinks=False)
    except FileExistsError:
        raise Problem('已有首页图，不会替换。')
    source.unlink()


def content_key(identity, content):
    if identity in PUBLIC:
        return identity + ':' + hashlib.sha256(content).hexdigest()
    return identity


class Covers:
    def __init__(self, database, public_directory=ROOT / 'data/public-previews'):
        self.public = public_directory
        path = Path(database)
        self.path = path.with_name(path.stem + '-covers.sqlite3')

    def connect(self):
        if self.path.is_symlink():
            raise Problem('不能通过符号链接访问配图。')
        connection = sqlite3.connect(str(self.path))
        connection.execute('CREATE TABLE IF NOT EXISTS covers (url TEXT PRIMARY KEY, id TEXT UNIQUE, content BLOB)')
        return connection

    def index(self):
        sites = {}
        demos = {}
        if not self.public.is_symlink():
            for host in PUBLIC:
                path = self.public / (host + '.jpg')
                if not path.is_symlink() and path.is_file() and path.stat().st_size <= LIMIT:
                    if host in DEMOS:
                        demos[DEMOS[host]] = host
                    else:
                        sites[host.removeprefix('www.')] = host
        manual = {}
        details = {}
        if self.path.exists():
            with closing(self.connect()) as connection:
                manual = dict(connection.execute('SELECT url, id FROM covers'))
                if connection.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='cover_sources'").fetchone():
                    details = {identity: dict(kind=kind, saved_at=timestamp) for identity, kind, timestamp in
                               connection.execute('SELECT id, kind, saved_at FROM cover_sources')}
        return dict(sites=sites, demos=demos, manual=manual, details=details)

    def illustrated(self, rows):
        index = self.index()
        return [row for row in rows if row['url'] in index['manual'] or row['url'] in index['demos']
                or urlsplit(row['url']).hostname.removeprefix('www.') in index['sites']]

    def update(self, data):
        url = text_field(data.get('url'), '网址', 8192, True)
        url_key(url)
        expected = data.get('previous')
        kind = data.get('kind', 'manual')
        if kind not in ('manual', 'page', 'tab'):
            raise Problem('未知的封面来源。')
        remove = data.get('remove') is True
        if remove and not expected:
            raise Problem('请选择要移除的配图。')
        content = None if remove else decode_preview(data.get('jpeg'))
        with closing(self.connect()) as connection, connection:
            connection.execute('BEGIN IMMEDIATE')
            current = connection.execute('SELECT id FROM covers WHERE url=?', (url,)).fetchone()
            if (current[0] if current else None) != expected:
                raise Problem('其他窗口已修改封面，请刷新并重新预览。', 409)
            connection.execute('CREATE TABLE IF NOT EXISTS cover_sources (id TEXT PRIMARY KEY, kind TEXT, saved_at TEXT)')
            connection.execute('DELETE FROM cover_sources WHERE id=?', (expected,))
            if expected and connection.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='visual_labels'").fetchone():
                connection.execute('DELETE FROM visual_labels WHERE image_key=?', (expected,))
            identity = None if remove else secrets.token_hex(16)
            timestamp = now()
            if remove:
                connection.execute('DELETE FROM covers WHERE url=?', (url,))
            else:
                connection.execute('INSERT OR REPLACE INTO covers VALUES (?,?,?)', (url, identity, content))
                connection.execute('INSERT INTO cover_sources VALUES (?,?,?)', (identity, kind, timestamp))
            return dict(id=identity, kind=kind, saved_at=timestamp)

    def read_checked(self, identity, key):
        content = self.read(identity)
        if key != content_key(identity, content):
            raise Problem('原图已更换，请刷新后核对。', 409)
        return content

    def read(self, identity):
        if identity in PUBLIC:
            path = self.public / (identity + '.jpg')
            if not self.public.is_symlink() and not path.is_symlink() and path.is_file():
                with path.open('rb') as stream:
                    content = stream.read(LIMIT+1)
                if len(content) <= LIMIT and content.startswith(b'\xff\xd8\xff') and content.endswith(b'\xff\xd9'):
                    return content
        elif re.fullmatch(r'[a-f0-9]{32}', identity) and self.path.exists():
            with closing(self.connect()) as connection:
                record = connection.execute('SELECT content FROM covers WHERE id=?', (identity,)).fetchone()
                if record:
                    return record[0]
        raise Problem('没有这张封面。', 404)


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description='请先逐张查看待审图片，只传入已核对的公开主机名。')
    parser.add_argument('--approve', nargs='+', required=True, choices=PUBLIC, metavar='HOST')
    for name in parser.parse_args().approve:
        try:
            approve_public(ROOT / 'data/public-previews', name)
            print(name, '已启用')
        except (OSError, Problem) as error:
            parser.exit(1, f'{name} 未启用 · {error}\n')
