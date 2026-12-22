import json
import hashlib
import re
import secrets
import sqlite3
import threading
import time
import uuid
from contextlib import closing
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit


CATEGORIES = ['界面灵感', '设计系统', '设计工具', '体验研究', '字体与图标', '动效交互', '未分类']
RESOURCE_GROUPS = {
    'AI 创作': ['AI 工具与创作', 'AI 创作'],
    '产品设计': ['体验与研究', 'B 端与竞品', '界面与灵感', '设计系统', '界面灵感', '界面与网页', '体验研究', '灵感与作品'],
    '视觉素材': ['视觉素材', '字体与图标', '图标插画', '品牌平面', '模板与样机', '摄影图库', '字体排版', '色彩搭配', '三维与渲染'],
    '工具与开发': ['设计工具与动效', '开发与技术', '办公与效率', '设计工具', '动效交互'],
    '学习阅读': ['学习与阅读'],
    '工作与生活': ['工作与内部', '个人与日常'],
    '待整理': ['待辨认', '未分类'],
}
COVERS = ['layout', 'orbit', 'type', 'palette', 'flow', 'grid']
MAX_BOOKMARKS = 10000
MAX_IMPORT_BYTES = 8 * 1024 * 1024


def duplicate_reason(original, candidate):
    return ('网址原文完全相同；来源或目录仍可能不同。' if original == candidate else
            '仅在规范化后匹配：域名大小写、默认端口、末尾斜线或 #片段存在差异；不代表内容一定相同。')


def duplicate_signature(items):
    versions = sorted((item['id'], item['revision'], item['url']) for item in items)
    return hashlib.sha256(json.dumps(versions, ensure_ascii=False).encode()).hexdigest()


class Problem(Exception):
    def __init__(self, message, status=400, **details):
        super().__init__(message)
        self.status = status
        self.payload = dict(error=message, **details)


def now():
    return datetime.now(timezone.utc).isoformat()


def text_field(value, name, maximum, required=False):
    if not isinstance(value, str) or len(value) > maximum:
        raise Problem('%s 必须是文本，最多 %s 字符。' % (name, maximum))
    value = value.strip()
    if required and not value:
        raise Problem('%s 不能为空。' % name)
    if any(ord(character) < 32 and character not in '\n\r\t' for character in value):
        raise Problem('%s 含有不支持的控制字符。' % name)
    return value


def url_key(value):
    value = text_field(value, '网址', 8192, True)
    if re.search(r'[\s\x00-\x1f\x7f\\]', value):
        raise Problem('网址不能包含空白、控制字符或反斜线。')
    try:
        parts = urlsplit(value)
        if parts.scheme.lower() not in ('http', 'https') or not parts.hostname:
            raise ValueError()
        if parts.username is not None or parts.password is not None:
            raise ValueError()
        host = parts.hostname.encode('idna').decode('ascii').lower()
        if ':' in host:
            host = '[' + host + ']'
        port = parts.port
        if port and not (parts.scheme.lower() == 'https' and port == 443 or parts.scheme.lower() == 'http' and port == 80):
            host += ':' + str(port)
        return urlunsplit((parts.scheme.lower(), host, parts.path.rstrip('/') or '/', parts.query, ''))
    except (ValueError, UnicodeError):
        raise Problem('只支持无内嵌账号密码的 HTTP(S) 网址。')


def string_list(value, name, count, length):
    if not isinstance(value, list) or len(value) > count:
        raise Problem('%s 必须是数组，最多 %s 项。' % (name, count))
    return [text_field(item, name, length, True) for item in value]


