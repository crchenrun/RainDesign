import argparse
import hashlib
import io
import json
import re
import zipfile
from pathlib import Path

from server import STATIC
from showcase_preview import preview


ROOT = Path(__file__).resolve().parent
PAGES = {
    'index': 'discover', 'discover': 'discover', 'ai': 'discover', 'prompts': 'discover',
    'resources': 'resources', 'skills': 'skills', 'insights': 'insights',
    'motion': 'motion', 'learn': 'learn', 'practice': 'practice',
}
PANELS = {
    'assign': 'lab', 'search': 'project', 'enroll': 'enrollment',
    'visual': 'visual', 'revision': 'revision',
}
ASSETS = """
favicon.svg boardui.css boardui.js boardui-controls.js navigation.css navigation.js
gallery.css styles.css visuals.css visual-common.js discover.css discover.js
page-studies.css page-studies.js visual-studies.js dashboard.css dashboard.js
garden.css garden.js motion.css motion.js motion-library.js prompt-library.js
insights.css insights.js practice-path.js guide.js guide.css lesson-guide.js
catalog.js catalog.css learn.js learn.css practice.js practice.css toolkit.js toolkit.css
practice/assignment.js practice/search.js practice/search.css practice/enrollment.js
practice/enrollment.css practice/visual.js practice/visual.css practice/revision.js
practice/revision.css practice/judgment.js practice/judgment.css example-skill.md
""".split()
ILLUSTRATIONS = ('landing', 'pricing', 'mobile', 'dashboard', 'portfolio', 'login', 'event', 'article')
HEAD = """<meta name="robots" content="noindex,nofollow,noarchive">
  <meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'">
  <link rel="stylesheet" id="react-aria-pressable-style" href="/boardui.css">
  <script type="module" src="/boardui.js"></script>
</head>"""
SENSITIVE = re.compile(r'/Users/|/home/[^/]+/|-----BEGIN [^-\n]*PRIVATE KEY|'
                       r'gh[pousr]_[A-Za-z0-9]{30,}|sk-[a-zA-Z0-9_-]{32,}|'
                       r'AKIA[A-Z0-9]{16}|\.sqlite3\b|data/library\.')


def source(name):
    path = ROOT / name
    if path.resolve() != path or path.parts[len(ROOT.parts)] not in ('static', 'teaching'):
        raise ValueError('Unexpected source path')
    return path.read_text(encoding='utf-8')


def page_html(template):
    body = source(STATIC['/' + template][0])
    body = body.replace('<html lang="zh-CN"', '<html data-showcase lang="zh-CN"', 1)
    body = body.replace('</head>', HEAD, 1)
    body = re.sub(r'<a href="/student\.zip"[^>]*>[^<]*</a>', '', body)
    body = body.replace('仅本机可见', '浏览器内练习')
    body = body.replace('href="/?collection=library"', 'href="/resources#all"')
    body = body.replace('href="/tasks">去收藏里找参考', 'href="/discover?issue=all">去看设计灵感')
    if template == 'practice':
        panels = ''.join(f'<template data-case="{key}">{source("teaching/" + panel + ".html")}</template>'
                         for key, panel in PANELS.items())
        body = body.replace('__PRACTICE_PANEL__', panels)
    if '<html data-showcase' not in body or '/boardui.js' not in body or 'local-editions' in body:
        raise ValueError('Unexpected page template: ' + template)
    return body


def build():
    names = ASSETS + [f'prompt-examples/{art}.svg' for art in ILLUSTRATIONS]
    files = {name: source(STATIC['/' + name][0]) for name in names}
    files['lessons.json'] = source('teaching/student/AI-design.json')
    json.loads(files['lessons.json'])
    for name, template in PAGES.items():
        files[name + '.html'] = page_html(template)
    files['404.html'] = ('<!doctype html><html lang="zh-CN"><meta charset="utf-8">'
                         '<title>找不到页面 · RainDesign</title><h1>找不到这个页面</h1>'
                         '<a href="/">回到每日精选</a></html>')
    archive = io.BytesIO()
    with zipfile.ZipFile(archive, 'w') as package:
        for name, body in sorted(files.items()):
            body = body.replace('/api/lessons', '/lessons.json')
            if SENSITIVE.search(body):
                raise ValueError('Review required for ' + name)
            if name.endswith('.html'):
                for target in re.findall(r'(?:href|src)="(/[^"#?]*)', body):
                    if target[1:] not in files and target[1:] not in PAGES and target != '/':
                        raise ValueError(f'Unknown link in {name}: {target}')
            package.writestr(zipfile.ZipInfo(name), body.encode(), compress_type=zipfile.ZIP_DEFLATED)
    return archive.getvalue()


def cloud_shell_package(data):
    bundle = io.BytesIO()
    with zipfile.ZipFile(bundle, 'w') as app:
        app.writestr(zipfile.ZipInfo('__main__.py'), (ROOT / 'showcase_preview.py').read_bytes())
        app.writestr(zipfile.ZipInfo('site.zip'), data)
    return bundle.getvalue()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--cloud-shell', type=Path)
    options = parser.parse_args()
    data = build()
    if options.cloud_shell:
        with options.cloud_shell.open('xb') as output:
            output.write(cloud_shell_package(data))
    if options.output:
        with options.output.open('xb') as output:
            output.write(data)
        if options.output.read_bytes() != data:
            raise ValueError('Output differs from the verified build')
    print('SHA256', hashlib.sha256(data).hexdigest(), flush=True)
    if options.port is not None:
        preview(data, options.port)
