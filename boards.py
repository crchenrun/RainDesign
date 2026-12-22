import hashlib
import io
import json
import secrets
import sqlite3
import zipfile
from contextlib import closing
from pathlib import Path

from library import Problem, now, text_field
from visuals import gallery


MAX_IMAGES = 100


def pack_json(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, indent=2).encode('utf-8')


def check_version(board, body):
    if board['revision'] != body.get('revision'):
        raise Problem('灵感板已在其他窗口更新。请复制要保留的笔记，再刷新核对。', 409)


def read_board(connection, identity):
    identity = text_field(identity, '项目编号', 32, True)
    row = connection.execute('SELECT document FROM boards WHERE id=?', (identity,)).fetchone()
    if not row:
        raise Problem('找不到灵感板，可能已被删除。', 404)
    return json.loads(row[0])


class Boards:
    def __init__(self, library, covers):
        self.library = library
        self.covers = covers
        path = Path(library.database)
        self.path = path.with_name(path.stem + '-boards.sqlite3')

    def connect(self):
        if self.path.is_symlink():
            raise Problem('不能通过符号链接访问灵感板。')
        connection = sqlite3.connect(str(self.path))
        connection.execute('CREATE TABLE IF NOT EXISTS boards (id TEXT PRIMARY KEY, name TEXT UNIQUE, '
                           'updated_at TEXT, document TEXT NOT NULL)')
        return connection

    def images(self):
        rows = gallery(self.covers, self.library, {}, private=True)['images']
        return {row['image_key']: row for row in rows}

    def index(self):
        if not self.path.exists() and not self.path.is_symlink():
            return dict(boards=[])
        with closing(self.connect()) as connection:
            projects = []
            for record, in connection.execute('SELECT document FROM boards ORDER BY updated_at DESC'):
                board = json.loads(record)
                projects.append(dict(id=board['id'], name=board['name'], revision=board['revision'],
                                     keys=[item['key'] for item in board['items']]))
            return dict(boards=projects)

    def get(self, identity):
        if not self.path.exists():
            raise Problem('找不到灵感板。', 404)
        with closing(self.connect()) as connection:
            board = read_board(connection, identity)
        images = self.images()
        for item in board['items']:
            image = images.get(item['key'])
            item['image'] = None if not image else {
                field: image[field] for field in ('id', 'url', 'kind', 'labels', 'status')}
            item['linked'] = bool(image and image['resources'])
        return board

    def save(self, body):
        action = body.get('action')
        if action not in ('create', 'edit', 'append', 'delete'):
            raise Problem('请选择灵感板操作。')
        if action == 'edit' and not {'goal', 'notes'} <= body.keys():
            raise Problem('请提交完整的项目目标与设计思路。')
        with closing(self.connect()) as connection, connection:
            connection.execute('BEGIN IMMEDIATE')
            if action == 'create':
                board = dict(id=secrets.token_hex(16), created_at=now(), items=[])
            else:
                board = read_board(connection, body.get('id'))
                check_version(board, body)
            if action == 'delete':
                if body.get('confirm') is not True:
                    raise Problem('请先确认删除。')
                connection.execute('DELETE FROM boards WHERE id=?', (board['id'],))
                return dict(deleted=True)
            if action != 'append':
                board['name'] = text_field(body.get('name'), '项目名', 80, True)
                if not board['name'].isprintable():
                    raise Problem('请用单行文字命名项目。')
                board['goal'] = text_field(body.get('goal', ''), '项目目标', 1000)
                board['notes'] = text_field(body.get('notes', ''), '设计思路', 5000)
            rows = body.get('items')
            if not isinstance(rows, list) or len(rows) > MAX_IMAGES or (action == 'append' and not rows):
                raise Problem('请提供参考列表，每板最多 100 张。')
            previous = {item['key']: item for item in board['items']}
            items = previous.copy() if action == 'append' else {}
            images = None
            for row in rows:
                if not isinstance(row, dict):
                    raise Problem('图片格式不正确。')
                key = text_field(row.get('key'), '图片标识', 320, True)
                if key in items:
                    if action == 'append':
                        continue
                    raise Problem('同一张图片只能加入一次。')
                if key in previous:
                    title = previous[key]['title']
                else:
                    if images is None:
                        images = self.images()
                    if key not in images:
                        raise Problem('待添加的图片已变化，请刷新画廊后重新选择。', 409)
                    title = images[key]['title']
                old_note = previous.get(key, {}).get('note', '')
                items[key] = dict(key=key, title=title, note=text_field(row.get('note', old_note), '借鉴点', 1000))
            if len(items) > MAX_IMAGES:
                raise Problem('每板最多 100 张，本次未添加。')
            added = len(items.keys() - previous.keys())
            if action != 'append' or added:
                board.update(items=list(items.values()), revision=secrets.token_hex(16), updated_at=now())
                if connection.execute('SELECT 1 FROM boards WHERE name=? AND id<>?',
                                      (board['name'].casefold(), board['id'])).fetchone():
                    raise Problem('已有同名灵感板，请另取项目名。', 409)
                try:
                    document = pack_json(board).decode('utf-8')
                except UnicodeError:
                    raise Problem('文字包含无效字符，请检查输入。')
                connection.execute('INSERT INTO boards VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET '
                                   'name=excluded.name, updated_at=excluded.updated_at, document=excluded.document',
                                   (board['id'], board['name'].casefold(), board['updated_at'], document))
            return dict(id=board['id'], revision=board['revision'], added=added)

    def preview(self, body):
        board = self.get(body.get('id'))
        check_version(board, body)
        options = {key: body.get(key, False) for key in ('unlisted', 'urls', 'pictures')}
        if not all(isinstance(value, bool) for value in options.values()):
            raise Problem('导出选项无效。')
        references = []
        for position, item in enumerate(board['items'], 1):
            if not item['linked'] and not options['unlisted']:
                continue
            image = item['image']
            reference = dict(position=position, title=item['title'], note=item['note'],
                             available=bool(image), in_library=item['linked'])
            if image:
                reference.update(kind=image['kind'], labels=image['labels'], label_status=image['status'])
                if options['urls']:
                    reference['url'] = image['url']
                if options['pictures']:
                    reference['file'] = 'images/%03d.jpg' % position
            references.append(reference)
        manifest = dict(schema_version=1, format='raindesign-project', options=options,
                        project={key: board[key] for key in ('name', 'goal', 'notes', 'updated_at')},
                        references=references, omitted=len(board['items']) - len(references))
        digest = hashlib.sha256(pack_json(manifest)).hexdigest()
        return dict(manifest=manifest, digest=digest), board

    def download(self, body):
        preview, board = self.preview(body)
        if preview['digest'] != body.get('digest'):
            raise Problem('参考内容已改变，请重新预览。', 409)
        manifest = preview['manifest']
        if not manifest['references']:
            raise Problem('当前范围内没有参考图，请调整选项。')
        if not manifest['options']['pictures']:
            return pack_json(manifest), 'application/json', 'raindesign-project.json'
        stream = io.BytesIO()
        with zipfile.ZipFile(stream, 'w') as archive:
            archive.writestr('project.json', pack_json(manifest))
            for reference in manifest['references']:
                if 'file' not in reference:
                    continue
                item = board['items'][reference['position'] - 1]
                identity = item['image']['id']
                content = self.covers.read_checked(identity, item['key'])
                archive.writestr(reference['file'], content)
        return stream.getvalue(), 'application/zip', 'raindesign-project.zip'
