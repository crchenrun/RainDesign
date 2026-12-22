import argparse
import hashlib
import html
import json
import os
import re
from collections import Counter, defaultdict
from contextlib import closing
from pathlib import Path
from urllib.parse import unquote_plus, urlsplit, urlunsplit

from backups import Backups, canonical
from design_topics import SITES, matches
from library import COVERS, Library, Problem, now, url_key, validate_resource


SOURCE = 'X 收藏'
POST = 'X 原帖'
LINK = 'X 外链'
FOLDER = ['0-信息输入', 'x-bookmarks']
URL = re.compile(r"""https?://[^\s<>"“”‘’【】\[\]，。；！？、：（）…\x60\u4e00-\u9fff]+""", re.I)
PRIVATE = re.compile(r'token|passw|signature|api[_-]?key|secret|session|ticket|^(__cf_chl_.*|auth|key|code|email|sid|pwd|share_code|sk|prompt|sig)$', re.I)
STATUS = re.compile(r'https?://(?:www\.)?(?:x|twitter)\.com/\w+/status/(\d+)/?(?:[?#].*)?$', re.I)
TRIM = ' \t>*#•—–-|:：→↳·🔗👇'
THEMES = {
    '界面与网页': ('界面与灵感', '界面案例'), '灵感与作品': ('界面与灵感', '灵感导航'),
    '设计系统': ('设计系统', '组件与模式'), '体验研究': ('体验与研究', '研究与测试'),
    '设计工具': ('设计工具与动效', '设计软件与插件'), '动效交互': ('设计工具与动效', '动效与视频'),
    '三维与渲染': ('设计工具与动效', '三维与渲染'), 'AI 创作': ('AI 工具与创作', '图像生成'),
    '模板与样机': ('视觉素材', '模板与样机'), '字体排版': ('视觉素材', '字体与排版'),
    '图标插画': ('视觉素材', '图标与插画'), '色彩搭配': ('视觉素材', '配色'),
    '品牌平面': ('视觉素材', '品牌与平面'), '摄影图库': ('视觉素材', '图片与摄影'),
}
RULES = [
    ('设计系统', '组件与模式', r'组件库|设计系统|设计规范|design system|ui kit|ui component|component librar|shadcn|tailwind|magicui|aceternity|designmd|design\.md|ui librar'),
    ('AI 工具与创作', '提示词与风格', r'提示词|提示語|\bprompts?\b|promptsref'),
    ('AI 工具与创作', '视频与动效', r'AI\s*视频|文生视频|图生视频|AI video|seedance|可灵|海螺视频|kling ai|veo\s*\d'),
    ('AI 工具与创作', '图像生成', r'生图|AI\s*(绘画|画图|图片)|imagegen|gpt[- ]image|nano[- ]?banana|midjourney|comfyui|文生图|create (an? )?image|generate (an? )?image|图像创作|即梦'),
    ('AI 工具与创作', '智能体与技能', r'\b(?:agents?|agentic|skills?|MCP|claude[- ]code|codex|openclaw|grokbot)\b|智能体|工作流|自动化|workflow'),
    ('界面与灵感', '网站与落地页', r'落地页|网页设计|网站设计|官网设计|web design|landing page|websites?|hero section|landdding|footer\.design|cta\.gallery|navbar\.gallery'),
    ('界面与灵感', '移动端', r'mobile (ui|app)|ios (ui|app)|app design|移动端|小程序设计'),
    ('界面与灵感', '作品与团队', r'portfolio|作品集'),
    ('B 端与竞品', 'B 端设计资料', r'B\s*端|SaaS|仪表盘|dashboard'),
    ('体验与研究', '产品方法', r'产品经理|产品思维|产品方法|用户需求|产品设计师|product management'),
    ('设计工具与动效', '动效与视频', r'交互设计|动效|animation|interactions?|shadertoy|进度条|microinteraction'),
    ('视觉素材', '品牌与平面', r'rebrand\.gallery|品牌设计|视觉识别'),
    ('视觉素材', '模板与样机', r'backgrounds\.supply|deck\.gallery|presentation tools|背景素材'),
    ('视觉素材', '图片与摄影', r'写真|镜头|拍摄|构图|人像|portrait|photograph|cinematic'),
    ('设计工具与动效', '设计软件与插件', r'figma|framer|webflow|photoshop|sketch plugin'),
    ('办公与效率', '文档与协作', r'obsidian|notion|知识库|笔记软件|飞书'),
]
FALLBACK = [
    ('界面与灵感', '界面案例', r'设计|界面|灵感|个人主页|网页|个人网站|审美|supahero\.io|iandaily\.xyz|\b(?:design(?:ers?|s|ing)?|ui|ux|inspo)\b'),
    ('AI 工具与创作', '模型与开发', r'大模型|人工智能|(?<![a-z])ai(?![a-z])|claude|gemini|chatgpt|deepseek|\b(?:llm|gpt|grok)\b|vibe coding'),
    ('开发与技术', '前端开发', r'前端|\b(?:css|html|react|javascript|typescript|vue)\b'),
    ('开发与技术', '开源项目', r'github|开源|open.source'),
    ('开发与技术', '开发文档', r'编程|代码|开发|\b(?:API|python|coding|swift|code|devtools)\b'),
    ('办公与效率', '运营与推广', r'营销|流量|公众号|自媒体|小红书|视频号|涨粉|运营|marketing|\bseo\b'),
    ('办公与效率', '桌面软件', r'macos|windows|效率工具|mac软件|\bmac apps?\b|macapp\.supply'),
    ('办公与效率', '文件与云盘', r'网盘|云盘|转存|\bpan\.'),
    ('个人与日常', '影视与漫画', r'影视|追剧|漫画|电影|电视剧|纪录片'),
    ('学习与阅读', '课程与教程', r'tutorial|course|教程|教学|学习|课程|入门'),
    ('学习与阅读', '书籍与图书馆', r'读书|书籍|电子书|书单|本书|books?|gutenberg\.org'),
    ('学习与阅读', '博客与专栏', r'博客|专栏|blog|文章|写作|substack|medium\.com'),
]