def validate_resource(data):
    if not isinstance(data, dict):
        raise Problem('资源必须是 JSON 对象。')
    result = {}
    for name, maximum, required, fallback in [
        ('title', 300, True, ''), ('url', 8192, True, ''),
        ('description', 20000, False, ''), ('category', 80, True, '未分类'),
        ('source', 150, True, '手动收藏'),
    ]:
        result[name] = text_field(data.get(name, fallback), name, maximum, required)
    url_key(result['url'])
    result['tags'] = list(dict.fromkeys(string_list(data.get('tags', []), '标签', 30, 80)))
    result['folder_path'] = string_list(data.get('folder_path', []), '目录层级', 64, 300)
    result['cover'] = data.get('cover', 'layout')
    if result['cover'] not in COVERS:
        raise Problem('未知的封面样式。')
    result['favorite'] = data.get('favorite', False)
    if not isinstance(result['favorite'], bool):
        raise Problem('favorite 必须是布尔值。')
    return result


class BookmarkParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.frames = []
        self.pending_folder = None
        self.heading = None
        self.anchor = None
        self.description = None
        self.rows = []
        self.warnings = []
        self.ignored = 0
        self.saw_list = False

    def finish_anchor(self):
        if self.anchor is not None:
            if len(self.rows) >= MAX_BOOKMARKS:
                raise Problem('每次最多预览 10000 条。文件未导入，请在浏览器中按文件夹分批导出。', 413)
            self.anchor['title'] = ''.join(self.anchor.pop('chunks')).strip() or self.anchor['url']
            self.rows.append(self.anchor)
            self.anchor = None

    def finish_description(self):
        if self.description is not None and self.rows:
            self.rows[-1]['description'] = ''.join(self.description).strip()
        self.description = None

    def handle_starttag(self, tag, attributes):
        if tag in ('script', 'style'):
            self.ignored += 1
        if self.ignored:
            return
        attributes = dict(attributes)
        if tag == 'dt' and self.pending_folder is not None:
            self.warnings.append('目录标题后缺少 DL，未推测该目录的归属，请核对原始层级。')
            self.pending_folder = None
        if tag in ('dt', 'dl', 'h3', 'a'):
            self.finish_description()
            self.finish_anchor()
        if tag == 'h3':
            self.heading = []
        elif tag == 'dl':
            self.saw_list = True
            if len(self.frames) >= 128 or (self.pending_folder is not None and len([part for part in self.frames if part is not None]) >= 64):
                raise Problem('书签目录超过 64 层，无法预览。', 413)
            self.frames.append(self.pending_folder)
            self.pending_folder = None
        elif tag == 'a':
            self.anchor = dict(url=attributes.get('href') or '', chunks=[],
                               tags=[part.strip() for part in (attributes.get('tags') or '').split(',') if part.strip()],
                               folder_path=[part for part in self.frames if part is not None],
                               description='', bookmark_added_at=attributes.get('add_date'))
        elif tag == 'dd':
            self.finish_anchor()
            self.description = []

    def handle_endtag(self, tag):
        if tag in ('script', 'style') and self.ignored:
            self.ignored -= 1
            return
        if self.ignored:
            return
        if tag == 'h3' and self.heading is not None:
            self.pending_folder = ''.join(self.heading).strip() or '未命名目录'
            self.heading = None
        elif tag == 'a':
            self.finish_anchor()
        elif tag == 'dd':
            self.finish_description()
        elif tag == 'dl':
            self.finish_description()
            self.finish_anchor()
            if self.frames:
                self.frames.pop()
            else:
                self.warnings.append('存在未匹配的目录结束标记，请核对层级。')

    def handle_data(self, value):
        if self.ignored:
            return
        if self.heading is not None:
            self.heading.append(value)
        elif self.anchor is not None:
            self.anchor['chunks'].append(value)
        elif self.description is not None:
            self.description.append(value)

    def parse(self, content):
        self.feed(content)
        self.close()
        self.finish_anchor()
        self.finish_description()
        if not self.saw_list or not self.rows:
            raise Problem('没有找到书签。请选择浏览器导出的 Netscape HTML 文件。')
        if self.frames or self.heading is not None or self.pending_folder is not None:
            self.warnings.append('HTML 目录标记不完整，请在提交前逐项核对层级。')
        self.warnings = list(dict.fromkeys(self.warnings))
        return self.rows


