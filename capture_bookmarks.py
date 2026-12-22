import argparse
import json
import os
import plistlib
import re
import sqlite3
from contextlib import closing
from pathlib import Path
from urllib.parse import unquote

from backups import strict_json
from browser_inbox import BrowserInbox
from library import Problem, validate_resource


MAX_SOURCE_BYTES = 32 * 1024 * 1024
MAX_SOURCE_ROWS = 100000
CHROMIUM_ROOTS = {'Chrome':'Google/Chrome', 'Edge':'Microsoft Edge', 'Brave':'BraveSoftware/Brave-Browser',
                  'Arc':'Arc/User Data', 'Chromium':'Chromium', 'Dia':'Dia/User Data'}


SENSITIVE = re.compile(r'(?:^|[?&#;/])(?:access_token|refresh_token|id_token|token|auth|authorization|password|passwd|session(?:id)?|api[_-]?key|signature|x-amz-signature|code|secret|ticket)=', re.I)


def native_row(title, url, folder, browser, profile, identity=None, added=None, position=None):
    return dict(title=title or url or '未命名书签', url=url or '', description='', tags=[], folder_path=folder,
                bookmark_added_at=str(added) if added is not None else None,
                external=dict(browser=browser, profile=profile, node_id=str(identity) if identity is not None else None,
                              position=position, timestamp_format='浏览器原始值，未转换时区或纪元'))


def tree_rows(document, browser, profile, safari=False):
    rows = []
    if not isinstance(document, dict):
        raise Problem('书签文件不是支持的对象结构。')
    if safari:
        stack = [(document, [], 0)]
    else:
        roots = document.get('roots')
        if not isinstance(roots, dict):
            raise Problem('无法识别 Chromium 书签 roots。')
        stack = [(node, [], index) for index, node in reversed(list(enumerate(roots.values())))]
    visited = 0
    while stack:
        node, folder, position = stack.pop()
        visited += 1
        if visited > 200000 or len(rows) > MAX_SOURCE_ROWS:
            raise Problem('书签节点过多，已停止此来源，不截断。')
        if not isinstance(node, dict):
            raise Problem('书签节点损坏。')
        kind = node.get('WebBookmarkType' if safari else 'type')
        if kind in ('folder', 'WebBookmarkTypeList'):
            title = node.get('Title' if safari else 'name', '')
            if not isinstance(title, str):
                raise Problem('目录名称不是文本。')
            if safari and title in ('com.apple.ReadingList', 'com.apple.Safari.ReadingList'):
                continue
            next_folder = folder + ([title or '未命名目录'] if title or not safari or node is not document else [])
            if len(next_folder) > 64:
                raise Problem('目录超过 64 层；未推测或截断。')
            children = node.get('Children' if safari else 'children', [])
            if not isinstance(children, list):
                raise Problem('目录 children 无效。')
            stack.extend((child, next_folder, index) for index, child in reversed(list(enumerate(children))))
        elif kind in ('url', 'WebBookmarkTypeLeaf'):
            if len(rows) >= MAX_SOURCE_ROWS:
                raise Problem('书签数量超限，未截断。')
            uri = node.get('URIDictionary', {}) if safari else {}
            title = uri.get('title', '') if safari and isinstance(uri, dict) else node.get('name', '')
            rows.append(native_row(title, node.get('URLString' if safari else 'url'), folder, browser, profile,
                                   node.get('WebBookmarkUUID' if safari else 'id'),
                                   node.get('DateAdded' if safari else 'date_added'), position))
        elif safari and kind == 'WebBookmarkTypeProxy':
            continue
        else:
            raise Problem('遇到不支持的书签节点类型，已停止此来源。')
    return rows


def firefox_rows(path, profile):
    with closing(sqlite3.connect(path.as_uri() + '?mode=ro', uri=True, timeout=2)) as connection:
        connection.execute('PRAGMA query_only=ON')
        connection.execute('BEGIN')
        nodes = connection.execute('SELECT id, type, parent, position, title, dateAdded, guid FROM moz_bookmarks LIMIT 100001').fetchall()
        if len(nodes) > MAX_SOURCE_ROWS:
            raise Problem('Firefox 书签节点超过上限，未截断。')
        urls = dict(connection.execute('SELECT b.id, p.url FROM moz_bookmarks b JOIN moz_places p ON b.fk=p.id WHERE b.type=1 LIMIT 100001').fetchall())
    by_id = {node[0]:node for node in nodes}
    tags_root = next((node[0] for node in nodes if node[6] == 'tags________'), None)
    tag_folders = {node[0]:node[4] for node in nodes if node[1] == 2 and node[2] == tags_root}
    tags = {}
    for node in nodes:
        if node[1] == 1 and node[2] in tag_folders and node[0] in urls:
            tags.setdefault(urls[node[0]], []).append(tag_folders[node[2]])
    rows = []
    for identity, kind, parent, position, title, added, guid in nodes:
        if kind != 1 or parent in tag_folders:
            continue
        folder, seen = [], set()
        current = parent
        while current:
            if current not in by_id or current in seen or len(folder) > 64:
                raise Problem('Firefox 目录缺失、循环或过深，未推测。')
            seen.add(current)
            ancestor = by_id[current]
            if ancestor[6] != 'root________':
                folder.append(ancestor[4] or {'toolbar_____':'书签工具栏', 'menu________':'书签菜单', 'unfiled_____':'其他书签', 'mobile______':'移动书签'}.get(ancestor[6], '未命名目录'))
            current = ancestor[2]
        row = native_row(title, urls.get(identity), list(reversed(folder)), 'Firefox', profile, guid, added, position)
        row['tags'] = list(dict.fromkeys(tags.get(urls.get(identity), [])))
        rows.append(row)
    return rows