def classify(text, domain=''):
    if domain in ('60fps.design', 'motionin.design', 'motionsites.ai', 'scrolltide.co'):
        return THEMES['动效交互']
    if domain in SITES:
        return THEMES[SITES[domain]]
    for category, topic, pattern in RULES:
        if re.search(pattern, text, re.I):
            return category, topic
    design = matches(text)
    if design:
        return THEMES[design[0][0]]
    for category, topic, pattern in FALLBACK:
        if re.search(pattern, text, re.I):
            return category, topic
    return '待辨认', '线索不足'


def clip(value, limit):
    return value if len(value) <= limit else value[:limit-1].rstrip() + '…'


def clean_url(raw, stats):
    value = raw.rstrip(".,:;!?*'|")
    while value.endswith(')') and value.count(')') > value.count('('):
        value = value[:-1]
    try:
        url_key(value)
        parts = urlsplit(value)
    except Problem:
        stats['invalid'] += 1
        return
    host = parts.hostname.lower()
    if re.search(r'(^|\.)(?:twitter\.com|x\.com|twimg\.com|t\.co)$', host):
        return
    if (not re.fullmatch(r'(?:[a-z0-9-]+\.)+[a-z]{2,}', host) or host == 'com.apple.quarantine' or
            host.endswith(('.local', '.internal', '.localhost', '.example', '.invalid', '.test')) or
            re.search(r'\.(?:jpg|jpeg|gif|png|webp|mp4|webm|mov|m3u8)$', parts.path, re.I)):
        stats['excluded'] += 1
        return
    params = parts.query.split('&')
    if any(PRIVATE.search(unquote_plus(pair.partition('=')[0])) for pair in params + parts.fragment.split('&')):
        stats['private'] += 1
        return
    query = '&'.join(pair for pair in params if not pair.lower().startswith('utm_'))
    return urlunsplit(parts._replace(query=query))


def key(url):
    status = STATUS.fullmatch(url)
    if status:
        return 'status', status[1]
    parts = urlsplit(url)
    path = parts.path or '/'
    if parts.hostname == 'github.com' and re.fullmatch('/[^/]+/[^/]+/?', path):
        path = path.rstrip('/').lower()
    scheme = '' if path == '/' or parts.hostname == 'github.com' else parts.scheme
    return scheme, parts.netloc.lower(), path, parts.query, parts.fragment


