import http.client
import json
import re
import sqlite3
import threading
import urllib.error
import urllib.request
from contextlib import closing, contextmanager
from datetime import date, datetime, timezone
from email.utils import parsedate_to_datetime
from html import unescape
from pathlib import Path
from time import monotonic
from typing import NamedTuple
from urllib.parse import unquote_plus, urlsplit, urlunsplit
from xml.etree import ElementTree

from library import Problem, now, text_field, url_key


class Source(NamedTuple):
    name: str
    focus: str
    url: str
    group: str
    site: str
    limit: int = 0


SOURCES = {
    'fontsinuse': Source('Fonts In Use', '字体搭配、海报与导视', 'https://fontsinuse.com/main.rss',
                         '视觉灵感', 'https://fontsinuse.com/', 10),
    'mindsparkle': Source('Mindsparkle Mag', '品牌识别、包装与数字视觉', 'https://mindsparklemag.com/feed/',
                          '视觉灵感', 'https://mindsparklemag.com/', 10),
    'bpando': Source('BP&O', '品牌与包装设计评论', 'https://bpando.org/feed/', '视觉灵感', 'https://bpando.org/', 10),
    'dezeen': Source('Dezeen', '空间、材料与工业设计', 'https://www.dezeen.com/feed/',
                     '视觉灵感', 'https://www.dezeen.com/', 10),
    'wallpaper': Source('Wallpaper*', '艺术、器物与生活方式', 'https://www.wallpaper.com/feeds.xml',
                        '视觉灵感', 'https://www.wallpaper.com/', 10),
    'figma': Source('Figma', '设计工具的功能更新', 'https://www.figma.com/release-notes/feed/atom.xml',
                    '产品与交互', 'https://www.figma.com/release-notes/', 10),
    'linear': Source('Linear', '协作流程与工作台变化', 'https://linear.app/rss/changelog.xml',
                     '产品与交互', 'https://linear.app/changelog', 10),
    'codrops': Source('Codrops', '创意网页与交互动效', 'https://tympanus.net/codrops/feed/',
                      '产品与交互', 'https://tympanus.net/codrops/'),
    'kubai': Source('Vibe Design Skills', '界面细节与动效规则的仓库提交',
                    'https://github.com/kubai087/vibedesign-skills/commits/main.atom',
                    '设计 Skills', 'https://github.com/kubai087/vibedesign-skills', 10),
    'emil': Source('Emil Kowalski', '设计工程与交互动效的仓库提交',
                   'https://github.com/emilkowalski/skills/commits/main.atom',
                   '设计 Skills', 'https://github.com/emilkowalski/skills', 10),
    'frontend': Source('Anthropic · Frontend Design', '只跟踪 frontend-design 的 SKILL.md 变更',
                       'https://github.com/anthropics/skills/commits/main/skills/frontend-design/SKILL.md.atom',
                       '设计 Skills', 'https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md', 10),
    'producthunt': Source('Product Hunt', '新产品的发布页与定位', 'https://www.producthunt.com/feed',
                          '独立产品', 'https://www.producthunt.com/', 10),
    'showhn': Source('Show HN', '创作者的演示与社区讨论', 'https://news.ycombinator.com/showrss',
                     '独立产品', 'https://news.ycombinator.com/show', 10),
    'nng': Source('Nielsen Norman Group', '用户研究与交互决策', 'https://www.nngroup.com/feed/rss/',
                  '研究与开发', 'https://www.nngroup.com/'),
    'smashing': Source('Smashing Magazine', '设计系统与前端实践', 'https://www.smashingmagazine.com/feed/',
                       '研究与开发', 'https://www.smashingmagazine.com/'),
    'css': Source('CSS-Tricks', '布局、动画与 CSS 技巧', 'https://css-tricks.com/feed/',
                  '研究与开发', 'https://css-tricks.com/'),
    'webdev': Source('web.dev', '网页体验与可访问性', 'https://web.dev/static/blog/feed.xml',
                     '研究与开发', 'https://web.dev/'),
}
ATOM = '{http://www.w3.org/2005/Atom}'
PREVIEW_LIMIT = 10
PREVIEW_SECONDS = 900
TOPICS = ('界面设计', '移动端', '品牌视觉', '交互动效', '设计工程', '体验研究')
TRACKS = ('garden', 'dashboard', 'example-landing', 'example-mobile', 'example-pricing', 'motion-1')
PURPOSES = ('收藏参考', '设计拆解', '动手实践')