def discover(home, only_browser=None):
    base = home / 'Library/Application Support'
    sources = []
    for browser, relative in CHROMIUM_ROOTS.items():
        if only_browser and browser != only_browser:
            continue
        root = base / relative
        if root.is_symlink():
            continue
        if root.is_dir():
            for profile in sorted(root.iterdir()):
                if (profile.name == 'Default' or profile.name.startswith('Profile ')) and profile.is_dir() and not profile.is_symlink():
                    path = profile / 'Bookmarks'
                    if path.is_file():
                        sources.append((browser, profile.name, path, 'chromium'))
    root = base / 'Firefox/Profiles'
    if only_browser in (None, 'Firefox') and root.is_dir() and not root.is_symlink():
        for profile in sorted(root.iterdir()):
            path = profile / 'places.sqlite'
            if profile.is_dir() and not profile.is_symlink() and path.is_file():
                sources.append(('Firefox', profile.name, path, 'firefox'))
    path = home / 'Library/Safari/Bookmarks.plist'
    if only_browser in (None, 'Safari') and path.is_file():
        sources.append(('Safari', 'Default', path, 'safari'))
    return sources


def prepare_rows(rows, source):
    accepted, skipped = [], {}
    for row in rows:
        try:
            title = row.get('title')
            if isinstance(title, str) and len(title) > 300:
                row = dict(row, title=title[:299].rstrip() + '…',
                           external=dict(row['external'], original_title=title))
            validate_resource(dict(row, source=source))
            if SENSITIVE.search(unquote(row['url'])):
                raise Problem('疑似敏感参数')
            encoded = json.dumps(row, ensure_ascii=False, allow_nan=False).encode()
            if len(encoded) > 80000:
                raise Problem('条目过大')
            accepted.append(row)
        except (ValueError, TypeError, Problem) as error:
            reason = str(error) if isinstance(error, Problem) else '字段编码或类型异常'
            skipped[reason] = skipped.get(reason, 0) + 1
    return accepted, skipped


def capture(home, inbox, only_browser=None):
    sources, results = [], []
    for browser, profile, path, kind in discover(home, only_browser):
        try:
            if path.resolve() != path.absolute():
                raise Problem('不通过符号链接读取书签。')
            before = path.stat()
            if before.st_size > MAX_SOURCE_BYTES:
                raise Problem('书签来源超过 32 MiB，未读取。')
            if kind == 'firefox':
                rows = firefox_rows(path.resolve(), profile)
            else:
                with path.open('rb') as stream:
                    content = stream.read(MAX_SOURCE_BYTES + 1)
                if len(content) > MAX_SOURCE_BYTES:
                    raise Problem('读取时文件增长并超过限制，已停止。')
                document = plistlib.loads(content) if kind == 'safari' else strict_json(content)
                rows = tree_rows(document, browser, profile, kind == 'safari')
            after = path.stat()
            if (before.st_mtime_ns, before.st_size) != (after.st_mtime_ns, after.st_size):
                raise Problem('读取期间文件发生变化；请稍后重试，没有强制关闭浏览器。')
            source = browser + ' · ' + profile
            accepted, skipped = prepare_rows(rows, source)
            sources.append(dict(browser=browser, profile=profile, source=source, filename=path.name, rows=accepted))
            results.append(dict(browser=browser, profile=profile, status='captured', count=len(accepted),
                                examined=len(rows), skipped=skipped))
        except (OSError, ValueError, TypeError, OverflowError, sqlite3.Error, Problem, RecursionError, plistlib.InvalidFileException) as error:
            results.append(dict(browser=browser, profile=profile, status='unavailable',
                                error=str(error) if isinstance(error, Problem) else type(error).__name__ + '：无法只读获取；未尝试其他权限路径。'))
    return inbox.store_capture(sources, results)


def main():
    parser = argparse.ArgumentParser(description='仅在获得授权后运行：读取本机书签，暂存待审，不导入资源库。')
    parser.add_argument('--db', type=Path, default=Path(__file__).resolve().parent / 'data/library.sqlite3')
    parser.add_argument('--authorized', action='store_true', help='确认已获得读取本机浏览器书签的授权')
    parser.add_argument('--browser', choices=[*CHROMIUM_ROOTS, 'Safari', 'Firefox'], help='仅读取指定浏览器的书签')
    arguments = parser.parse_args()
    if not arguments.authorized:
        parser.error('必须先获得授权，再显式传入 --authorized；不会自动读取浏览器。')
    os.umask(0o077)
    result = capture(Path.home(), BrowserInbox(arguments.db), arguments.browser)
    for item in result['results']:
        item.pop('profile', None)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == '__main__':
    main()
