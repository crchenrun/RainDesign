import base64
import hashlib
import os
import re
import secrets
import shlex
import shutil
import sqlite3
import stat
import struct
import tempfile
import threading
import time
import zipfile
from contextlib import closing
from datetime import datetime
from pathlib import Path

import knowledge
import my_studies
import task_search
from backups import Backups, canonical, digest, strict_json, validate_backup
from case_library import readonly
from covers import Covers, LIMIT, PUBLIC, content_key, decode_preview
from library import Library, Problem, now, text_field, url_key
from visuals import STUDIES, labels_for


MIB = 1024 ** 2
MAX_ARCHIVE = 256 * MIB
MAX_RECORDS = 96 * MIB
MAX_FILES = 4096
FORMAT = 'raindesign-workspace'
PHRASE = '恢复到独立库'
ARCHIVE_ID = r'(manual|rollback)-[0-9]{8}T[0-9]{6}-[a-f0-9]{32}\.zip'
COPY_ID = r'recovered-[a-f0-9]{32}'
TABLES = {
    'covers': ('covers', 'url TEXT PRIMARY KEY, id TEXT UNIQUE, content BLOB'),
    'cover_sources': ('covers', 'id TEXT PRIMARY KEY, kind TEXT, saved_at TEXT'),
    'visual_labels': ('covers', 'image_key TEXT PRIMARY KEY, revision TEXT NOT NULL, labels TEXT, updated_at TEXT NOT NULL'),
    'boards': ('boards', 'id TEXT PRIMARY KEY, name TEXT UNIQUE, updated_at TEXT, document TEXT NOT NULL'),
    'studies': ('studies', 'id TEXT PRIMARY KEY, title TEXT, name TEXT UNIQUE, updated TEXT, document TEXT NOT NULL'),
    'cards': ('knowledge', 'id TEXT PRIMARY KEY, updated TEXT, document TEXT NOT NULL'),
    'projects': ('projects', 'id TEXT PRIMARY KEY, updated TEXT, document TEXT'),
}
DATABASES = sorted({definition[0] for definition in TABLES.values()})


def require(condition, message='迁移包内容或结构不符合当前版本。'):
    if not condition:
        raise Problem(message)