def valid_track(purpose, track):
    return track == '' if purpose == '收藏参考' else track in TRACKS
MAX_BYTES = 3 * 1024 * 1024


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def fetch(source, etag, modified):
    headers = {'User-Agent': 'RainDesign/1.0 (local RSS reader)', 'Accept-Encoding': 'identity'}
    if etag:
        headers['If-None-Match'] = etag
    if modified:
        headers['If-Modified-Since'] = modified
    request = urllib.request.Request(SOURCES[source].url, headers=headers)
    try:
        with urllib.request.build_opener(NoRedirect()).open(request, timeout=10) as response:
            if response.status != 200:
                raise Problem('来源没有返回完整的订阅数据。', 502)
            raw = response.read(MAX_BYTES + 1)
            validators = [response.headers.get(name, '') for name in ('ETag', 'Last-Modified')]
            return raw, *[value if re.fullmatch(r'[ -~]{1,512}', value) else '' for value in validators]
    except urllib.error.HTTPError as error:
        error.close()
        if error.code == 304 and (etag or modified):
            return None
        raise Problem('订阅源返回 HTTP %s，未跟随跳转或重试。' % error.code, 502)
    except (OSError, http.client.HTTPException, ValueError):
        raise Problem('暂时无法获取订阅，请检查网络或稍后重试。', 502)


def clean_link(value, feed_url):
    url_key(value)
    parts = urlsplit(value)
    host = urlsplit(feed_url).hostname.removeprefix('www.')
    if parts.scheme != 'https' or parts.netloc.lower() not in (host, 'www.' + host):
        raise Problem('仅收录同来源的 HTTPS 原文。')
    if host == 'github.com':
        repo = urlsplit(feed_url).path.split('/commits/')[0]
        if not re.fullmatch(re.escape(repo) + '/commit/[0-9a-f]{40}', parts.path):
            raise Problem('仅接受指定仓库的提交。')
    if host == 'news.ycombinator.com' and (parts.path != '/item' or not re.fullmatch('id=[0-9]+', parts.query)):
        raise Problem('仅接受站内讨论页。')
    query = '&'.join(field for field in parts.query.split('&') if field and not
                     unquote_plus(field.partition('=')[0]).lower().startswith(('utm_', 'fbclid', 'gclid')))
    url = urlunsplit(('https', parts.netloc.lower(), parts.path, query, ''))
    return url, url_key(urlunsplit(('https', host, parts.path, query, '')))


def published(value, atom=False):
    try:
        stamp = datetime.fromisoformat(value.replace('Z', '+00:00')) if atom else parsedate_to_datetime(value)
        return stamp.astimezone(timezone.utc).isoformat() if stamp.tzinfo else ''
    except (TypeError, ValueError, OverflowError):
        return ''


