import argparse
import json
import os
import re
import secrets
import sqlite3
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from contextlib import closing
from urllib.parse import parse_qs, urlsplit

from library import CATEGORIES, RESOURCE_GROUPS, Library, Problem, now
from backups import Backups, strict_json
from browser_inbox import BrowserInbox
from editorial import Editorial
from covers import Covers
from page_preview import PagePreview
from design_topics import RULES
from visuals import gallery, studies, update_labels
from boards import Boards
from my_studies import MyStudies
from case_library import cases
from knowledge import Knowledge, Sources
import task_search
from task_projects import Projects
from workspace_archive import Archives, COPY_ID, MAX_ARCHIVE
from import_x_bookmarks import related_ids


ROOT = Path(__file__).resolve().parent
PROMPT_IMAGES = ('landing', 'portfolio', 'dashboard', 'pricing', 'login', 'article', 'mobile', 'event')


def load_prompt_examples(path):
    try:
        examples = json.loads(path.read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return {}
    if not isinstance(examples, dict):
        return {}
    return {key: name for key, name in examples.items()
            if re.fullmatch(r'[0-9]{1,20}', key) and name in PROMPT_IMAGES}


STATIC = {
    '/editorial': ('static/editorial.html', 'text/html; charset=utf-8'),
    '/editorial.css': ('static/editorial.css', 'text/css; charset=utf-8'),
    '/editorial.js': ('static/editorial.js', 'text/javascript; charset=utf-8'),
    '/discover': ('static/discover.html', 'text/html; charset=utf-8'),
    '/insights': ('static/insights.html', 'text/html; charset=utf-8'),
    '/insights.js': ('static/insights.js', 'text/javascript; charset=utf-8'),
    '/insights.css': ('static/insights.css', 'text/css; charset=utf-8'),
    '/ai': ('static/discover.html', 'text/html; charset=utf-8'),
    '/skills': ('static/catalog.html', 'text/html; charset=utf-8'),
    '/resources': ('static/catalog.html', 'text/html; charset=utf-8'),
    '/catalog.css': ('static/catalog.css', 'text/css; charset=utf-8'),
    '/catalog.js': ('static/catalog.js', 'text/javascript; charset=utf-8'),
    '/boardui-skills.css': ('static/boardui-skills.css', 'text/css; charset=utf-8'),
    '/boardui-skills.js': ('static/boardui-skills.js', 'text/javascript; charset=utf-8'),
    '/boardui.js': ('static/boardui.js', 'text/javascript; charset=utf-8'),
    '/boardui.css': ('static/boardui-skills.css', 'text/css; charset=utf-8'),
    '/boardui-controls.js': ('static/boardui-skills.js', 'text/javascript; charset=utf-8'),
    '/discover.css': ('static/discover.css', 'text/css; charset=utf-8'),
    '/discover.js': ('static/discover.js', 'text/javascript; charset=utf-8'),
    '/page-studies.js': ('static/page-studies.js', 'text/javascript; charset=utf-8'),
    '/visual-studies.js': ('static/visual-studies.js', 'text/javascript; charset=utf-8'),
    '/page-studies.css': ('static/page-studies.css', 'text/css; charset=utf-8'),
    '/dashboard.js': ('static/dashboard.js', 'text/javascript; charset=utf-8'),
    '/dashboard.css': ('static/dashboard.css', 'text/css; charset=utf-8'),
    '/garden.js': ('static/garden.js', 'text/javascript; charset=utf-8'),
    '/garden.css': ('static/garden.css', 'text/css; charset=utf-8'),
    '/practice-path.js': ('static/practice-path.js', 'text/javascript; charset=utf-8'),
    '/motion-library.js': ('static/motion-library.js', 'text/javascript; charset=utf-8'),
    '/prompt-library.js': ('static/prompt-library.js', 'text/javascript; charset=utf-8'),
    '/navigation.js': ('static/navigation.js', 'text/javascript; charset=utf-8'),
    '/navigation.css': ('static/navigation.css', 'text/css; charset=utf-8'),
    '/learn': ('static/learn.html', 'text/html; charset=utf-8'),
    '/learn.js': ('static/learn.js', 'text/javascript; charset=utf-8'),
    '/toolkit.js': ('teaching/toolkit.js', 'text/javascript; charset=utf-8'),
    '/toolkit.css': ('teaching/toolkit.css', 'text/css; charset=utf-8'),
    '/learn.css': ('static/learn.css', 'text/css; charset=utf-8'),
    '/guide.js': ('static/guide.js', 'text/javascript; charset=utf-8'),
    '/guide.css': ('static/guide.css', 'text/css; charset=utf-8'),
    '/practice': ('static/practice.html', 'text/html; charset=utf-8'),
    '/practice.js': ('static/practice.js', 'text/javascript; charset=utf-8'),
    '/practice.css': ('static/practice.css', 'text/css; charset=utf-8'),
    '/practice/assignment.js': ('teaching/lab.js', 'text/javascript; charset=utf-8'),
    '/practice/search.js': ('teaching/project.js', 'text/javascript; charset=utf-8'),
    '/practice/search.css': ('teaching/project.css', 'text/css; charset=utf-8'),
    '/practice/enrollment.js': ('teaching/enrollment.js', 'text/javascript; charset=utf-8'),
    '/practice/enrollment.css': ('teaching/enrollment.css', 'text/css; charset=utf-8'),
    '/practice/revision.js': ('teaching/revision.js', 'text/javascript; charset=utf-8'),
    '/practice/revision.css': ('teaching/revision.css', 'text/css; charset=utf-8'),
    '/practice/judgment.js': ('teaching/judgment.js', 'text/javascript; charset=utf-8'),
    '/practice/judgment.css': ('teaching/judgment.css', 'text/css; charset=utf-8'),
    '/practice/visual.js': ('teaching/visual.js', 'text/javascript; charset=utf-8'),
    '/practice/visual.css': ('teaching/visual.css', 'text/css; charset=utf-8'),
    '/lesson-guide.js': ('static/lesson-guide.js', 'text/javascript; charset=utf-8'),
    '/api/lessons': ('teaching/student/AI-design.json', 'application/json; charset=utf-8'),
    '/student.zip': ('teaching/AI设计实训-学员包.zip', 'application/zip'),
    '/example-skill.md': ('teaching/student/review-action-states/SKILL.md', 'text/plain; charset=utf-8'),
    '/prompts': ('static/prompts.html', 'text/html; charset=utf-8'),
    '/prompts.js': ('static/prompts.js', 'text/javascript; charset=utf-8'),
    '/prompts.css': ('static/prompts.css', 'text/css; charset=utf-8'),
    **{f'/prompt-examples/{name}.svg': (f'static/prompt-examples/{name}.svg', 'image/svg+xml')
       for name in PROMPT_IMAGES},
    '/tasks': ('static/tasks.html', 'text/html; charset=utf-8'),
    '/projects': ('static/tasks.html', 'text/html; charset=utf-8'),
    '/projects.js': ('static/projects.js', 'text/javascript; charset=utf-8'),
    '/projects.css': ('static/projects.css', 'text/css; charset=utf-8'),
    '/tasks.js': ('static/tasks.js', 'text/javascript; charset=utf-8'),
    '/tasks.css': ('static/tasks.css', 'text/css; charset=utf-8'),
    '/motion': ('static/motion.html', 'text/html; charset=utf-8'),
    '/motion.js': ('static/motion.js', 'text/javascript; charset=utf-8'),
    '/motion.css': ('static/motion.css', 'text/css; charset=utf-8'),
    '/knowledge': ('static/knowledge.html', 'text/html; charset=utf-8'),
    '/knowledge.js': ('static/knowledge.js', 'text/javascript; charset=utf-8'),
    '/knowledge.css': ('static/knowledge.css', 'text/css; charset=utf-8'),
    '/cases': ('static/cases.html', 'text/html; charset=utf-8'),
    '/cases.js': ('static/cases.js', 'text/javascript; charset=utf-8'),
    '/cases.css': ('static/cases.css', 'text/css; charset=utf-8'),
    '/studies': ('static/studies.html', 'text/html; charset=utf-8'),
    '/studies.js': ('static/studies.js', 'text/javascript; charset=utf-8'),
    '/study-editor.js': ('static/study-editor.js', 'text/javascript; charset=utf-8'),
    '/study-editor.css': ('static/study-editor.css', 'text/css; charset=utf-8'),
    '/studies.css': ('static/studies.css', 'text/css; charset=utf-8'),
    '/boards': ('static/boards.html', 'text/html; charset=utf-8'),
    '/boards.js': ('static/boards.js', 'text/javascript; charset=utf-8'),
    '/boards.css': ('static/boards.css', 'text/css; charset=utf-8'),
    '/visual-common.js': ('static/visual-common.js', 'text/javascript; charset=utf-8'),
    '/gallery': ('static/visuals.html', 'text/html; charset=utf-8'),
    '/visuals.js': ('static/visuals.js', 'text/javascript; charset=utf-8'),
    '/visuals.css': ('static/visuals.css', 'text/css; charset=utf-8'),
    '/': ('static/index.html', 'text/html; charset=utf-8'),
    '/app.js': ('static/app.js', 'text/javascript; charset=utf-8'),
    '/review.js': ('static/review.js', 'text/javascript; charset=utf-8'),
    '/backup-ui.js': ('static/backup-ui.js', 'text/javascript; charset=utf-8'),
    '/inbox.js': ('static/inbox.js', 'text/javascript; charset=utf-8'),
    '/gallery.css': ('static/gallery.css', 'text/css; charset=utf-8'),
    '/covers.js': ('static/covers.js', 'text/javascript; charset=utf-8'),
    '/batch.js': ('static/batch.js', 'text/javascript; charset=utf-8'),
    '/batch.css': ('static/batch.css', 'text/css; charset=utf-8'),
    '/styles.css': ('static/styles.css', 'text/css; charset=utf-8'),
    '/favicon.svg': ('static/favicon.svg', 'image/svg+xml'),
    '/examples/bookmarks-demo.html': ('examples/bookmarks-demo.html', 'text/plain; charset=utf-8'),
    '/examples/karakeep-demo.json': ('examples/karakeep-demo.json', 'application/json; charset=utf-8'),
}


class LocalServer(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 64

    def __init__(self, port, library):
        self.library = library
        self.prompt_examples = load_prompt_examples(ROOT / '.local' / 'prompt-examples.json')
        self.backups = Backups(library)
        self.inbox = BrowserInbox(library.database)
        self.editorial = Editorial(library.database)
        self.covers = Covers(library.database)
        folder = Path(library.database).absolute().parent
        self.recovered = bool(re.fullmatch(COPY_ID, folder.name))
        if self.recovered:
            self.covers.public = folder / 'public-previews'
        self.archives = Archives(self)
        self.boards = Boards(library, self.covers)
        self.my_studies = MyStudies(library, self.covers)
        self.knowledge = Knowledge(library.database)
        self.projects = Projects(library.database)
        self.pages = PagePreview()
        self.token = secrets.token_urlsafe(32)
        super().__init__(('127.0.0.1', port), Handler)

    def server_close(self):
        self.archives.close()
        super().server_close()


class Handler(BaseHTTPRequestHandler):
    server_version = 'RainDesign/1.21'

    def setup(self):
        super().setup()
        self.connection.settimeout(10)

    def log_message(self, format, *args):
        pass

    def send(self, status, body, content_type='application/json; charset=utf-8', download=None):
        if not isinstance(body, bytes):
            body = json.dumps(body, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
        self.send_header('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
        if download:
            self.send_header('Content-Disposition', 'attachment; filename="' + download + '"')
        self.end_headers()
        self.wfile.write(body)

    def guard(self, write=False):
        port = self.server.server_port
        hosts = {'127.0.0.1:' + str(port), 'localhost:' + str(port)}
        host = self.headers.get('Host', '')
        if host not in hosts:
            raise Problem('只允许本机 Host。', 403)
        origin = self.headers.get('Origin')
        if origin and origin != 'http://' + host:
            raise Problem('不接受跨来源请求。', 403)
        top_level_page = (self.command == 'GET' and urlsplit(self.path).path in ('/', '/prompts')
                          and self.headers.get('Sec-Fetch-Mode') == 'navigate'
                          and self.headers.get('Sec-Fetch-Dest') == 'document')
        if self.headers.get('Sec-Fetch-Site', 'none') not in ('same-origin', 'none') and not top_level_page:
            raise Problem('不接受跨站点请求。', 403)
        if write and not secrets.compare_digest(self.headers.get('X-RainDesign-Token', ''), self.server.token):
            raise Problem('页面会话已失效，请刷新后再试。', 403)

    def body_length(self, limit, content_type):
        if self.headers.get('Content-Type', '').split(';')[0] != content_type:
            raise Problem('请求必须使用 ' + content_type + '。', 415)
        if self.headers.get('Transfer-Encoding'):
            raise Problem('不支持分块请求。', 400)
        try:
            length = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            raise Problem('无效的请求长度。')
        if not 0 < length <= limit * 1024 * 1024:
            raise Problem('请求为空或超过 %d MiB。' % limit, 413)
        return length

    def read_body(self, limit=40):
        length = self.body_length(limit, 'application/json')
        try:
            body = strict_json(self.rfile.read(length).decode('utf-8'))
        except (ValueError, UnicodeError, RecursionError):
            raise Problem('无法读取 JSON 请求。')
        if not isinstance(body, dict):
            raise Problem('请求必须是 JSON 对象。')
        return body

    def do_GET(self):
        self.handle_request(False)

    def do_POST(self):
        self.handle_request(True)

    def do_PUT(self):
        self.handle_request(True)

    def handle_request(self, write):
        try:
            self.guard(write)
            parsed = urlsplit(self.path)
            path = parsed.path
            library = self.server.library
            filters = {key: values[-1] for key, values in parse_qs(parsed.query).items()}
            if not write:
                if (path == '/' and not parsed.query) or (path == '/prompts' and not filters.get('id')):
                    path = '/discover'
                if path in STATIC:
                    filename, content_type = STATIC[path]
                    body = (ROOT / filename).read_bytes()
                    if path == '/discover' and filters.get('issue') != 'sample':
                        try:
                            if self.server.editorial.has_daily():
                                body = body.replace(b'<head>', b'<head><meta name="local-editions" content="available">', 1)
                        except (OSError, sqlite3.Error):
                            body = body.replace(b'<head>', b'<head><meta name="local-editions" content="failed">', 1)
                    if content_type.startswith('text/html') and b'/navigation.js' in body:
                        body = body.replace(b'src="/navigation.js"', b'src="/navigation.js" data-editorial', 1)
                        body = body.replace(b'</head>', b'<link rel="stylesheet" id="react-aria-pressable-style" href="/boardui.css">\n'
                                                        b'  <script type="module" src="/boardui.js"></script>\n</head>')
                    if path == '/practice':
                        panel = {'search': 'project.html', 'enroll': 'enrollment.html', 'visual': 'visual.html', 'revision': 'revision.html'}.get(filters.get('case'), 'lab.html')
                        body = body.replace(b'__PRACTICE_PANEL__', (ROOT / 'teaching' / panel).read_bytes())
                    return self.send(200, body, content_type,
                                     Path(filename).name if path.startswith('/examples/') else None)
                if path == '/api/daily':
                    self.guard(True)
                    return self.send(200, self.server.editorial.daily())
                if path in ('/api/editorial', '/api/editorial/draft', '/api/editorial/issue'):
                    self.guard(True)
                    if path.endswith('/issue'):
                        return self.send(200, self.server.editorial.issue())
                    if path.endswith('/draft'):
                        return self.send(200, self.server.editorial.draft())
                    return self.send(200, self.server.editorial.listing(filters))
                if path == '/api/session':
                    return self.send(200, dict(token=self.server.token, mode='local-private', categories=CATEGORIES, version='1.21',
                                               recovered=self.server.recovered,
                                               page_preview=self.server.pages.options(), resource_groups=RESOURCE_GROUPS,
                                               prompt_examples=self.server.prompt_examples,
                                               topics=[topic for topic, pattern in RULES],
                                               capabilities=['task-recommendations', 'workspace-archives', 'backup-restore', 'import-review', 'karakeep-json-import', 'browser-inbox', 'local-covers', 'batch-review', 'visual-gallery', 'boards', 'inspiration-search', 'visual-directions', 'studies', 'study-editor', 'cases', 'knowledge', 'motion', 'task-search', 'task-projects']))
                if path == '/api/tasks/projects':
                    self.guard(True)
                    if 'id' in filters:
                        return self.send(200, self.server.projects.detail(self.server, filters['id']))
                    return self.send(200, dict(projects=self.server.projects.listing()))
                if path == '/api/knowledge/sources':
                    self.guard(True)
                    return self.send(200, Sources(self.server).list(filters.get('source', '')))
                if path in ('/api/knowledge', '/api/knowledge/cards'):
                    self.guard(True)
                    return self.send(200, self.server.knowledge.search(self.server, filters, path.endswith('/cards')))
                if path == '/api/cases':
                    self.guard(True)
                    return self.send(200, cases(self.server, filters))
                if path == '/api/my-studies':
                    self.guard(True)
                    personal = self.server.my_studies
                    return self.send(200, personal.get(filters['id']) if 'id' in filters else personal.index())
                if path == '/api/studies':
                    self.guard(True)
                    return self.send(200, studies(self.server.covers))
                if path == '/api/boards':
                    self.guard(True)
                    boards = self.server.boards
                    return self.send(200, boards.get(filters['id']) if 'id' in filters else boards.index())
                if path == '/api/gallery':
                    self.guard(True)
                    return self.send(200, gallery(self.server.covers, library, filters, private=True))
                if path == '/api/visuals':
                    return self.send(200, gallery(self.server.covers, library, filters))
                if path == '/api/covers':
                    self.guard(True)
                    return self.send(200, self.server.covers.index())
                if path.startswith('/covers/'):
                    identity = path[len('/covers/'):]
                    covers = self.server.covers
                    content = covers.read_checked(identity, filters['key']) if 'key' in filters else covers.read(identity)
                    return self.send(200, content, 'image/jpeg')
                if path == '/api/inbox':
                    self.guard(True)
                    return self.send(200, self.server.inbox.summary(library))
                if path == '/api/archives':
                    self.guard(True)
                    return self.send(200, self.server.archives.listing())
                if path == '/api/backups':
                    return self.send(200, self.server.backups.list())
                if path == '/api/duplicates':
                    try:
                        offset = int(filters.get('offset', '0'))
                        limit = int(filters.get('limit', '50'))
                    except ValueError:
                        raise Problem('分页参数必须为整数。')
                    if offset < 0 or not 1 <= limit <= 100:
                        raise Problem('分页范围无效。')
                    with closing(library.connect()) as connection:
                        matches = library.duplicates(filters.get('url', ''), connection)
                    return self.send(200, dict(total=len(matches), duplicates=matches[offset:offset + limit],
                                               has_more=offset + limit < len(matches)))
                if path.startswith('/api/backups/'):
                    identity = path.split('/')[-1]
                    return self.send(200, self.server.backups.read(identity), download=identity)
                if path == '/api/resources' or path == '/api/export':
                    rows = library.query(filters)
                    if filters.get('preview') == 'ready':
                        rows = [row for row in rows if self.server.pages.eligible(row['url'])]
                    if filters.get('preview') == 'saved':
                        index = self.server.covers.index()
                        rows = [row for row in rows if index['details'].get(index['manual'].get(row['url']), {}).get('kind') in ('page', 'tab')]
                    if filters.get('with_cover') == 'true':
                        rows = self.server.covers.illustrated(rows)
                    result = dict(schema_version=1, exported_at=now(), visibility='local-private', total=len(rows), resources=rows)
                    if path == '/api/resources' and ('limit' in filters or 'offset' in filters):
                        try:
                            limit = int(filters.get('limit', '100'))
                            offset = int(filters.get('offset', '0'))
                        except ValueError:
                            raise Problem('limit 和 offset 必须是整数。')
                        if not 1 <= limit <= 5000 or offset < 0:
                            raise Problem('limit 必须为 1–5000，offset 不能小于 0。')
                        result.update(resources=rows[offset:offset + limit], offset=offset, limit=limit,
                                      has_more=offset + limit < len(rows))
                    return self.send(200, result, download='raindesign-library.json' if path == '/api/export' else None)
                if path.startswith('/api/resources/'):
                    resource = library.get(path.split('/')[-1])
                    if filters.get('related') == 'x' and 'X 收藏' in resource['tags']:
                        resource['x_related'] = related_ids(library, resource['id'])
                    return self.send(200, resource)
            else:
                if self.command == 'POST' and path == '/api/editorial/feature':
                    return self.send(200, self.server.editorial.feature(self.read_body(1)))
                if self.command == 'POST' and path == '/api/editorial/issue':
                    return self.send(200, self.server.editorial.issue(self.read_body(1)))
                if self.command == 'POST' and path == '/api/editorial':
                    return self.send(200, self.server.editorial.update(self.read_body(1)))
                if self.command == 'POST' and path == '/api/archives/upload':
                    length = self.body_length(MAX_ARCHIVE // 1024 ** 2, 'application/zip')
                    return self.send(200, self.server.archives.upload(self.rfile, length))
                if self.command == 'POST' and path.startswith('/api/archives/'):
                    archives = self.server.archives
                    body = self.read_body(1)
                    identity = body.get('id')
                    if path == '/api/archives/create':
                        return self.send(201, archives.create())
                    if path == '/api/archives/download':
                        return self.send(200, archives.download(identity), 'application/zip', identity)
                    if path == '/api/archives/preview':
                        return self.send(200, archives.preview(identity))
                    if path == '/api/archives/restore':
                        return self.send(200, archives.restore(body))
                    if path == '/api/archives/open':
                        return self.send(200, archives.open_copy(identity))
                    raise Problem('全库操作不存在。', 404)
                limit = 2 if path in ('/api/my-studies', '/api/knowledge/cards') or path.startswith('/api/tasks/') else 40
                body = self.read_body(65 if path == '/api/restore/preview' else limit)
                if self.command == 'POST' and path == '/api/tasks/search':
                    return self.send(200, task_search.recommend(self.server, body))
                if self.command == 'POST' and path == '/api/tasks/projects':
                    return self.send(200, self.server.projects.save(self.server, body))
                if self.command == 'POST' and path == '/api/tasks/preview':
                    return self.send(200, task_search.preview(self.server, body))
                if self.command == 'POST' and path == '/api/tasks/download':
                    return self.send(200, *task_search.download(self.server, body))
                if self.command == 'POST' and path == '/api/knowledge/cards':
                    return self.send(200, self.server.knowledge.save(self.server, body))
                if self.command == 'POST' and path == '/api/my-studies':
                    return self.send(200, self.server.my_studies.save(body))
                if self.command == 'POST' and path == '/api/boards':
                    return self.send(200, self.server.boards.save(body))
                if self.command == 'POST' and path == '/api/boards/preview':
                    return self.send(200, self.server.boards.preview(body)[0])
                if self.command == 'POST' and path == '/api/boards/download':
                    return self.send(200, *self.server.boards.download(body))
                if self.command == 'POST' and path == '/api/gallery/labels':
                    return self.send(200, update_labels(self.server.covers, body))
                if self.command == 'POST' and path == '/api/categories':
                    items = body.get('items')
                    if (not isinstance(items, list) or not 1 <= len(items) <= 50
                            or not all(isinstance(item, dict) for item in items)):
                        raise Problem('请选择 1 至 50 条收藏。')
                    if body.get('scope') == 'inbox':
                        rows = self.server.inbox.correct(library, items, body.get('category'))
                    elif body.get('scope') == 'library':
                        rows = library.recategorize(items, body.get('category'))
                    else:
                        raise Problem('请选择收件箱或正式库。')
                    return self.send(200, dict(items=rows))
                if self.command == 'POST' and path == '/api/covers/preview':
                    return self.send(200, self.server.pages.capture(library, self.server.inbox, body))
                if self.command == 'POST' and path == '/api/covers':
                    return self.send(200, self.server.covers.update(body))
                if self.command == 'POST' and path == '/api/inbox/gallery':
                    return self.send(200, self.server.inbox.gallery(library))
                if self.command == 'POST' and path == '/api/inbox/preview':
                    return self.send(200, self.server.inbox.preview(library, body.get('id', '')))
                if self.command == 'POST' and path == '/api/backups':
                    return self.send(201, self.server.backups.create())
                if self.command == 'POST' and path == '/api/restore/preview':
                    return self.send(200, self.server.backups.preview(body))
                if self.command == 'POST' and path == '/api/restore/commit':
                    result = self.server.backups.restore(body)
                    if not result['replayed']:
                        self.server.token = secrets.token_urlsafe(32)
                    return self.send(200, result)
                if self.command == 'POST' and path == '/api/resources':
                    return self.send(201, library.save(body))
                if self.command == 'PUT' and path.startswith('/api/resources/'):
                    return self.send(200, library.save(body, path.split('/')[-1]))
                if self.command == 'POST' and path == '/api/import/preview':
                    return self.send(200, library.preview(body))
                if self.command == 'POST' and path == '/api/import/commit':
                    return self.send(200, library.commit_import(body, self.server.inbox.corrections))
            raise Problem('接口或文件不存在。', 404)
        except Problem as error:
            self.send(error.status, error.payload)
        except sqlite3.Error:
            self.send(503, dict(error='本机数据库暂时不可写或不可读，请检查磁盘空间和目录权限后重试。'))
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            return
        except OSError:
            self.send(503, dict(error='本机文件操作失败。请检查磁盘空间和目录权限；没有跳过备份继续恢复。'))
        except Exception as error:
            print('Request failed:', type(error).__name__, flush=True)
            self.send(500, dict(error='服务发生意外错误。请检查本机终端；不要重复提交不确定的导入批次。'))


def main():
    parser = argparse.ArgumentParser(description='RainDesign 本机私有设计资源库（无第三方依赖）')
    parser.add_argument('--port', type=int, default=8477)
    parser.add_argument('--db', type=Path, default=ROOT / 'data' / 'library.sqlite3')
    parser.add_argument('--seed-demo', action='store_true', help='仅当数据库为空时加入 8 条公开示例')
    args = parser.parse_args()
    os.umask(0o077)
    try:
        library = Library(args.db)
    except (Problem, sqlite3.Error, OSError) as error:
        parser.exit(1, '无法打开 RainDesign 数据库：%s\n' % error)
    if args.seed_demo:
        print('Added public examples:', library.seed_demo(), flush=True)
    try:
        server = LocalServer(args.port, library)
    except OSError as error:
        parser.exit(1, '无法启动本机服务：%s；可尝试 --port 8479。\n' % error)
    print('RainDesign: http://127.0.0.1:%s | Database: %s' % (server.server_port, args.db.resolve()), flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