def note(path, stats, fingerprint):
    raw = path.read_bytes()
    fingerprint.update(canonical([path.name, hashlib.sha256(raw).hexdigest()]))
    head, body = raw.decode('utf-8-sig').replace('\r\n', '\n').split('\n---\n', 1)
    fields = {name: value.strip('"') for name, value in re.findall(r'^(\w+): (.*)$', head, re.M)}
    status = STATUS.fullmatch(fields['url'])
    if not status or status[1] != fields['id']:
        raise ValueError('帖子 ID 与网址不一致，未写入')
    lines, links = [], {}
    for line in html.unescape(body).splitlines():
        stripped = line.lstrip('> ')
        if stripped.startswith(('# Tweet by ', '## Linked article', '[View on X]', '[Read full article]', '![](', '[![](', '[▶ Video]')):
            continue
        if stripped == '## Quoted tweet':
            lines.append('引用内容')
            continue
        stripped = re.sub(r'(?<=\w)(?:—+|｜|に(?=\s))', ' ', stripped) if URL.search(stripped) else stripped
        caption = URL.sub(' ', stripped).replace('()', '').replace('**', '').strip(TRIM)
        caption = re.sub(r'^\s*\d{1,3}(?:[.)、:\-](?!\d)|\s|$)\s*', '', caption) if URL.search(stripped) else caption
        caption = re.sub(r'\s+', ' ', caption).strip(TRIM)
        caption = re.sub(r'(?i)(?:提取码|访问密码|密[码钥]|passw[o]rd|api[_ -]?key|access[_ -]?token)\s*[:：=]?\s*\S+', '[已隐藏]', caption)
        caption = re.sub(r'\bsk-[a-zA-Z0-9_-]{15,}', '[已隐藏]', caption)
        if caption:
            lines.append(caption)
        for found in URL.finditer(stripped):
            if stripped[found.end():].startswith('…') or found[0].endswith('...'):
                stats['truncated'] += 1
                continue
            url = clean_url(found[0], stats)
            if url:
                links[url] = caption
    text = '\n'.join(lines)
    media = []
    if '[▶ Video]' in body:
        media.append('含视频')
    if '![](https://pbs.twimg.com/media/' in body:
        media.append('含图片')
    if re.fullmatch(r'https?://x\.com/i/article/\d+', fields.get('article_url', '')):
        media.append('X 长文')
    return dict(fields=fields, text=text, links=links, media=media, filename=path.name)


def collect(directory):
    stats, groups, fingerprint = Counter(), defaultdict(list), hashlib.sha256()
    for path in sorted(directory.glob('*.md')):
        if path.is_symlink() or not path.is_file():
            raise ValueError('仅支持普通 Markdown 文件')
        item = note(path, stats, fingerprint)
        groups[item['fields']['id']].append(item)
        stats['files'] += 1
    if not groups:
        raise ValueError('目录中没有 X 书签')
    posts, links = {}, defaultdict(dict)
    for identity, copies in groups.items():
        best = max(copies, key=lambda item: (len(item['text']), item['fields']['scraped_date']))
        posts[identity] = dict(best, files=[item['filename'] for item in copies],
                               links={url: caption for item in copies for url, caption in item['links'].items()})
        for item in copies:
            for url, caption in item['links'].items():
                links[key(url)][identity, url] = caption
    stats.update(posts=len(posts), links=len(links), duplicate_files=stats['files']-len(posts))
    return posts, links, stats, 'x-bookmarks-' + fingerprint.hexdigest()


def make_link(group, posts):
    url = max((url for identity, url in group), key=lambda value: value.startswith('https://'))
    parts = urlsplit(url)
    domain = parts.hostname.removeprefix('www.')
    name = domain if parts.path in ('', '/') else domain + parts.path.rstrip('/')
    github = domain == 'github.com'
    if github:
        name = parts.path.strip('/') or domain
    references = sorted({identity for identity, address in group}, reverse=True)
    caption = max(group.values(), key=lambda value: (bool(re.search('[一-龥]', value)), min(len(value), 65)))
    if not caption or len(caption) < 4:
        caption = posts[references[0]]['text'].split('\n')[0]
    category, topic = classify(name + ' ' + caption[:160], domain)
    if category == '待辨认':
        context = [posts[identity]['text'][:320] for identity in references if len(posts[identity]['links']) == 1]
        if context:
            category, topic = classify(context[0])
    if github and category == '待辨认':
        category, topic = '开发与技术', '开源项目'
    tags = [topic, SOURCE, LINK] + (['GitHub'] if github else [])
    metadata = dict(post_ids=references)
    summary = '来自 %d 条 X 收藏' % len(references)
    if caption:
        summary += ' · ' + clip(caption, 180)
    return dict(title=clip(name, 105), url=url, description=summary, tags=tags), (category, topic), metadata


def make_post(post, resources):
    fields, text = post['fields'], post['text']
    metadata = dict(post_id=fields['id'], username=fields['username'], published=fields['published'],
                    scraped_date=fields['scraped_date'], files=post['files'], resource_ids=resources)
    if 'X 长文' in post['media']:
        metadata['article_url'] = fields['article_url']
    lines = [line for line in text.splitlines() if line != '引用内容']
    title = next((line for line in lines if len(line) >= 5), '') or ' · '.join(post['media']) or 'X 收藏'
    category, topic = classify(text[:480])
    if category == '待辨认' and resources:
        category, topic = '学习与阅读', '资源清单'
    if category == '待辨认' and 'X 长文' in post['media']:
        category, topic = '学习与阅读', '博客与专栏'
    tags = [topic, SOURCE, POST] + post['media']
    if resources:
        tags.append('含外链')
    author = fields['author'] + ' ' + fields['username']
    summary = author + ' · ' + fields['published'] + '\n' + clip(text, 1500)
    return dict(title=clip(title, 100) + ' · ' + fields['username'], url=fields['url'],
                description=summary, tags=tags), (category, topic), metadata