def parse_feed(raw, feed_url):
    if len(raw) > MAX_BYTES:
        raise Problem('订阅文件超过 3 MB，未保存。', 502)
    try:
        xml = raw.decode('utf-8-sig')
        if '<!DOCTYPE' in xml or '<!ENTITY' in xml or '\x00' in xml:
            raise ValueError()
        root = ElementTree.fromstring(xml)
    except (ValueError, ElementTree.ParseError):
        raise Problem('订阅格式异常，未保存本次结果。', 502)
    atom = root.tag == ATOM + 'feed'
    entries = root.findall(ATOM + 'entry') if atom else root.findall('./channel/item')
    if not atom and root.tag != 'rss':
        entries = []
    if not entries or len(entries) > 1000:
        raise Problem('未收到有效的 RSS 或 Atom 列表，或单次超过 1000 条。', 502)
    rows = []
    for entry in entries:
        try:
            if atom:
                title = entry.findtext(ATOM + 'title')
                link = next((node.get('href') for node in entry.findall(ATOM + 'link')
                             if node.get('rel', 'alternate') == 'alternate' and node.get('href')), '')
                stamp = entry.findtext(ATOM + 'published') or entry.findtext(ATOM + 'updated')
            else:
                title = entry.findtext('title')
                link = entry.findtext('comments' if feed_url == SOURCES['showhn'].url else 'link')
                stamp = entry.findtext('pubDate')
            title = ' '.join(unescape(title or '').split())
            title = text_field(title, '标题', 400, True)
            url, key = clean_link((link or '').strip(), feed_url)
        except Problem:
            continue
        rows.append((key, url, title, published(stamp or '', atom)))
    if not rows:
        raise Problem('没有符合来源要求的文章，未更新检查进度。', 502)
    rows.sort(key=lambda row: row[3], reverse=True)
    return rows, len(entries) - len(rows)


