import hashlib
import json
import os
import re
import secrets
import time
import uuid
from contextlib import closing
from datetime import datetime
from pathlib import Path

from library import Problem, now, string_list, text_field, url_key, validate_resource


MAX_BACKUP_BYTES = 32 * 1024 * 1024


def canonical(data):
    return json.dumps(data, sort_keys=True, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode('utf-8')


def digest(data):
    return hashlib.sha256(canonical(data)).hexdigest()


def strict_json(content):
    def pairs(values):
        result = {}
        for key, value in values:
            if key in result:
                raise ValueError('duplicate JSON key')
            result[key] = value
        return result
    def invalid(value):
        raise ValueError('non-finite number')
    try:
        return json.loads(content, object_pairs_hook=pairs, parse_constant=invalid)
    except (ValueError, UnicodeError, RecursionError):
        raise Problem('JSON 损坏、存在重复字段或非标准数值，未写入数据。')


def validate_backup(envelope, max_bytes=MAX_BACKUP_BYTES):
    try:
        if len(canonical(envelope)) > max_bytes:
            raise Problem('备份超过 %d MiB；不支持此次恢复，没有截断或写入。' % (max_bytes // 1024 ** 2), 413)
        if not isinstance(envelope, dict) or envelope.get('format') != 'raindesign-backup' or type(envelope.get('version')) is not int or envelope.get('version') != 1:
            raise Problem('只支持 RainDesign v1 完整备份；普通 JSON 导出不是恢复备份。')
        payload = envelope.get('payload')
        if not isinstance(payload, dict) or set(payload) != {'resources', 'imports'} or envelope.get('checksum') != digest(payload):
            raise Problem('备份完整性校验失败，文件可能损坏或被改动。')
        if not isinstance(payload['resources'], list) or len(payload['resources']) > 50000:
            raise Problem('资源数组无效或超过 50000 条。')
        identities = set()
        for resource in payload['resources']:
            validated = validate_resource(resource)
            if any(resource.get(key) != value for key, value in validated.items()):
                raise Problem('备份含需要规范化的资源字段，拒绝隐式修正。')
            identity = resource.get('id')
            if not isinstance(identity, str) or not re.fullmatch(r'[a-f0-9]{32}', identity) or identity in identities:
                raise Problem('资源 ID 无效或重复。')
            identities.add(identity)
            if type(resource.get('revision')) is not int or not 1 <= resource['revision'] <= 1000000000:
                raise Problem('资源版本无效。')
            for field in ('created_at', 'updated_at'):
                if datetime.fromisoformat(resource[field]).tzinfo is None:
                    raise Problem('资源时间必须包含时区。')
            provenance = resource.get('provenance')
            if not isinstance(provenance, dict) or not isinstance(provenance.get('kind'), str):
                raise Problem('资源缺少原始来源记录。')
            string_list(provenance.get('folder_path'), '原始目录', 64, 300)
            text_field(provenance.get('source'), '原始来源', 150, True)
            if len(canonical(provenance)) > 100000:
                raise Problem('原始来源记录超限。')
        if not isinstance(payload['imports'], list) or len(payload['imports']) > 50000:
            raise Problem('提交回执数组无效或超限。')
        tokens = set()
        for receipt in payload['imports']:
            if not isinstance(receipt, dict) or set(receipt) != {'token', 'selection', 'receipt'}:
                raise Problem('提交回执结构无效。')
            token = text_field(receipt['token'], '回执 ID', 200, True)
            if token in tokens:
                raise Problem('提交回执 ID 重复。')
            tokens.add(token)
            if not isinstance(strict_json(receipt['selection']), list) or not isinstance(strict_json(receipt['receipt']), dict):
                raise Problem('提交回执内容无效。')
        return payload
    except Problem:
        raise
    except (ValueError, TypeError, KeyError, AttributeError, RecursionError):
        raise Problem('备份字段损坏或不符合当前版本，未写入数据。')


class Backups:
    def __init__(self, library):
        self.library = library
        database = Path(library.database)
        self.directory = database.parent / (database.stem + '-backups')
        self.previews = {}

    def snapshot(self, connection):
        return dict(resources=sorted(self.library.all(connection), key=lambda item: item['id']),
                    imports=[dict(zip(('token', 'selection', 'receipt'), row)) for row in
                             connection.execute('SELECT token, selection, receipt FROM imports ORDER BY token')])

    def path(self, identity):
        if not isinstance(identity, str) or not re.fullmatch(r'raindesign-[0-9TZ-]+-[a-f0-9]{32}\.json', identity):
            raise Problem('备份标识无效，不接受任意文件路径。')
        target = self.directory / identity
        if self.directory.is_symlink() or target.is_symlink():
            raise Problem('不通过符号链接读取或写入备份。')
        return target

    def read(self, identity):
        target = self.path(identity)
        try:
            with target.open('rb') as stream:
                content = stream.read(MAX_BACKUP_BYTES + 1)
            if len(content) > MAX_BACKUP_BYTES:
                raise Problem('备份超过 32 MiB。', 413)
            envelope = strict_json(content)
            validate_backup(envelope)
            return envelope
        except FileNotFoundError:
            raise Problem('备份文件不存在。', 404)

    def metadata(self, identity, envelope):
        return dict(id=identity, created_at=envelope.get('created_at'), kind=envelope.get('kind', 'manual'),
                    resources=len(envelope['payload']['resources']), checksum=envelope['checksum'], valid=True)

    def list(self):
        if self.directory.is_symlink():
            raise Problem('备份目录不能是符号链接。')
        result = []
        if self.directory.exists():
            for target in sorted(self.directory.glob('raindesign-*.json'), reverse=True):
                try:
                    result.append(self.metadata(target.name, self.read(target.name)))
                except (Problem, OSError) as error:
                    result.append(dict(id=target.name, valid=False, error=str(error)))
        return dict(backups=result)

    def store(self, payload, kind):
        envelope = dict(format='raindesign-backup', version=1, created_at=now(), kind=kind,
                        payload=payload, checksum=digest(payload))
        validate_backup(envelope)
        identity = 'raindesign-' + datetime.now().strftime('%Y%m%dT%H%M%S') + '-' + uuid.uuid4().hex + '.json'
        target = self.path(identity)
        self.directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        descriptor = os.open(str(target), os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        try:
            with os.fdopen(descriptor, 'wb') as stream:
                stream.write(canonical(envelope))
                stream.flush()
                os.fsync(stream.fileno())
            self.read(identity)
            directory_descriptor = os.open(str(self.directory), os.O_RDONLY)
            try:
                os.fsync(directory_descriptor)
            finally:
                os.close(directory_descriptor)
        except Exception:
            target.unlink(missing_ok=True)
            raise
        return self.metadata(identity, envelope)

    def create(self):
        with self.library.lock, closing(self.library.connect()) as connection, connection:
            connection.execute('BEGIN')
            return self.store(self.snapshot(connection), 'manual')

    def preview(self, data):
        with self.library.lock, closing(self.library.connect()) as connection, connection:
            if sum(key in data for key in ('backup_id', 'backup_text', 'backup')) != 1:
                raise Problem('请选择一个恢复来源，不可同时指定多个。')
            if 'backup_text' in data:
                content = text_field(data['backup_text'], '备份 JSON', MAX_BACKUP_BYTES, True)
                if len(content.encode('utf-8')) > MAX_BACKUP_BYTES:
                    raise Problem('备份超过 32 MiB。', 413)
            envelope = (self.read(data['backup_id']) if 'backup_id' in data else
                        strict_json(data['backup_text']) if 'backup_text' in data else data.get('backup'))
            payload = validate_backup(envelope)
            connection.execute('BEGIN')
            current = self.snapshot(connection)
            old_index = {item['id']: item for item in current['resources']}
            new_index = {item['id']: item for item in payload['resources']}
            added = [item for identity, item in new_index.items() if identity not in old_index]
            removed = [item for identity, item in old_index.items() if identity not in new_index]
            changed = [item for identity, item in new_index.items() if identity in old_index and item != old_index[identity]]
            token = secrets.token_urlsafe(24)
            self.previews = {key: item for key, item in self.previews.items() if item['expires_at'] > time.time()}
            if len(self.previews) >= 3:
                self.previews.pop(next(iter(self.previews)))
            self.previews[token] = dict(payload=strict_json(canonical(payload)), baseline=digest(current), expires_at=time.time() + 900)
            summary = dict(token=token, current_count=len(old_index), restored_count=len(new_index),
                           added=len(added), removed=len(removed), changed=len(changed),
                           unchanged=len(new_index) - len(added) - len(changed),
                           confirm_text='恢复资源库' if new_index else '恢复为空库', expires_at=self.previews[token]['expires_at'])
            summary['examples'] = {name: [dict(id=item['id'], title=item['title'], source=item['source']) for item in items[:10]]
                                   for name, items in [('added', added), ('removed', removed), ('changed', changed)]}
            return summary

    def replace(self, connection, payload):
        connection.execute('DELETE FROM resources')
        connection.execute('DELETE FROM imports')
        for resource in payload['resources']:
            connection.execute('INSERT INTO resources VALUES (?, ?, ?)',
                               (resource['id'], url_key(resource['url']), json.dumps(resource, ensure_ascii=False)))
        for receipt in payload['imports']:
            connection.execute('INSERT INTO imports VALUES (?, ?, ?)', (receipt['token'], receipt['selection'], receipt['receipt']))

    def restore(self, data):
        token = text_field(data.get('token'), '恢复预览标识', 200, True)
        with self.library.lock, closing(self.library.connect()) as connection, connection:
            connection.execute('BEGIN IMMEDIATE')
            receipt = connection.execute('SELECT receipt FROM imports WHERE token = ?', ('restore-' + token,)).fetchone()
            if receipt:
                return dict(json.loads(receipt[0]), replayed=True)
            preview = self.previews.get(token)
            if preview is None or preview['expires_at'] < time.time():
                raise Problem('恢复预览已过期或服务已重启，请重新预览。', 410)
            payload = preview['payload']
            expected = '恢复资源库' if payload['resources'] else '恢复为空库'
            if data.get('confirm_text') != expected:
                raise Problem('请输入明确的恢复确认文字；尚未写入。')
            current = self.snapshot(connection)
            if digest(current) != preview['baseline']:
                raise Problem('预览后资源库发生变化，恢复已停止。请重新预览并核对差异。', 409)
            rollback = self.store(current, 'before-restore')
            self.replace(connection, payload)
            result = dict(restored=len(payload['resources']), rollback_backup_id=rollback['id'],
                          restored_at=now(), replayed=False, kind='restore')
            connection.execute('INSERT INTO imports VALUES (?, ?, ?)', ('restore-' + token, '[]', json.dumps(result)))
        self.library.previews.clear()
        self.previews.pop(token, None)
        return result
