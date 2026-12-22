import json
import secrets
import sqlite3
from contextlib import closing
from pathlib import Path

from directions import DIRECTIONS
from library import Problem, now, text_field
from visuals import gallery


def read_study(connection, identity):
    identity = text_field(identity, '专题编号', 32, True)
    row = connection.execute('SELECT document FROM studies WHERE id=?', (identity,)).fetchone()
    if not row:
        raise Problem('专题已删除或不存在。', 404)
    return json.loads(row[0])


def fields(data, definitions):
    if not isinstance(data, dict):
        raise Problem('请检查专题、步骤和参考图格式。')
    result = {}
    for key, label, limit in definitions:
        value = text_field(data.get(key), label, limit, key == 'title')
        if key == 'title' and not value.isprintable():
            raise Problem(label + '请使用单行文字。')
        result[key] = value
    return result


def validate(body, previous, images):
    doc = fields(body, [('title', '专题名称', 80), ('subtitle', '副标题', 160),
                        ('goal', '目标', 1000), ('check', '待验证问题', 2000)])
    direction = text_field(body.get('direction'), '参考方向', 32)
    if direction and direction not in DIRECTIONS:
        raise Problem('请选择有效的参考方向。')
    steps = body.get('steps')
    if not isinstance(steps, list) or not 1 <= len(steps) <= 20:
        raise Problem('每个专题需要 1 至 20 步。')
    doc.update(direction=direction, steps=[])
    known = {ref['key']: ref for step in previous['steps'] for ref in step['refs']}
    total = 0
    for position, row in enumerate(steps, 1):
        step = fields(row, [('title', '第 %d 步名称' % position, 60), ('question', '设计问题', 300),
                            ('advice', '设计思路', 1500), ('exception', '异常状态', 120),
                            ('reason', '异常说明', 800), ('recovery', '恢复动作', 80)])
        if not step['exception'] and (step['reason'] or step['recovery']):
            raise Problem('请补充第 %d 步的异常状态名称。' % position)
        refs = row.get('refs')
        if not isinstance(refs, list) or len(refs) > 12:
            raise Problem('请提交参考图列表，每步最多 12 张。')
        total += len(refs)
        if total > 100:
            raise Problem('每个专题最多引用 100 次图片。')
        step['refs'] = []
        seen = set()
        for item in refs:
            ref = fields(item, [('key', '图片标识', 320), ('caption', '借鉴标题', 80), ('note', '借鉴点', 800)])
            key = ref['key']
            if key in seen:
                raise Problem('同一步中请勿重复添加参考图。')
            seen.add(key)
            image = known.get(key) or images.get(key)
            if not image:
                raise Problem('第 %d 步的参考图已失效，请移除后重新选图。' % position, 409)
            ref.update(id=image['id'], title=image['title'], kind=image['kind'])
            step['refs'].append(ref)
        doc['steps'].append(step)
    return doc


def with_availability(doc, images):
    for step in doc['steps']:
        for ref in step['refs']:
            image = images.get(ref['key'])
            ref['available'] = bool(image)
            ref['observation'] = image['labels'].get('note', '') if image else ''
    return doc


class MyStudies:
    def __init__(self, library, covers):
        self.library = library
        self.covers = covers
        path = Path(library.database).absolute()
        self.path = path.with_name(path.stem + '-studies.sqlite3')

    def exists(self):
        if self.path.is_symlink():
            raise Problem('不能通过符号链接访问专题。')
        return self.path.exists()

    def images(self):
        return {image['image_key']: image for image in gallery(self.covers, self.library, {}, private=True)['images']}

    def index(self):
        entries = []
        if self.exists():
            with closing(sqlite3.connect(self.path.as_uri() + '?mode=ro', uri=True)) as connection:
                for identity, title in connection.execute('SELECT id, title FROM studies ORDER BY updated DESC, rowid DESC'):
                    entries.append(dict(id=identity, title=title))
        return dict(studies=entries, directions=DIRECTIONS)

    def get(self, identity):
        if not self.exists():
            raise Problem('找不到专题。', 404)
        with closing(sqlite3.connect(self.path.as_uri() + '?mode=ro', uri=True)) as connection:
            doc = read_study(connection, identity)
        return with_availability(doc, self.images())

    def save(self, body):
        action = body.get('action')
        if action not in ('create', 'edit', 'delete'):
            raise Problem('请选择专题操作。')
        if not self.exists() and action != 'create':
            raise Problem('找不到专题。', 404)
        images = {} if action == 'delete' else self.images()
        with closing(sqlite3.connect(str(self.path))) as connection, connection:
            connection.execute('CREATE TABLE IF NOT EXISTS studies (id TEXT PRIMARY KEY, title TEXT, '
                               'name TEXT UNIQUE, updated TEXT, document TEXT NOT NULL)')
            connection.execute('BEGIN IMMEDIATE')
            if action == 'create':
                previous = dict(id=secrets.token_hex(16), steps=[], created=now())
            else:
                previous = read_study(connection, body.get('id'))
                if previous['revision'] != body.get('revision'):
                    raise Problem('其他窗口已更新此专题。可另存副本，再刷新核对。', 409)
            if action == 'delete':
                if body.get('confirm') is not True:
                    raise Problem('请先确认删除专题。')
                connection.execute('DELETE FROM studies WHERE id=?', (previous['id'],))
                return dict(deleted=True)
            doc = validate(body, previous, images)
            doc.update(id=previous['id'], created=previous['created'], updated=now(), revision=secrets.token_hex(16))
            try:
                document = json.dumps(doc, ensure_ascii=False)
                document.encode('utf-8')
            except UnicodeError:
                raise Problem('文字包含无效字符，请检查输入。')
            name = doc['title'].casefold()
            if connection.execute('SELECT 1 FROM studies WHERE name=? AND id<>?', (name, doc['id'])).fetchone():
                raise Problem('已有同名专题，请另取名称。', 409)
            connection.execute('INSERT INTO studies VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET '
                               'title=excluded.title, name=excluded.name, updated=excluded.updated, document=excluded.document',
                               (doc['id'], doc['title'], name, doc['updated'], document))
            return with_availability(doc, images)