class Editorial:
    def __init__(self, database):
        path = Path(database)
        self.path = path.with_name(path.stem + '-editorial.sqlite3')
        self.slot = threading.Lock()
        self.previews = {}

    @contextmanager
    def connection(self):
        with closing(sqlite3.connect(self.path, timeout=5)) as connection, connection:
            connection.row_factory = sqlite3.Row
            connection.executescript('''
                CREATE TABLE IF NOT EXISTS feeds (
                    source TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 1,
                    etag TEXT, modified TEXT, checked TEXT, error TEXT, added INTEGER,
                    duplicates INTEGER, skipped INTEGER
                );
                CREATE TABLE IF NOT EXISTS picks (
                    id INTEGER PRIMARY KEY, canonical TEXT UNIQUE NOT NULL, url TEXT NOT NULL,
                    title TEXT NOT NULL, published TEXT NOT NULL, found TEXT NOT NULL,
                    state TEXT DEFAULT 'pending', revision INTEGER DEFAULT 0,
                    topic TEXT DEFAULT '', note TEXT DEFAULT '', reviewed TEXT
                );
                CREATE TABLE IF NOT EXISTS origins (
                    pick INTEGER NOT NULL, source TEXT NOT NULL, PRIMARY KEY(pick,source)
                );
                CREATE TABLE IF NOT EXISTS pick_guides (
                    pick INTEGER PRIMARY KEY, purpose TEXT NOT NULL, suggested TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS current_issue (
                    id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL,
                    issue_date TEXT NOT NULL, headline TEXT NOT NULL, summary TEXT NOT NULL, entries TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS daily_issues (
                    number INTEGER PRIMARY KEY, issue_date TEXT NOT NULL, revision INTEGER NOT NULL,
                    headline TEXT NOT NULL, summary TEXT NOT NULL, withdrawn TEXT
                );
                CREATE UNIQUE INDEX IF NOT EXISTS daily_date ON daily_issues(issue_date) WHERE withdrawn IS NULL;
                CREATE TABLE IF NOT EXISTS daily_links (
                    issue INTEGER NOT NULL, position INTEGER NOT NULL, pick INTEGER NOT NULL,
                    revision INTEGER NOT NULL, track TEXT NOT NULL, PRIMARY KEY(issue,position)
                );
                CREATE INDEX IF NOT EXISTS daily_pick ON daily_links(pick);
            ''')
            connection.executemany('INSERT OR IGNORE INTO feeds(source,enabled) VALUES (?,?)',
                                   [(key, not spec.limit) for key, spec in SOURCES.items()])
            connection.commit()
            yield connection

    def listing(self, filters):
        source = filters.get('source', '')
        state = filters.get('state', 'pending')
        query = text_field(filters.get('q', ''), '关键词', 100)
        offset = filters.get('offset', '0')
        if (source and source not in SOURCES or state not in ('pending', 'selected', 'skipped')
                or not re.fullmatch('[0-9]{1,8}', offset)):
            raise Problem('筛选条件不正确。')
        with self.connection() as connection:
            connection.execute('BEGIN')
            states = {row['source']: row for row in connection.execute(
                'SELECT source, enabled, checked, error, added, duplicates, skipped FROM feeds')}
            feeds = [dict(states[key], **spec._asdict()) for key, spec in SOURCES.items()]
            where = '''LEFT JOIN pick_guides ON pick_guides.pick=picks.id
                       WHERE (?='' OR EXISTS (SELECT 1 FROM origins WHERE pick=picks.id AND source=?))
                       AND instr(lower(title||' '||url||' '||topic||' '||note||' '||coalesce(purpose,'')),lower(?))>0'''
            args = (source, source, query)
            counts = dict(connection.execute('SELECT state,count(*) FROM picks '+where+' GROUP BY state', args))
            rows = connection.execute('''SELECT id,title,url,published,found,state,revision,topic,note,purpose,suggested,
                       (SELECT group_concat(source) FROM origins WHERE pick=picks.id) AS sources,
                       (SELECT count(*) FROM daily_links link JOIN daily_issues edition ON edition.number=link.issue
                        WHERE link.pick=picks.id AND edition.withdrawn IS NULL) AS featured
                       FROM picks '''+where+''' AND state=?
                       ORDER BY reviewed DESC,found DESC,published DESC,id DESC LIMIT 30 OFFSET ?''',
                                      (*args, state, int(offset)))
            items = [dict(row, sources=row['sources'].split(',')) for row in rows]
            return dict(feeds=feeds, topics=TOPICS, purposes=PURPOSES, counts=counts, items=items)

    @staticmethod
    def add_picks(connection, source, rows, stamp):
        added = 0
        for key, url, title, date in rows:
            result = connection.execute('''INSERT OR IGNORE INTO picks(canonical,url,title,published,found)
                                           VALUES (?,?,?,?,?)''', (key, url, title, date, stamp))
            added += result.rowcount
            connection.execute('INSERT OR IGNORE INTO origins SELECT id,? FROM picks WHERE canonical=?',
                               (source, key))
        return added

    def preview(self, source):
        raw, _, _ = fetch(source, None, None)
        rows, skipped = parse_feed(raw, SOURCES[source].url)
        unique = {}
        for row in rows:
            unique.setdefault(row[0], row)
            if len(unique) == PREVIEW_LIMIT:
                break
        states = {}
        if self.path.is_file():
            with closing(sqlite3.connect(self.path.resolve().as_uri() + '?mode=ro', uri=True)) as connection:
                placeholders = ','.join('?' for key in unique)
                states = dict(connection.execute('SELECT canonical,state FROM picks WHERE canonical IN (' +
                                                 placeholders + ')', tuple(unique)))
        self.previews[source] = (monotonic(), {row[1]: row for row in unique.values()})
        return dict(skipped=skipped, items=[
            dict(url=url, title=title, published=date, state=states.get(key))
            for key, url, title, date in unique.values()])

    def update(self, body):
        if body.get('action') == 'review':
            return self.review(body)
        source = body.get('source')
        if not isinstance(source, str) or source not in SOURCES:
            raise Problem('请选择内置订阅源。')
        if not self.slot.acquire(blocking=False):
            raise Problem('正在检查其他来源，请稍后重试。', 409)
        try:
            if body.get('action') == 'preview':
                return self.preview(source)
            if body.get('action') == 'keep':
                started, choices = self.previews.get(source, (0, {}))
                url = body.get('url')
                if not isinstance(url, str) or url not in choices or monotonic() - started > PREVIEW_SECONDS:
                    raise Problem('试读内容已变化，请重新试读后选择。', 409)
                with self.connection() as connection:
                    connection.execute('BEGIN IMMEDIATE')
                    added = self.add_picks(connection, source, [choices[url]], now())
                    state = connection.execute('SELECT state FROM picks WHERE canonical=?', (choices[url][0],)).fetchone()
                    return dict(added=added, state=state['state'])
            with self.connection() as connection:
                if body.get('action') == 'toggle' and type(body.get('enabled')) is bool:
                    connection.execute('UPDATE feeds SET enabled=? WHERE source=?', (body['enabled'], source))
                    return dict(enabled=body['enabled'])
                if body.get('action') != 'check':
                    raise Problem('不支持该选稿操作。')
                feed = connection.execute('SELECT * FROM feeds WHERE source=?', (source,)).fetchone()
                if not feed['enabled']:
                    raise Problem('此来源已暂停。', 409)
                try:
                    response = fetch(source, feed['etag'], feed['modified'])
                    if response is None:
                        rows, skipped = [], 0
                        etag, modified = feed['etag'], feed['modified']
                    else:
                        raw, etag, modified = response
                        spec = SOURCES[source]
                        rows, skipped = parse_feed(raw, spec.url)
                        if spec.limit:
                            rows = rows[:spec.limit]
                except Problem as error:
                    connection.execute('UPDATE feeds SET error=? WHERE source=?', (str(error), source))
                    connection.commit()
                    raise
                stamp = now()
                connection.execute('BEGIN IMMEDIATE')
                fresh = connection.execute('SELECT checked,enabled FROM feeds WHERE source=?', (source,)).fetchone()
                if not fresh['enabled'] or fresh['checked'] != feed['checked']:
                    raise Problem('来源状态已更新，请刷新后重试。', 409)
                added = self.add_picks(connection, source, rows, stamp)
                duplicates = len(rows) - added
                connection.execute('''UPDATE feeds SET checked=?,etag=?,modified=?,error=NULL,
                                      added=?,duplicates=?,skipped=? WHERE source=?''',
                                   (stamp, etag, modified, added, duplicates, skipped, source))
                return dict(added=added, duplicates=duplicates, skipped=skipped, unchanged=response is None)
        finally:
            self.slot.release()

    def review(self, body):
        state = body.get('state')
        if (state not in ('selected', 'skipped', 'pending') or type(body.get('id')) is not int
                or type(body.get('revision')) is not int or not 0 < body['id'] < 2**63
                or not 0 <= body['revision'] < 2**63):
            raise Problem('请选择有效的候选和审核操作。')
        topic = body.get('topic', '')
        note = text_field(body.get('note', ''), '推荐语', 200, state == 'selected')
        if topic not in TOPICS and (state == 'selected' or topic != ''):
            raise Problem('请为入选内容选择设计类型。')
        purpose = body.get('purpose')
        suggested = body.get('suggested')
        if purpose is not None or suggested is not None:
            if purpose not in PURPOSES or not valid_track(purpose, suggested):
                raise Problem('请核对推荐用途和关联案例。')
        with self.connection() as connection:
            result = connection.execute('''UPDATE picks SET state=?, topic=?, note=?, reviewed=?, revision=revision+1
                                           WHERE id=? AND revision=?''',
                                        (state, topic, note, now(), body['id'], body['revision']))
            if not result.rowcount:
                raise Problem('这条候选已变化，请刷新后重新确认。', 409)
            if purpose is not None:
                connection.execute('''INSERT INTO pick_guides VALUES(?,?,?)
                    ON CONFLICT(pick) DO UPDATE SET purpose=excluded.purpose,suggested=excluded.suggested''',
                                   (body['id'], purpose, suggested))
            withdrawn = connection.execute('''UPDATE daily_issues SET withdrawn=? WHERE withdrawn IS NULL
                    AND number IN (SELECT issue FROM daily_links WHERE pick=?)''', (now(), body['id'])).rowcount
        return dict(state=state, withdrawn=withdrawn)

    def has_daily(self):
        if not self.path.is_file():
            return False
        with closing(sqlite3.connect(self.path.resolve().as_uri() + '?mode=ro', uri=True)) as connection:
            if not connection.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='daily_issues'").fetchone():
                return False
            return bool(connection.execute('SELECT 1 FROM daily_issues WHERE withdrawn IS NULL LIMIT 1').fetchone())

    @staticmethod
    def visible(connection):
        return [dict(row) for row in connection.execute('''SELECT number,issue_date AS date,revision,headline,summary
                  FROM daily_issues WHERE withdrawn IS NULL ORDER BY issue_date DESC''')]

    def daily(self):
        if not self.has_daily():
            return dict(editions=[])
        with closing(sqlite3.connect(self.path.resolve().as_uri() + '?mode=ro', uri=True)) as connection:
            connection.row_factory = sqlite3.Row
            connection.execute('BEGIN')
            editions = []
            guides = {}
            if connection.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='pick_guides'").fetchone():
                guides = dict(connection.execute('''SELECT guide.pick,guide.purpose FROM pick_guides guide
                    JOIN daily_links link ON link.pick=guide.pick JOIN daily_issues edition ON edition.number=link.issue
                    WHERE edition.withdrawn IS NULL'''))
            for issue in self.visible(connection):
                rows = connection.execute('''SELECT link.pick,link.track,pick.title,pick.url,pick.note,pick.topic,
                            (SELECT group_concat(source) FROM origins WHERE pick=link.pick) AS sources
                            FROM daily_links link LEFT JOIN picks pick ON pick.id=link.pick
                                AND pick.revision=link.revision AND pick.state='selected'
                            WHERE link.issue=? ORDER BY link.position''', (issue['number'],)).fetchall()
                if not rows or any(not row['url'] or not row['sources'] or
                                   not valid_track(guides.get(row['pick']), row['track']) for row in rows):
                    continue
                items = []
                for row in rows:
                    item = dict(row, sources=[SOURCES[key][0] for key in row['sources'].split(',')])
                    purpose = guides.get(item.pop('pick'))
                    if purpose:
                        item['purpose'] = purpose
                    items.append(item)
                editions.append(dict(date=issue['date'], headline=issue['headline'], summary=issue['summary'], items=items))
            return dict(editions=editions)

    def feature(self, body):
        with self.connection() as connection:
            connection.execute('BEGIN IMMEDIATE')
            if body.get('action') == 'withdraw':
                number = body.get('number')
                if type(number) is not int or not 0 < number < 2**63:
                    raise Problem('请选择要撤回的本机精选。')
                changed = connection.execute('UPDATE daily_issues SET withdrawn=? WHERE number=? AND withdrawn IS NULL',
                                             (now(), number))
                if not changed.rowcount:
                    raise Problem('本期已撤回，请刷新后核对。', 409)
            elif body.get('action') == 'feature':
                draft = connection.execute('SELECT * FROM current_issue WHERE id=1').fetchone()
                if not draft or type(body.get('revision')) is not int or draft['revision'] != body['revision']:
                    raise Problem('编排已变化，请重新预览。', 409)
                if connection.execute('SELECT 1 FROM daily_issues WHERE issue_date=? AND withdrawn IS NULL',
                                      (draft['issue_date'],)).fetchone():
                    raise Problem('这一天已有本机精选，请先撤回旧版或更换日期。', 409)
                entries = json.loads(draft['entries'])
                if not entries:
                    raise Problem('请先编排本期内容。', 409)
                number = connection.execute('''INSERT INTO daily_issues(issue_date,revision,headline,summary)
                          VALUES(?,?,?,?)''', (draft['issue_date'], draft['revision'], draft['headline'], draft['summary'])).lastrowid
                for position, entry in enumerate(entries):
                    added = connection.execute('''INSERT INTO daily_links SELECT ?,?,id,revision,? FROM picks
                                WHERE id=? AND revision=? AND state='selected' ''',
                                (number, position, entry['track'], entry['id'], entry['revision']))
                    guide = connection.execute('SELECT purpose FROM pick_guides WHERE pick=?', (entry['id'],)).fetchone()
                    if not added.rowcount or not valid_track(guide and guide['purpose'], entry['track']):
                        raise Problem('文章已改稿或退回，请重新编排。', 409)
            else:
                raise Problem('不支持的精选操作。')
            return dict(editions=self.visible(connection))

    def issue(self, body=None):
        with self.connection() as connection:
            connection.execute('BEGIN' if body is None else 'BEGIN IMMEDIATE')
            saved = connection.execute('SELECT * FROM current_issue WHERE id=1').fetchone()
            revision = saved['revision'] if saved else 0
            rows = connection.execute('''SELECT id,revision,title,url,topic,note,published,purpose,suggested,
                         (SELECT group_concat(source) FROM origins WHERE pick=picks.id) AS sources
                         FROM picks LEFT JOIN pick_guides ON pick_guides.pick=picks.id
                         WHERE state='selected' ORDER BY reviewed DESC,id DESC''')
            items = [dict(row, sources=[SOURCES[key][0] for key in row['sources'].split(',')]) for row in rows]
            versions = {row['id']: row['revision'] for row in items}
            if body is None:
                entries = json.loads(saved['entries']) if saved else []
                valid = [entry for entry in entries if versions.get(entry['id']) == entry['revision']]
                return dict(revision=revision, date=saved['issue_date'] if saved else '',
                            headline=saved['headline'] if saved else '', summary=saved['summary'] if saved else '',
                            entries=valid, omitted=len(entries)-len(valid), items=items, editions=self.visible(connection))

            if type(body.get('revision')) is not int or body['revision'] != revision:
                raise Problem('本期已在其他窗口保存，请重新读取后核对。', 409)
            day = text_field(body.get('date'), '编排日期', 10, True)
            try:
                if date.fromisoformat(day).isoformat() != day:
                    raise ValueError()
            except ValueError:
                raise Problem('请填写有效日期，格式为 YYYY-MM-DD。')
            headline = text_field(body.get('headline'), '本期标题', 60, True)
            summary = text_field(body.get('summary', ''), '导语', 180)
            entries = body.get('entries')
            if not isinstance(entries, list) or not entries:
                raise Problem('请先加入至少一条已入选的内容。')
            seen = set()
            purposes = {row['id']: row['purpose'] for row in items}
            for entry in entries:
                if (not isinstance(entry, dict) or set(entry) != {'id', 'revision', 'track'}
                        or type(entry['id']) is not int or type(entry['revision']) is not int
                        or not valid_track(purposes.get(entry['id']), entry['track']) or entry['id'] in seen):
                    raise Problem('请核对案例关联。收藏参考无需案例，同一条内容只能加入一次。')
                if versions.get(entry['id']) != entry['revision']:
                    raise Problem('入选内容有变化，请重新读取后核对。', 409)
                seen.add(entry['id'])
            connection.execute('''INSERT INTO current_issue VALUES(1,?,?,?,?,?)
                ON CONFLICT(id) DO UPDATE SET revision=excluded.revision, issue_date=excluded.issue_date,
                headline=excluded.headline, summary=excluded.summary, entries=excluded.entries''',
                               (revision+1, day, headline, summary, json.dumps(entries)))
            return dict(revision=revision+1)

    def draft(self):
        with self.connection() as connection:
            entries = connection.execute('''SELECT title,url,topic,note,published,purpose,suggested,
                         (SELECT group_concat(source) FROM origins WHERE pick=picks.id) AS sources
                         FROM picks LEFT JOIN pick_guides ON pick_guides.pick=picks.id
                         WHERE state='selected' ORDER BY reviewed DESC,id DESC''')
            items = [dict(row, sources=[SOURCES[key][0] for key in row['sources'].split(',')]) for row in entries]
        return dict(format='raindesign-editorial-v1', visibility='local-draft', exported_at=now(), items=items)