def related_ids(library, resource_id):
    related = {}
    with closing(library.connect()) as connection:
        for (value,) in connection.execute('SELECT receipt FROM imports WHERE token GLOB ?', ('x-bookmarks-*',)):
            receipt = json.loads(value)
            posts = receipt.get('post_map', {})
            refs = receipt.get('references', {})
            if not isinstance(posts, dict) or not isinstance(refs, dict):
                continue
            for identity, links in refs.items():
                post = posts.get(identity)
                if not isinstance(links, list) or not isinstance(post, str):
                    continue
                if resource_id == post:
                    related.update(dict.fromkeys(link for link in links if isinstance(link, str)))
                elif resource_id in links:
                    related[post] = None
    return list(related)


def organize(library, scan, commit=False):
    posts, links, stats, token = scan
    backups = Backups(library)
    with closing(library.connect()) as connection, connection:
        connection.execute('BEGIN IMMEDIATE' if commit else 'BEGIN')
        before = backups.snapshot(connection)
        if any(entry['token'] == token for entry in before['imports']):
            return dict(stats=stats, replayed=True, total=len(before['resources']))
        existing = {}
        for item in before['resources']:
            address = key(item['url'])
            if address not in existing or item['url'].startswith('https://'):
                existing[address] = item
        added, linked, categories = [], [], Counter()
        refs = defaultdict(list)
        records = []
        timestamp = now()

        def include(candidate):
            row, (category, topic), metadata = candidate
            original = existing.get(key(row['url']))
            if original:
                linked.append(original['id'])
                extra = [tag for tag in row['tags'][1:3] if tag not in original['tags']]
                if extra:
                    updated = dict(original, tags=original['tags'] + extra,
                                   updated_at=timestamp, revision=original['revision'] + 1)
                    validate_resource(updated)
                    records.append(updated)
                return original['id']
            categories[category] += 1
            resource = validate_resource(dict(row, source=SOURCE, category=category,
                                              folder_path=[category, topic], cover=COVERS[len(added) % len(COVERS)]))
            provenance = dict(kind='x_bookmarks', source=SOURCE, folder_path=FOLDER, batch_id=token,
                              url=row['url'], imported_at=timestamp, **metadata)
            if commit:
                identity = library.insert(resource, connection, provenance)['id']
            else:
                identity = hashlib.sha256(row['url'].encode()).hexdigest()[:32]
            added.append(identity)
            return identity

        link_ids = {address: include(make_link(group, posts)) for address, group in links.items()}
        post_map = {}
        for post_id in sorted(posts, key=int):
            refs[post_id] = list(dict.fromkeys(link_ids[key(url)] for url in posts[post_id]['links']))
            post_map[post_id] = include(make_post(posts[post_id], refs[post_id]))
        total = len(before['resources']) + len(added)
        result = dict(stats=stats, new=len(added), linked=len(linked), tagged=len(records),
                      total=total, categories=categories, replayed=False)
        if not commit:
            return result
        for record in records:
            connection.execute('UPDATE resources SET document=? WHERE id=?',
                               (json.dumps(record, ensure_ascii=False), record['id']))
        receipt = dict(batch_id=token, imported=len(added), resource_ids=added, linked=linked,
                       post_map=post_map, references=refs, stats=stats, committed_at=now())
        connection.execute('INSERT INTO imports VALUES (?,?,?)', (token, '[]', canonical(receipt).decode()))
        after = backups.snapshot(connection)
        rows = {row['id']: row for row in after['resources']}
        if (len(rows) != total or len(set(added + linked)) != len(posts) + len(links)
                or any(SOURCE not in rows[identity]['tags'] for identity in added + linked)
                or connection.execute('PRAGMA integrity_check').fetchall() != [('ok',)]):
            raise Problem('导入数量、标签或数据库完整性校验失败，已回滚。')
        for label, payload in [('before', before), ('after', after)]:
            backup = backups.store(payload, label + '-x-bookmarks')
            if backups.read(backup['id'])['payload'] != payload:
                raise Problem('备份回读不一致，已回滚。')
            result[label] = backup['id']
        return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='整理 RainD x-bookmarks，默认只预览')
    parser.add_argument('directory', type=Path)
    parser.add_argument('--db', type=Path, default=Path(__file__).parent / 'data/library.sqlite3')
    parser.add_argument('--commit', action='store_true')
    args = parser.parse_args()
    os.umask(0o077)
    if not args.db.is_file() or args.db.is_symlink() or args.directory.is_symlink():
        parser.error('请提供现有资源库和本机书签目录')
    print(json.dumps(organize(Library(args.db), collect(args.directory), args.commit), ensure_ascii=False, indent=2))
