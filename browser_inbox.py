import hashlib
import json
import os
import re
import secrets
import sqlite3
import fcntl
from contextlib import ExitStack, closing
from pathlib import Path

from backups import strict_json
from design_topics import RULES, classify
from directions import DIRECTIONS, candidate_directions
from library import Problem, duplicate_reason, now, url_key, validate_resource


def apply_suggestion(row, correction=None):
    topic, reason, hint, evidence = classify(row)
    row.update(topic=topic, topic_reason=reason, design_hint=hint, evidence=evidence)
    if correction:
        row.update(rule_topic=topic, topic=correction, topic_reason='人工指定，规则建议为' + (topic or '未细分'),
                   evidence='manual')


def imported_positions(library, archived=None):
    positions = {}
    with closing(library.connect()) as connection, connection:
        connection.execute('BEGIN')
        resources = library.all(connection)
        receipts = connection.execute("SELECT receipt FROM imports WHERE token LIKE 'inbox-bulk-%'").fetchall()
    identities = {resource['id'] for resource in resources}
    for (receipt,) in receipts:
        batches = json.loads(receipt).get('inbox_positions', {})
        if not isinstance(batches, dict):
            continue
        for batch, links in batches.items():
            if not isinstance(links, list):
                continue
            for index, target in enumerate(links):
                if isinstance(target, str) and target in identities:
                    positions.setdefault(batch, set()).add(index)
                elif target == 'separator':
                    positions.setdefault(batch, set()).add(index)
                    if archived is not None:
                        archived.setdefault(batch, set()).add(index)
    for resource in resources:
        origin = resource['provenance']
        external = origin.get('external')
        if origin['kind'] == 'browser_bookmarks' and isinstance(external, dict):
            identity, index = external.get('snapshot_id'), external.get('snapshot_index')
            if isinstance(identity, str) and type(index) is int:
                positions.setdefault(identity, set()).add(index)
    return positions


