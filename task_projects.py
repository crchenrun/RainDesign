import json
import secrets
import sqlite3
from contextlib import closing
from pathlib import Path

from case_library import readonly
from knowledge import Sources
from library import Problem, now, text_field
from task_search import MAX_SELECTED, conditions, search, selected_rows


def clean(value, label, maximum, required=False):
    result = text_field(value, label, maximum, required)
    try:
        result.encode()
    except UnicodeError:
        raise Problem(label + '含有无效文字。')
    return result


def summary(doc):
    return dict(id=doc['id'], revision=doc['revision'], title=doc['title'], query=doc['query'],
                strict=doc['strict'], updated=doc['updated'], stage=doc['stage'], count=len(doc['refs']))


def additions(server, body):
    if body.get('selection') == []:
        return []
    result = search(server, body)
    found = {item['id']: (group, item) for group, bucket in result['groups'].items() for item in bucket['items']}
    selected = selected_rows(dict(selection=body.get('selection')), found)
    task = result['task']
    return [dict(id=item['id'], stamp=found[item['id']][1]['stamp'], group=item['group'],
                 title=item['title'], query=task['query'], strict=task['strict']) for item in selected]


def resolve(server, doc, urls=False):
    batches = {}
    for ref in doc['refs']:
        batches.setdefault((ref['query'], ref['strict']), {})[ref['id']] = ref['stamp']
    sources = Sources(server)
    found = {}
    for (query, strict), stamps in batches.items():
        result = search(server, dict(query=query, strict=strict), include_urls=urls,
                        identities=stamps, sources=sources)
        for group, bucket in result['groups'].items():
            for row in bucket['items']:
                if stamps[row['id']] == row['stamp']:
                    found[row['id']] = (group, row)
    return found


class Projects:
    def __init__(self, database):
        path = Path(database)
        self.path = path.with_name(path.stem + '-projects.sqlite3')

    def check_path(self):
        if self.path.is_symlink():
            raise Problem('不能通过符号链接访问任务库。')

    def listing(self):
        self.check_path()
        if not self.path.exists():
            return []
        with closing(readonly(self.path)) as connection:
            return [summary(json.loads(row[0])) for row in connection.execute(
                'SELECT document FROM projects ORDER BY updated DESC, id')]

    def read(self, identity, connection=None):
        identity = clean(identity, '任务编号', 32, True)
        if connection is None:
            self.check_path()
            if not self.path.exists():
                raise Problem('未找到这项任务。', 404)
            with closing(readonly(self.path)) as reader:
                return self.read(identity, reader)
        result = connection.execute('SELECT document FROM projects WHERE id=?', (identity,)).fetchone()
        if not result:
            raise Problem('未找到这项任务。', 404)
        return json.loads(result[0])

    def current(self, identity, revision, connection=None):
        doc = self.read(identity, connection)
        if revision != doc['revision']:
            raise Problem('其他窗口已修改任务。请先复制未保存的内容，再刷新核对。', 409)
        return doc

    def detail(self, server, identity):
        doc = self.read(identity)
        found = resolve(server, doc)
        items = []
        for ref in doc.pop('refs'):
            row = found.get(ref['id'])
            if row:
                item = dict(row[1], group=row[0], available=True)
            else:
                item = dict(id=ref['id'], group=ref['group'], available=False,
                            title='失效的知识卡' if ref['group'] == 'principles' else ref['title'])
            items.append(dict(item, origin=dict(query=ref['query'], strict=ref['strict'])))
        return dict(doc, items=items)

    def for_package(self, server, body):
        doc = self.current(body['project'], body.get('revision'))
        notes = body.get('notes', False)
        if type(notes) is not bool:
            raise Problem('请选择是否包含任务记录。')
        project = dict(title=doc['title'], stage=doc['stage'])
        if notes:
            project.update(decision=doc['decision'], questions=doc['questions'])
        return conditions(doc), resolve(server, doc, body.get('urls') is True), project

    def save(self, server, body):
        action = body.get('action')
        self.check_path()
        if action not in ('create', 'add', 'edit'):
            raise Problem('任务操作无效。')
        if action != 'create' and not self.path.exists():
            raise Problem('未找到这项任务。', 404)
        if action == 'create':
            task = conditions(body)
            title = clean(body.get('title', task['query']), '任务名称', 160, True)
            doc = dict(id=secrets.token_hex(16), title=title, query=task['query'], strict=task['strict'],
                       stage='active', decision='', questions='', refs=[])
        if action == 'edit':
            fields = dict(title=clean(body.get('title'), '任务名称', 160, True),
                          decision=clean(body.get('decision'), '设计决策', 1200),
                          questions=clean(body.get('questions'), '待验证问题', 1200), stage=body.get('stage'))
            if fields['stage'] not in ('active', 'review', 'archived'):
                raise Problem('请选择有效的任务状态。')
            remove = body.get('remove', [])
            if not isinstance(remove, list) or not all(isinstance(key, str) for key in remove):
                raise Problem('移除列表格式无效。')
        else:
            refs = additions(server, body)
            if action == 'add' and not refs:
                raise Problem('请先选择参考。')
        with closing(sqlite3.connect(str(self.path))) as connection, connection:
            connection.execute('BEGIN IMMEDIATE')
            connection.execute('CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, updated TEXT, document TEXT)')
            if action != 'create':
                doc = self.current(body.get('id'), body.get('revision'), connection)
            existing = {ref['id'] for ref in doc['refs']}
            if action == 'edit':
                if not set(remove) <= existing:
                    raise Problem('任务中找不到要移除的参考。', 409)
                doc.update(fields)
                doc['refs'] = [ref for ref in doc['refs'] if ref['id'] not in remove]
            else:
                if doc['stage'] == 'archived':
                    raise Problem('请先将归档任务改回进行中。', 409)
                if any(ref['id'] in existing for ref in refs):
                    raise Problem('所选参考中有已加入的条目，请取消重复选择。', 409)
                if len(refs) + len(existing) > MAX_SELECTED:
                    raise Problem('每项任务最多保存 %d 条参考。' % MAX_SELECTED)
                doc['refs'].extend(refs)
            doc.update(updated=now(), revision=secrets.token_hex(16))
            record = json.dumps(doc, ensure_ascii=False)
            if action == 'create':
                connection.execute('INSERT INTO projects VALUES (?,?,?)', (doc['id'], doc['updated'], record))
            else:
                connection.execute('UPDATE projects SET updated=?,document=? WHERE id=?',
                                   (doc['updated'], record, doc['id']))
            return summary(doc)