def capacity(folder, needed):
    if shutil.disk_usage(folder).free < needed:
        raise Problem('可用空间不足，至少需要 %d MiB。没有覆盖当前库。' % ((needed + MIB - 1) // MIB), 507)


def check_id(value):
    require(isinstance(value, str) and re.fullmatch('[0-9a-f]{32}', value))


def check_key(key):
    if ':' in key:
        host, checksum = key.split(':', 1)
        require(host in PUBLIC and re.fullmatch('[0-9a-f]{64}', checksum))
    else:
        check_id(key)


def timestamp(value):
    require(datetime.fromisoformat(value).tzinfo is not None)


def details(content):
    return dict(size=len(content), sha256=hashlib.sha256(content).hexdigest())


def database_paths(database):
    return {name: database.with_name(database.stem + '-' + name + '.sqlite3') for name in DATABASES}


def file_stamp(path):
    require(not path.is_symlink(), '备份范围内存在符号链接，请先检查。')
    if path.exists():
        info = path.stat()
        require(stat.S_ISREG(info.st_mode), '不支持特殊文件。')
        return info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns


def snapshot(database, public):
    require(not public.is_symlink(), '公开预览目录不能是链接。')
    paths = database_paths(database)
    photos = {host: public / (host + '.jpg') for host in PUBLIC}
    watched = [database, *paths.values(), *photos.values()]
    before = [file_stamp(path) for path in watched]
    records = dict(public=[], resources=[], imports=[])
    images = {}
    total = 0

    def add_image(name, content):
        nonlocal total
        total += len(content)
        require(total <= MAX_ARCHIVE and len(images) < MAX_FILES - 2, '图片总量超限，未截断备份。')
        images[name] = content

    with closing(readonly(database)) as connection:
        attached = ['main']
        for name, path in paths.items():
            if path.exists():
                connection.execute('ATTACH DATABASE ? AS ' + name, (path.absolute().as_uri() + '?mode=ro',))
                attached.append(name)
        connection.execute('PRAGMA query_only=ON')
        connection.execute('BEGIN')
        for name in attached:
            require(connection.execute('PRAGMA ' + name + '.journal_mode').fetchone()[0] == 'delete',
                    '仅支持默认 SQLite DELETE 日志模式。')
            require(connection.execute('PRAGMA ' + name + '.user_version').fetchone()[0] == int(name == 'main'))
            tables = {row[0] for row in connection.execute(
                "SELECT name FROM " + name + ".sqlite_master WHERE type='table'")}
            if name == 'main':
                require(tables == {'resources', 'imports'})
            else:
                expected = {table for table, (store, _) in TABLES.items() if name == store}
                require(name in tables if name != 'knowledge' else 'cards' in tables)
                require(tables <= expected, '存在未知子表，停止备份以免遗漏。')
            require(connection.execute('PRAGMA ' + name + '.quick_check').fetchall() == [('ok',)],
                    '数据库完整性检查失败。')
        for identity, key, raw in connection.execute('SELECT * FROM resources ORDER BY id'):
            doc = strict_json(raw)
            require(doc['id'] == identity and url_key(doc['url']) == key)
            records['resources'].append(doc)
        records['imports'] = [dict(zip(('token', 'selection', 'receipt'), row))
                              for row in connection.execute('SELECT * FROM imports ORDER BY token')]
        for table, (name, schema) in TABLES.items():
            if name not in attached:
                continue
            columns = [row[1] for row in connection.execute('PRAGMA ' + name + '.table_info(' + table + ')')]
            if not columns:
                continue
            require(columns == [part.split()[0] for part in schema.split(', ')], '数据列版本不匹配。')
            records[table] = []
            for row in connection.execute('SELECT * FROM ' + name + '.' + table + ' ORDER BY rowid'):
                if table == 'covers':
                    add_image('manual/' + row[1] + '.jpg', row[2])
                    row = row[:2]
                records[table].append(list(row))
        for host, path in sorted(photos.items()):
            if path.exists():
                with path.open('rb') as stream:
                    add_image('public/' + host + '.jpg', stream.read(LIMIT + 1))
                records['public'].append(host)
        require(before == [file_stamp(path) for path in watched], '读取时数据发生变化，请稍后重新操作。')
    return Workspace(records, images)


def validate_doc(table, row, references):
    doc = strict_json(row[-1])
    check_id(doc['id'])
    check_id(doc['revision'])
    updated = doc['updated_at' if table == 'boards' else 'updated']
    timestamp(updated)
    require(row[0] == doc['id'] and row[-2] == updated)
    if table == 'boards':
        require(row[1] == text_field(doc['name'], '板名', 80, True).casefold())
        text_field(doc['goal'], '目标', 1000)
        text_field(doc['notes'], '思路', 5000)
        require(isinstance(doc['items'], list) and len(doc['items']) <= 100)
        require(len({item['key'] for item in doc['items']}) == len(doc['items']))
        for item in doc['items']:
            check_key(item['key'])
            text_field(item['title'], '图名', 1000, True)
            text_field(item['note'], '借鉴点', 1000)
            references.append('image:' + item['key'])
    elif table == 'studies':
        require(row[1:3] == [doc['title'], doc['title'].casefold()])
        require(dict(doc, **my_studies.validate(doc, doc, {})) == doc)
        for step in doc['steps']:
            for ref in step['refs']:
                check_key(ref['key'])
                require(ref['id'] == ref['key'].split(':')[0])
                require(isinstance(ref['title'], str) and isinstance(ref['kind'], str))
                references.append('image:' + ref['key'])
    elif table == 'cards':
        require(dict(doc, **knowledge.content(doc)) == doc)
        if doc['confirmed_at'] is not None:
            timestamp(doc['confirmed_at'])
        evidence = doc['evidence']
        check_key(evidence['key'])
        require(all(isinstance(evidence[field], str) for field in
                    ('source', 'title', 'step_title', 'image_title', 'caption', 'note', 'advice', 'check', 'scene')))
        require(type(evidence['step']) is int and evidence['href'].startswith(('/gallery?', '/boards?', '/studies?')))
        require(evidence['stamp'] == knowledge.fingerprint({key: value for key, value in evidence.items() if key != 'stamp'}))
        references.append('image:' + evidence['key'])
        if not evidence['source'].startswith('gallery:'):
            references.append(evidence['source'])
    elif table == 'projects':
        task_search.conditions(doc)
        require(doc['stage'] in ('active', 'review', 'archived') and type(doc['strict']) is bool)
        text_field(doc['title'], '任务名称', 160, True)
        text_field(doc['decision'], '设计决策', 1200)
        text_field(doc['questions'], '待验证问题', 1200)
        require(isinstance(doc['refs'], list) and len(doc['refs']) <= task_search.MAX_SELECTED)
        require(len({ref['id'] for ref in doc['refs']}) == len(doc['refs']))
        for ref in doc['refs']:
            task_search.conditions(ref)
            require(type(ref['strict']) is bool and ref['group'] in task_search.GROUPS)
            require(re.fullmatch('[a-f0-9]{64}', ref['stamp']) and isinstance(ref['title'], str))
            text_field(ref['id'], '引用标识', 400, True)
            references.append(ref['id'])


def validate_records(records, images):
    required = {'resources', 'imports', 'public'}
    require(required <= records.keys() <= required.union(TABLES))
    require('covers' in records or not {'cover_sources', 'visual_labels'}.intersection(records))
    payload = {key: records[key] for key in ('resources', 'imports')}
    validate_backup(dict(format='raindesign-backup', version=1, payload=payload, checksum=digest(payload)), MAX_RECORDS)
    expected, available, references = set(), set(), []
    for host in records['public']:
        require(host in PUBLIC)
        member = 'public/' + host + '.jpg'
        expected.add(member)
        available.add('image:' + content_key(host, images[member]))
    require(len(expected) == len(records['public']))
    ids = set()
    for table, (_, schema) in TABLES.items():
        rows = records.get(table, [])
        require(isinstance(rows, list) and len(rows) <= 50000)
        keys = set()
        names = set()
        for row in rows:
            require(isinstance(row, list) and len(row) == len(schema.split(', ')) - int(table == 'covers'))
            require(all(isinstance(value, str) for value in row) and row[0] not in keys)
            keys.add(row[0])
            if table == 'covers':
                url_key(row[0])
                check_id(row[1])
                require(row[1] not in ids)
                ids.add(row[1])
                expected.add('manual/' + row[1] + '.jpg')
                available.add('image:' + row[1])
            elif table == 'cover_sources':
                require(row[0] in ids and row[1] in ('page', 'tab', 'manual'))
                timestamp(row[2])
            elif table == 'visual_labels':
                check_key(row[0])
                check_id(row[1])
                labels = strict_json(row[2])
                require(labels is None or labels_for(labels) == labels)
                timestamp(row[3])
                references.append('image:' + row[0])
            else:
                validate_doc(table, row, references)
                if table in ('boards', 'studies'):
                    require(row[-3] not in names)
                    names.add(row[-3])
    require(expected == images.keys(), '图片清单与实际文件不一致。')
    for content in images.values():
        require(len(content) <= LIMIT)
        decode_preview(base64.b64encode(content).decode())
    available.update('site:' + resource['id'] for resource in records['resources'])
    available.update('builtin:' + doc['id'] for doc in STUDIES)
    for table, prefix in [('boards', 'board:'), ('studies', 'personal:'), ('cards', 'principle:')]:
        available.update(prefix + row[0] for row in records.get(table, []))
    return sum(key not in available for key in references)


class Workspace:
    def __init__(self, records, images):
        require(isinstance(records, dict) and isinstance(records.get('public'), list))
        self.records = records
        self.images = images
        raw = canonical(records)
        require(len(raw) <= MAX_RECORDS, '记录超过 96 MiB，未截断备份。')
        self.files = {'records.json': details(raw), **{name: details(value) for name, value in images.items()}}
        self.size = sum(item['size'] for item in self.files.values())
        require(self.size + 2 * MIB <= MAX_ARCHIVE, '全库备份超出容量限制。')
        self.checksum = digest(self.files)
        self.missing = validate_records(records, images)

    def index(self, table):
        rows = self.records.get(table, [])
        if table in ('public', 'covers'):
            if table == 'public':
                return {host: self.files['public/' + host + '.jpg'] for host in rows}
            return {url: (identity, self.files['manual/' + identity + '.jpg']) for url, identity in rows}
        if table in ('resources', 'imports'):
            return {row['id' if table == 'resources' else 'token']: row for row in rows}
        return {row[0]: row for row in rows}

    def compare(self, other):
        changes = {}
        for table in ['resources', 'imports', 'public', *TABLES]:
            old, new = self.index(table), other.index(table)
            changes[table] = dict(current=len(old), target=len(new), present=table in other.records,
                                  added=len(new.keys() - old.keys()), removed=len(old.keys() - new.keys()),
                                  changed=sum(old[key] != new[key] for key in old.keys() & new.keys()))
        return changes

    def write(self, stream):
        manifest = dict(format=FORMAT, version=1, files=self.files, checksum=self.checksum)
        with zipfile.ZipFile(stream, 'w', allowZip64=False) as archive:
            archive.writestr('manifest.json', canonical(manifest))
            archive.writestr('records.json', canonical(self.records))
            for name, content in self.images.items():
                archive.writestr(name, content)


def read_archive(stream):
    try:
        length = stream.seek(0, os.SEEK_END)
        require(22 <= length <= MAX_ARCHIVE, 'ZIP 为空、损坏或超过 256 MiB。')
        stream.seek(-22, os.SEEK_END)
        signature, disk, first, count, total, size, offset, comment = struct.unpack('<4s4H2IH', stream.read(22))
        require(signature == b'PK\x05\x06' and disk == first == comment == 0 and 2 <= count == total <= MAX_FILES
                and size <= MIB and offset + size + 22 == length, 'ZIP 目录不符合 RainDesign 备份格式。')
        with zipfile.ZipFile(stream) as archive:
            members = archive.infolist()
            names = set(archive.namelist())
            require(len(names) == len(members) == count and {'manifest.json', 'records.json'} <= names)
            require(archive.start_dir == offset and sum(item.file_size for item in members) <= MAX_ARCHIVE)
            for item in members:
                name = item.filename
                require(item.orig_filename == name and item.flag_bits == 0 and item.compress_type == zipfile.ZIP_STORED
                        and item.compress_size == item.file_size and stat.S_IFMT(item.external_attr >> 16) in (0, stat.S_IFREG))
                if name not in ('manifest.json', 'records.json'):
                    require(re.fullmatch(r'(manual/[a-f0-9]{32}|public/[a-zA-Z0-9._-]+)\.jpg', name)
                            and item.file_size <= LIMIT, '迁移包包含不受支持的路径或图片。')
                else:
                    require(item.file_size <= (MIB if name == 'manifest.json' else MAX_RECORDS))
            manifest = strict_json(archive.read('manifest.json'))
            require(manifest['format'] == FORMAT and type(manifest['version']) is int and manifest['version'] == 1,
                    '不支持此迁移包版本。')
            files = manifest['files']
            require(set(files) == names - {'manifest.json'} and digest(files) == manifest['checksum'], '清单校验失败。')
            raw = archive.read('records.json')
            require(details(raw) == files['records.json'], '数据摘要校验失败。')
            records = strict_json(raw)
            del raw
            images = {name: archive.read(name) for name in names - {'manifest.json', 'records.json'}}
            result = Workspace(records, images)
            require(result.files == files and result.checksum == manifest['checksum'], '图片或数据校验失败。')
            return result
    except (zipfile.BadZipFile, ValueError, TypeError, KeyError, AttributeError, IndexError, OverflowError,
            RecursionError, NotImplementedError, struct.error, EOFError):
        raise Problem('迁移包损坏或字段不兼容。请使用本机全库 ZIP。')



def sync_path(path):
    descriptor = os.open(path, os.O_RDONLY)
    try:
        os.fsync(descriptor)
    finally:
        os.close(descriptor)


def rebuild(folder, workspace):
    database = folder / 'library.sqlite3'
    library = Library(database)
    records = workspace.records
    with closing(library.connect()) as connection, connection:
        Backups(library).replace(connection, records)
    for name, path in database_paths(database).items():
        tables = [table for table in records if table in TABLES and TABLES[table][0] == name]
        if not tables:
            continue
        with closing(sqlite3.connect(path)) as connection, connection:
            connection.execute('BEGIN')
            for table in tables:
                schema = TABLES[table][1]
                connection.execute('CREATE TABLE ' + table + ' (' + schema + ')')
                slots = ','.join('?' for column in schema.split(', '))
                for row in records[table]:
                    if table == 'covers':
                        row = [*row, workspace.images['manual/' + row[1] + '.jpg']]
                    connection.execute('INSERT INTO ' + table + ' VALUES (' + slots + ')', row)
    public = folder / 'public-previews'
    public.mkdir(mode=0o700)
    for host in records['public']:
        path = public / (host + '.jpg')
        with path.open('xb') as stream:
            stream.write(workspace.images['public/' + host + '.jpg'])
        path.chmod(0o600)
        sync_path(path)
    sync_path(public)
    for path in folder.glob('*.sqlite3'):
        path.chmod(0o600)
        sync_path(path)
    require(snapshot(database, public).checksum == workspace.checksum, '独立库回读不一致，恢复已停止。')


class Archives:
    def __init__(self, server):
        self.server = server
        self.database = Path(server.library.database).absolute()
        self.root = self.database.with_name(self.database.stem + '-archives')
        self.lock = threading.RLock()
        self.pending = None
        self.timer = None
        self.children = {}

    def current(self):
        return snapshot(self.database, self.server.covers.public)

    def check(self):
        require(not self.root.is_symlink() and not self.database.parent.is_symlink(), '拒绝使用链接目录。')

    def path(self, identity):
        self.check()
        require(isinstance(identity, str) and re.fullmatch(ARCHIVE_ID, identity), '无效的全库备份编号。')
        path = self.root / identity
        require(not path.is_symlink(), '无法使用链接文件。')
        return path

    def copy_path(self, identity):
        self.check()
        require(isinstance(identity, str) and re.fullmatch(COPY_ID, identity))
        folder = self.root / identity
        require(not folder.is_symlink() and folder.is_dir())
        database = folder / 'library.sqlite3'
        require(database.is_file() and not database.is_symlink())
        require((folder / 'public-previews').is_dir() and not (folder / 'public-previews').is_symlink())
        return database

    def listing(self):
        self.check()
        backups, copies = [], []
        if self.root.is_dir():
            for path in self.root.iterdir():
                if path.is_symlink():
                    continue
                if re.fullmatch(ARCHIVE_ID, path.name) and path.is_file():
                    backups.append(dict(id=path.name, size=path.stat().st_size, modified=path.stat().st_mtime))
                elif re.fullmatch(COPY_ID, path.name) and path.is_dir():
                    copies.append(self.receipt(path.name))
        return dict(backups=sorted(backups, key=lambda row: row['modified'], reverse=True),
                    copies=sorted(copies, key=lambda row: row['created'], reverse=True))

    def receipt(self, identity):
        db = self.copy_path(identity)
        marker = db.parent / 'receipt.json'
        require(not marker.is_symlink() and marker.is_file() and marker.stat().st_size < 2048)
        receipt = strict_json(marker.read_bytes())
        require(isinstance(receipt, dict) and isinstance(receipt.get('created'), str))
        self.path(receipt.get('rollback'))
        return dict(id=identity, created=receipt['created'], rollback=receipt['rollback'],
                    command='python3 server.py --port 0 --db ' + shlex.quote(str(db)))

    def open_copy(self, identity):
        with self.lock:
            self.receipt(identity)
            if identity not in self.children:
                require(len(self.children) < 3, '已打开三个独立库。请重启主服务后再打开其他库。')
                child = type(self.server)(0, Library(self.copy_path(identity)))
                thread = threading.Thread(target=child.serve_forever, daemon=True)
                thread.start()
                self.children[identity] = child
            return dict(port=self.children[identity].server_port)

    def store(self, workspace, kind):
        self.check()
        capacity(self.database.parent, workspace.size + 18 * MIB)
        self.root.mkdir(mode=0o700, exist_ok=True)
        identity = kind + '-' + datetime.now().strftime('%Y%m%dT%H%M%S') + '-' + secrets.token_hex(16) + '.zip'
        path = self.path(identity)
        with tempfile.NamedTemporaryFile(dir=self.root) as stream:
            workspace.write(stream)
            stream.flush()
            os.fsync(stream.fileno())
            require(read_archive(stream).checksum == workspace.checksum, '备份回读失败。')
            os.link(stream.name, path)
        sync_path(self.root)
        return identity

    def create(self):
        with self.lock:
            workspace = self.current()
            identity = self.store(workspace, 'manual')
            return dict(id=identity, checksum=workspace.checksum, missing=workspace.missing,
                        counts={key: len(rows) for key, rows in workspace.records.items()})

    def download(self, identity):
        with self.lock:
            path = self.path(identity)
            require(path.is_file() and path.stat().st_size <= MAX_ARCHIVE)
            with path.open('rb') as stream:
                read_archive(stream)
                stream.seek(0)
                return stream.read(MAX_ARCHIVE)

    def clear(self, token=None):
        with self.lock:
            if self.pending and (token is None or self.pending['token'] == token):
                self.timer.cancel()
                if self.pending['upload']:
                    self.pending['upload'].close()
                self.pending = None

    def close(self):
        with self.lock:
            self.clear()
            for child in self.children.values():
                child.shutdown()
                child.server_close()
            self.children.clear()

    def upload(self, source, length):
        with self.lock:
            self.check()
            capacity(self.database.parent, length + 16 * MIB)
            stream = tempfile.TemporaryFile(dir=self.database.parent)
            try:
                while length:
                    chunk = source.read(min(length, MIB))
                    require(chunk, '文件上传中断，请重新选择。')
                    stream.write(chunk)
                    length -= len(chunk)
                return self.preview(upload=stream)
            except Exception:
                stream.close()
                raise

    def load(self, identity, upload):
        if upload:
            return read_archive(upload)
        path = self.path(identity)
        require(path.is_file(), '全库备份不存在。')
        with path.open('rb') as stream:
            return read_archive(stream)

    def preview(self, identity=None, upload=None):
        with self.lock:
            target = self.load(identity, upload)
            current = self.current()
            required = current.size + target.size * 3 + 32 * MIB
            free = shutil.disk_usage(self.database.parent).free
            self.clear()
            token = secrets.token_hex(24)
            self.pending = dict(token=token, identity=identity, upload=upload, target=target.checksum,
                                baseline=current.checksum, expires=time.monotonic() + 900, required=required)
            self.timer = threading.Timer(900, self.clear, args=(token,))
            self.timer.daemon = True
            self.timer.start()
            return dict(token=token, changes=current.compare(target), missing=target.missing,
                        checksum=target.checksum, required=required, free=free, confirm_text=PHRASE)

    def restore(self, body):
        with self.lock:
            token = body.get('token')
            require(isinstance(token, str) and re.fullmatch('[0-9a-f]{48}', token))
            require(body.get('confirm_text') == PHRASE and body.get('accepted') is True, '请核对后明确确认。')
            identity = 'recovered-' + hashlib.sha256(token.encode()).hexdigest()[:32]
            self.check()
            destination = self.root / identity
            if destination.exists():
                return dict(self.receipt(identity), replayed=True)
            pending = self.pending
            if not pending or pending['token'] != token or pending['expires'] <= time.monotonic():
                raise Problem('预览已过期或已被新预览替代，请重新核对。', 410)
            capacity(self.database.parent, pending['required'])
            target = self.load(pending['identity'], pending['upload'])
            current = self.current()
            if target.checksum != pending['target'] or current.checksum != pending['baseline']:
                raise Problem('预览后备份或当前库已变化，请重新预览。', 409)
            rollback = self.store(current, 'rollback')
            del current
            with tempfile.TemporaryDirectory(dir=self.root, prefix='.building-') as staging:
                folder = Path(staging)
                rebuild(folder, target)
                marker = folder / 'receipt.json'
                marker.write_bytes(canonical(dict(rollback=rollback, created=now())))
                sync_path(marker)
                sync_path(folder)
                require(not destination.exists() and not destination.is_symlink())
                folder.rename(destination)
            sync_path(self.root)
            self.clear()
            return dict(self.receipt(identity), replayed=False)