class Library:
    def __init__(self, database):
        self.database = str(database)
        Path(database).parent.mkdir(parents=True, exist_ok=True)
        self.lock = threading.RLock()
        self.previews = {}
        with closing(self.connect()) as connection, connection:
            tables = {row[0] for row in connection.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
            version = connection.execute('PRAGMA user_version').fetchone()[0]
            if tables and (version != 1 or tables != {'resources', 'imports'}):
                raise Problem('指定文件不是受支持的 RainDesign v1 数据库，已停止且未修改表结构。')
            if not tables:
                connection.executescript('''
                    CREATE TABLE resources (
                        id TEXT PRIMARY KEY, url_key TEXT NOT NULL, document TEXT NOT NULL
                    );
                    CREATE INDEX resources_url ON resources(url_key);
                    CREATE TABLE imports (
                        token TEXT PRIMARY KEY, selection TEXT NOT NULL, receipt TEXT NOT NULL
                    );
                    PRAGMA user_version = 1;
                ''')

    def connect(self):
        return sqlite3.connect(self.database, timeout=10)

    def all(self, connection=None):
        if connection is None:
            with closing(self.connect()) as connection:
                return self.all(connection)
        return [json.loads(row[0]) for row in connection.execute('SELECT document FROM resources')]

    def query(self, filters):
        rows = self.all()
        group = filters.get('group')
        if group and group not in RESOURCE_GROUPS:
            raise Problem('请选择有效的资源分组。')
        query = filters.get('q', '').casefold().split()
        folder_path = None
        if filters.get('folder_path'):
            try:
                folder_path = string_list(json.loads(filters['folder_path']), '目录层级', 64, 300)
            except (ValueError, TypeError):
                raise Problem('folder_path 必须是 JSON 字符串数组。')
        def matches(resource):
            folder = (resource['provenance'].get('folder_path', []) if filters.get('folder_scope') == 'original' else resource['folder_path'])
            searchable = ' '.join([resource['title'], resource['url'], resource['description'],
                                   resource['category'], resource['source'], *resource['tags'],
                                   *resource['folder_path'], json.dumps(resource['provenance'], ensure_ascii=False)]).casefold()
            return (all(word in searchable for word in query)
                    and (not group or resource['category'] in RESOURCE_GROUPS[group])
                    and all(not filters.get(name) or resource[name] == filters[name] for name in ('category', 'source'))
                    and (not filters.get('tag') or filters['tag'] in resource['tags'])
                    and (not filters.get('folder') or filters['folder'].casefold() in ' / '.join(resource['folder_path']).casefold())
                    and (folder_path is None or folder[:len(folder_path)] == folder_path)
                    and (not filters.get('original_source') or resource['provenance'].get('source') == filters['original_source'])
                    and (filters.get('favorite') != 'true' or resource['favorite']))
        rows = [resource for resource in rows if matches(resource)]
        sort = filters.get('sort', 'newest')
        rows.sort(key=lambda resource: (resource['title'].casefold() if sort == 'title' else resource['created_at'], resource['id']),
                  reverse=sort != 'title')
        return rows

    def get(self, resource_id, connection=None):
        if connection is None:
            with closing(self.connect()) as connection:
                return self.get(resource_id, connection)
        row = connection.execute('SELECT document FROM resources WHERE id = ?', (resource_id,)).fetchone()
        if row is None:
            raise Problem('资源不存在，请刷新列表。', 404)
        return json.loads(row[0])

    def duplicates(self, url, connection, exclude=None):
        result = []
        for row in connection.execute('SELECT document FROM resources WHERE url_key = ?', (url_key(url),)):
            item = json.loads(row[0])
            if item['id'] != exclude:
                result.append(dict({key: item[key] for key in ('id', 'title', 'url', 'source', 'folder_path', 'revision')},
                                   reason=duplicate_reason(url, item['url'])))
        return result

    def insert(self, resource, connection, provenance=None):
        timestamp = now()
        resource = dict(resource, id=uuid.uuid4().hex, created_at=timestamp, updated_at=timestamp, revision=1,
                        provenance=provenance or dict(kind='manual', source=resource['source'], folder_path=resource['folder_path']))
        connection.execute('INSERT INTO resources VALUES (?, ?, ?)',
                           (resource['id'], url_key(resource['url']), json.dumps(resource, ensure_ascii=False)))
        return resource

    def save(self, data, resource_id=None):
        resource = validate_resource(data)
        with self.lock, closing(self.connect()) as connection, connection:
            connection.execute('BEGIN IMMEDIATE')
            previous = self.get(resource_id, connection) if resource_id else None
            if previous and (type(data.get('revision')) is not int or data['revision'] != previous['revision']):
                raise Problem('资源已在其他窗口修改。请关闭编辑并重新打开，避免覆盖。', 409, code='revision_conflict')
            duplicates = self.duplicates(resource['url'], connection, resource_id)
            changed_url = previous is None or previous['url'] != resource['url']
            if duplicates and changed_url and data.get('keep_duplicate') is not True:
                raise Problem('发现重复候选。请确认是否仍作为独立资源保存。', 409, code='duplicate_confirmation', duplicates=duplicates)
            if previous is None:
                return self.insert(resource, connection)
            resource.update({key: previous[key] for key in ('id', 'created_at', 'provenance')})
            resource.update(updated_at=now(), revision=previous['revision'] + 1)
            connection.execute('UPDATE resources SET url_key = ?, document = ? WHERE id = ?',
                               (url_key(resource['url']), json.dumps(resource, ensure_ascii=False), resource_id))
            return resource

    def recategorize(self, items, category):
        category = text_field(category, '分类', 80, True)
        results = []
        with self.lock, closing(self.connect()) as connection, connection:
            connection.execute('BEGIN IMMEDIATE')
            for item in items:
                if not isinstance(item.get('id'), str) or type(item.get('revision')) is not int:
                    raise Problem('请选择正式库中的资源。')
                row = self.get(item['id'], connection)
                if row['revision'] != item['revision'] or row['url'] != item.get('url'):
                    raise Problem('资源已变化，本批未保存。请刷新后重新核对。', 409)
                if row['category'] != category:
                    row.update(category=category, revision=row['revision'] + 1, updated_at=now())
                    connection.execute('UPDATE resources SET document=? WHERE id=?',
                                       (json.dumps(row, ensure_ascii=False), row['id']))
                results.append(row)
        return results

    def preview(self, data):
        format_name = data.get('format', 'html')
        if format_name not in ('html', 'karakeep'):
            raise Problem('导入格式不支持；请选择 HTML 或 Karakeep JSON。')
        content = data.get('html') if format_name == 'html' else data.get('content')
        if not isinstance(content, str) or len(content) > MAX_IMPORT_BYTES:
            raise Problem('文件必须是文本且最大 8 MiB。', 413)
        try:
            size = len(content.encode('utf-8'))
        except UnicodeError:
            raise Problem('文件含无效 Unicode 字符，无法预览。')
        if size > MAX_IMPORT_BYTES:
            raise Problem('书签文件最大 8 MiB。未写入任何条目，请按文件夹分批导出。', 413)
        content = text_field(content, '导入文件', MAX_IMPORT_BYTES, True)
        source = text_field(data.get('source'), '来源', 150, True)
        filename = text_field(data.get('filename', 'bookmarks.html' if format_name == 'html' else 'karakeep.json'), '文件名', 300, True)
        if format_name == 'karakeep':
            from karakeep_import import parse_karakeep
            rows, warnings, input_count = parse_karakeep(content, source)
        else:
            parser = BookmarkParser()
            rows = parser.parse(content)
            warnings, input_count = parser.warnings, len(rows)
        return self.prepare_preview(rows, source, filename, format_name, warnings, input_count)

    def prepare_preview(self, rows, source, filename, format_name, warnings, input_count):
        candidates = []
        grouped = {}
        with self.lock, closing(self.connect()) as connection:
            existing_index = {}
            for resource in self.all(connection):
                existing_index.setdefault(url_key(resource['url']), []).append(resource)
            signatures = {key: duplicate_signature(resources) for key, resources in existing_index.items()}
            for index, row in enumerate(rows):
                item = dict(row, candidate_id=str(index), source=source, category='未分类', cover=COVERS[index % len(COVERS)],
                            existing_duplicates=[], existing_duplicate_count=0, file_duplicates=[], file_duplicate_count=0, error=row.get('error'))
                try:
                    if item['error']:
                        raise Problem(item['error'])
                    validate_resource(item)
                    key = url_key(item['url'])
                    grouped.setdefault(key, []).append(item)
                    existing = existing_index.get(key, [])
                    item['existing_duplicates'] = [dict({field: resource[field] for field in ('id', 'title', 'url', 'source', 'folder_path', 'revision')},
                                                       reason=duplicate_reason(item['url'], resource['url'])) for resource in existing[:10]]
                    item['existing_duplicate_count'] = len(existing)
                    item['duplicate_signature'] = signatures.get(key, duplicate_signature([]))
                    item['comparison_key'] = key
                except Problem as error:
                    item['error'] = str(error)
                candidates.append(item)
            for group in grouped.values():
                for item in group:
                    item['file_duplicates'] = [other['candidate_id'] for other in group[:11] if other is not item][:10]
                    item['file_duplicate_count'] = len(group) - 1
            self.previews = {token: preview for token, preview in self.previews.items() if preview['expires_at'] > time.time()}
            if len(self.previews) >= 3:
                self.previews.pop(next(iter(self.previews)))
            token = secrets.token_urlsafe(24)
            preview = dict(token=token, source=source, filename=filename, candidates=candidates, warnings=warnings,
                           format=format_name, input_count=input_count,
                           expires_at=time.time() + 1800)
            self.previews[token] = preview
            return preview

    def commit_import(self, data, read_corrections=None):
        token = text_field(data.get('token'), '预览标识', 200, True)
        use_topics = data.get('use_topics', False)
        if not isinstance(use_topics, bool):
            raise Problem('请明确选择是否采用建议分类。')
        selected = string_list(data.get('selected'), '已选条目', MAX_BOOKMARKS, 10)
        acknowledged = string_list(data.get('acknowledged', []), '重复确认条目', MAX_BOOKMARKS, 10)
        if not selected or len(set(selected)) != len(selected):
            raise Problem('请至少选择一条资源，不能重复选择同一条。')
        selection = json.dumps(sorted(selected) + ([{'use_topics': True}] if use_topics else []))
        with self.lock, closing(self.connect()) as connection, connection:
            connection.execute('BEGIN IMMEDIATE')
            receipt = connection.execute('SELECT selection, receipt FROM imports WHERE token = ?', (token,)).fetchone()
            if receipt:
                if receipt[0] != selection:
                    raise Problem('此预览已提交，不能修改原批次选择。请重新预览。', 409)
                return dict(json.loads(receipt[1]), replayed=True)
            preview = self.previews.get(token)
            if not preview or preview['expires_at'] <= time.time():
                raise Problem('预览已过期或服务已重启。请重新选择文件并预览。', 410)
            candidates = {item['candidate_id']: item for item in preview['candidates']}
            if any(candidate_id not in candidates or candidates[candidate_id]['error'] for candidate_id in selected):
                raise Problem('选择中包含无效条目。')
            if use_topics and preview['format'] == 'browser' and read_corrections:
                choices = read_corrections()
                for candidate_id in selected:
                    item = candidates[candidate_id]
                    origin = item['external']
                    current = choices.get((origin['snapshot_id'], origin['snapshot_index'], item['url']))
                    if current != (item['topic'] if item['evidence'] == 'manual' else None):
                        raise Problem('待审分类已变化，请重新预览后再采用分类。', 409)
            conflicts = []
            duplicate_cache = {}
            for candidate_id in selected:
                item = candidates[candidate_id]
                if item['url'] not in duplicate_cache:
                    duplicate_cache[item['url']] = self.duplicates(item['url'], connection)
                existing = duplicate_cache[item['url']]
                changed = duplicate_signature(existing) != item.get('duplicate_signature')
                if changed or ((existing or item['file_duplicates'] or item.get('other_batches')) and candidate_id not in acknowledged):
                    item.update(existing_duplicates=existing[:10], existing_duplicate_count=len(existing), duplicate_signature=duplicate_signature(existing))
                    conflicts.append(dict(candidate_id=candidate_id, title=item['title'], existing_duplicates=existing[:10],
                                          existing_duplicate_count=len(existing), changed_since_preview=changed,
                                          file_duplicates=item['file_duplicates']))
            if conflicts:
                raise Problem('请逐项确认重复候选；没有写入任何条目。', 409, code='duplicate_confirmation', conflicts=conflicts)
            resources = []
            for candidate_id in selected:
                item = candidates[candidate_id]
                provenance = {key: item[key] for key in ('source', 'folder_path', 'title', 'url', 'description', 'tags', 'bookmark_added_at')}
                provenance.update(kind={'karakeep':'karakeep_json', 'browser':'browser_bookmarks'}.get(preview['format'], 'bookmark_html'),
                                  filename=preview['filename'], batch_id=token, imported_at=now())
                if preview['format'] in ('karakeep', 'browser'):
                    provenance['external'] = item['external']
                resource = validate_resource(item)
                if use_topics and preview['format'] == 'browser' and item.get('topic'):
                    resource['category'] = item['topic']
                resources.append(self.insert(resource, connection, provenance))
            result = dict(batch_id=token, imported=len(resources), resource_ids=[item['id'] for item in resources],
                          committed_at=now(), replayed=False)
            connection.execute('INSERT INTO imports VALUES (?, ?, ?)', (token, selection, json.dumps(result)))
            self.previews.pop(token, None)
            return result

    def seed_demo(self):
        samples = [
            ('Mobbin', 'https://mobbin.com/', '从真实产品中寻找界面与用户流程参考。适合在开始画页面前，对照不同产品的处理方式。', '界面灵感', ['UI', '移动端', '用户流程'], 'layout'),
            ('Material Design', 'https://m3.material.io/', '查阅组件、色彩与交互原则，把零散灵感放回完整的设计系统。', '设计系统', ['组件', '规范', '配色'], 'palette'),
            ('Awwwards', 'https://www.awwwards.com/', '探索网站的版式、叙事与视觉表达，为下一次创作拓宽参考。', '界面灵感', ['Web', '版式', '视觉'], 'orbit'),
            ('NN/g', 'https://www.nngroup.com/', '从可用性、用户研究和信息架构出发，为设计决策寻找依据。', '体验研究', ['UX', '研究', '信息架构'], 'flow'),
            ('Google Fonts', 'https://fonts.google.com/', '比较字体的字形、字重与语言支持，为阅读和品牌表达找到合适的声音。', '字体与图标', ['字体', '排版'], 'type'),
            ('Figma Community', 'https://www.figma.com/community', '发现社区的设计文件、组件与工具。具体资源的许可需要分别核对。', '设计工具', ['组件', '协作', '工具'], 'grid'),
            ('Motion', 'https://motion.dev/', '理解动效的节奏与状态转换，查阅 Web 动画实现文档。', '动效交互', ['动效', 'Web', '开发'], 'orbit'),
            ('MDN Web Docs', 'https://developer.mozilla.org/', '查阅 HTML、CSS 与浏览器能力，让设计细节有可靠的实现依据。', '设计工具', ['开发', 'CSS', '无障碍'], 'type'),
        ]
        with self.lock, closing(self.connect()) as connection, connection:
            connection.execute('BEGIN IMMEDIATE')
            if connection.execute('SELECT COUNT(*) FROM resources').fetchone()[0]:
                return 0
            for index, (title, url, description, category, tags, cover) in enumerate(samples):
                resource = validate_resource(dict(title=title, url=url, description=description, category=category,
                                                  tags=tags, cover=cover, source='公开示例', folder_path=['公开示例', category], favorite=index < 2))
                self.insert(resource, connection, dict(kind='public_example', source='公开示例', folder_path=resource['folder_path']))
            return len(samples)