class BrowserInbox:
    def __init__(self, database):
        database = Path(database)
        self.directory = database.parent / (database.stem + '-inbox')
        self.choices = database.with_name(database.stem + '-topics.sqlite3')

    def corrections(self):
        if self.choices.is_symlink():
            raise Problem('不通过符号链接访问分类。')
        if not self.choices.exists():
            return {}
        with closing(sqlite3.connect(str(self.choices))) as connection:
            if not connection.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='choices'").fetchone():
                return {}
            return {(batch, position, url): topic for batch, position, url, topic in
                    connection.execute('SELECT batch, position, url, topic FROM choices')}

    def correct(self, library, items, topic):
        if topic not in [name for name, pattern in RULES] + ['', '未分类']:
            raise Problem('请选择已有设计方向、未分类或恢复规则。')
        if self.choices.is_symlink():
            raise Problem('不通过符号链接访问分类。')
        batches = {batch['id']: batch for batch in self.listing()['batches']}
        documents = {}
        keys = {}
        with library.lock, closing(library.connect()) as main, main:
            main.execute('BEGIN IMMEDIATE')
            imported = imported_positions(library)
            for item in items:
                identity, position = item.get('snapshot_id'), item.get('snapshot_index')
                self.path(identity)
                batch = batches.get(identity)
                if not batch or type(position) is not int or not 0 <= position < batch['count']:
                    raise Problem('待审位置无效，请刷新。', 409)
                if identity not in documents:
                    documents[identity] = self.read(batch)['rows']
                row = documents[identity][position]
                key = (identity, position, row['url'])
                if (row['url'] != item.get('url') or position in imported.get(identity, ())
                        or key in keys or 'previous' not in item):
                    raise Problem('待审条目已变化、重复或已入库，请刷新。', 409)
                keys[key] = item['previous']
            with closing(sqlite3.connect(str(self.choices))) as connection, connection:
                connection.execute('BEGIN IMMEDIATE')
                connection.execute('CREATE TABLE IF NOT EXISTS choices (batch TEXT, position INTEGER, url TEXT, '
                                   'topic TEXT NOT NULL, PRIMARY KEY(batch, position, url))')
                for key, previous in keys.items():
                    where = ' WHERE batch=? AND position=? AND url=?'
                    current = connection.execute('SELECT topic FROM choices' + where, key).fetchone()
                    if (current[0] if current else None) != previous:
                        raise Problem('分类已被修改，本次未保存。请刷新后重新核对。', 409)
                    if topic:
                        connection.execute('INSERT OR REPLACE INTO choices VALUES (?,?,?,?)', (*key, topic))
                    else:
                        connection.execute('DELETE FROM choices' + where, key)
        results = []
        for identity, position, url in keys:
            row = documents[identity][position]
            apply_suggestion(row, topic)
            results.append({name: row.get(name) for name in
                            ('topic', 'rule_topic', 'topic_reason', 'evidence', 'design_hint')})
        return results

    def path(self, identity):
        if not isinstance(identity, str) or not re.fullmatch(r'[a-f0-9]{32}', identity):
            raise Problem('待审批次 ID 无效。')
        target = self.directory / (identity + '.json')
        if self.directory.is_symlink() or target.is_symlink():
            raise Problem('不通过符号链接读取待审数据。')
        return target

    def listing(self):
        path = self.directory / 'manifest.json'
        if self.directory.is_symlink() or path.is_symlink():
            raise Problem('不通过符号链接读取待审清单。')
        if not path.exists():
            return dict(version=1, batches=[], captures=[])
        with path.open('rb') as stream:
            content = stream.read(1024 * 1024 + 1)
        if len(content) > 1024 * 1024:
            raise Problem('待审清单过大，请先整理现有批次。')
        document = strict_json(content)
        if not isinstance(document, dict) or document.get('version') != 1 or not isinstance(document.get('batches'), list) or not isinstance(document.get('captures'), list):
            raise Problem('待审清单损坏，请保留文件并检查，不会覆盖。')
        return document

    def summary(self, library):
        manifest = self.listing()
        archived = {}
        positions = imported_positions(library, archived)
        for batch in manifest['batches']:
            batch['imported'] = len(positions.get(batch['id'], ()))
            if archived.get(batch['id']):
                batch['archived'] = len(archived[batch['id']])
                batch['imported'] -= batch['archived']
        return manifest

    def store_capture(self, sources, results):
        if self.directory.is_symlink():
            raise Problem('不通过符号链接写入待审数据。')
        self.directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        os.chmod(self.directory, 0o700)
        with (self.directory / '.capture.lock').open('a') as lock, ExitStack() as cleanup:
            fcntl.flock(lock, fcntl.LOCK_EX)
            result = self._write(sources, results, cleanup)
            cleanup.pop_all()
            return result

    def _write(self, sources, results, cleanup):
        manifest = self.listing()
        capture_id = secrets.token_hex(16)
        captured_at = now()
        batches = []
        for source in sources:
            parts = []
            current = []
            size = 0
            for row in source['rows']:
                row_size = len(json.dumps(row, ensure_ascii=False).encode('utf-8'))
                if row_size > 100000:
                    raise Problem('单条书签元数据过大，未截断或建立待审批次。')
                if current and (len(current) >= 1000 or size + row_size > 4 * 1024 * 1024):
                    parts.append(current)
                    current, size = [], 0
                current.append(row)
                size += row_size
            if current:
                parts.append(current)
            for index, rows in enumerate(parts):
                identity = secrets.token_hex(16)
                for offset, row in enumerate(rows):
                    row['external'].update(snapshot_id=identity, snapshot_index=offset, capture_id=capture_id, captured_at=captured_at)
                    _, reason, hint, _ = classify(row)
                    row['design_hint'] = reason or hint
                document = dict(format='raindesign-browser-inbox', version=1, source=source['source'],
                                browser=source['browser'], profile=source['profile'], rows=rows,
                                filename=source['filename'], warnings=source.get('warnings', []))
                content = json.dumps(document, ensure_ascii=False).encode('utf-8')
                if len(content) > 8 * 1024 * 1024:
                    raise Problem('待审批次过大，未写入资源库。')
                with self.path(identity).open('xb') as stream:
                    cleanup.callback(self.path(identity).unlink, missing_ok=True)
                    os.chmod(self.path(identity), 0o600)
                    stream.write(content)
                    stream.flush()
                    os.fsync(stream.fileno())
                batches.append(dict(id=identity, capture_id=capture_id, source=source['source'], browser=source['browser'],
                                    profile=source['profile'], count=len(rows), design=sum(bool(row['design_hint']) for row in rows),
                                    part=index + 1, parts=len(parts),
                                    captured_at=captured_at, sha256=hashlib.sha256(content).hexdigest()))
        manifest['batches'].extend(batches)
        manifest['captures'].append(dict(id=capture_id, captured_at=captured_at, results=results))
        content = json.dumps(manifest, ensure_ascii=False).encode('utf-8')
        if len(content) > 1024 * 1024:
            raise Problem('待审清单超限；已保留旧清单，不覆盖。')
        temporary = self.directory / ('manifest-' + capture_id + '.tmp')
        with temporary.open('xb') as stream:
            cleanup.callback(temporary.unlink, missing_ok=True)
            os.chmod(temporary, 0o600)
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, self.directory / 'manifest.json')
        return dict(capture_id=capture_id, batches=len(batches), bookmarks=sum(item['count'] for item in batches), results=results)

    def read(self, batch):
        target = self.path(batch['id'])
        try:
            with target.open('rb') as stream:
                content = stream.read(8 * 1024 * 1024 + 1)
        except FileNotFoundError:
            raise Problem('待审文件已不存在；没有写入任何资源。', 404)
        if len(content) > 8 * 1024 * 1024 or hashlib.sha256(content).hexdigest() != batch['sha256']:
            raise Problem('待审文件校验失败，可能已被修改；请保留文件检查。')
        document = strict_json(content)
        if (not isinstance(document, dict) or document.get('format') != 'raindesign-browser-inbox'
                or document.get('version') != 1 or not isinstance(document.get('rows'), list)
                or len(document['rows']) != batch['count'] or document.get('source') != batch['source']):
            raise Problem('待审格式无效。')
        for index, row in enumerate(document['rows']):
            if not isinstance(row, dict) or not isinstance(row.get('external'), dict):
                raise Problem('待审条目损坏。')
            validate_resource(dict(row, source=batch['source']))
            if row['external'].get('snapshot_id') != batch['id'] or row['external'].get('snapshot_index') != index:
                raise Problem('待审条目位置与批次不符。')
        return document

    def gallery(self, library):
        positions = imported_positions(library)
        choices = self.corrections()
        groups = {}
        cards = []
        size = 0
        for batch in reversed(self.listing()['batches']):
            for index, row in enumerate(self.read(batch)['rows']):
                if index in positions.get(batch['id'], ()):
                    continue
                card = {name: row[name] for name in ('title', 'url', 'tags', 'folder_path')}
                apply_suggestion(card, choices.get((batch['id'], index, card['url'])))
                card['directions'] = candidate_directions(card)
                group = groups.setdefault(url_key(row['url']), len(groups))
                card.update(snapshot_id=batch['id'], snapshot_index=index, source=batch['source'], part=batch['part'],
                            comparison_group=group)
                size += len(json.dumps(card, ensure_ascii=False).encode())
                if size > 16 * 1024 * 1024 or len(cards) >= 20000:
                    raise Problem('快照较多，请在收件箱中逐批预览。', 413)
                cards.append(card)
        return dict(cards=cards, directions=DIRECTIONS)

    def preview(self, library, identity):
        self.path(identity)
        batches = self.listing()['batches']
        batch = next((item for item in batches if item['id'] == identity), None)
        if not batch:
            raise Problem('待审批次不存在。', 404)
        document = self.read(batch)
        choices = self.corrections()
        archived = {}
        positions = imported_positions(library, archived).get(identity, set())
        groups = {}
        for index, row in enumerate(document['rows']):
            row['imported'] = index in positions
            if index in archived.get(identity, ()):
                row['separator'] = True
            apply_suggestion(row, choices.get((identity, index, row['url'])))
            groups.setdefault(url_key(row['url']), []).append(row)
        for other in batches:
            if other['id'] == identity or other['capture_id'] != batch['capture_id']:
                continue
            for index, match in enumerate(self.read(other)['rows']):
                group = groups.get(url_key(match['url']))
                if not group:
                    continue
                first = group[0]
                first['other_batches'] = first.get('other_batches', 0) + 1
                examples = first.setdefault('other_examples', [])
                if len(examples) < 3:
                    examples.append(dict(source=other['source'], part=other['part'], index=index,
                                         title=match['title'], url=match['url'], folder_path=match['folder_path']))
        for group in groups.values():
            for row in group:
                row['other_batches'] = group[0].get('other_batches', 0)
                row['other_examples'] = [dict(other, reason=duplicate_reason(row['url'], other['url']))
                                         for other in group[0].get('other_examples', [])]
        return library.prepare_preview(document['rows'], document['source'], document['filename'], 'browser',
                                       document['warnings'] + ['来自你授权读取的本机书签快照。只预览当前批次；未选内容不会导入，浏览器原文件不会改动。'], len(document['rows']))
