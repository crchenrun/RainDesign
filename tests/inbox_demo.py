import os
import tempfile
from pathlib import Path

from browser_inbox import BrowserInbox
from capture_bookmarks import native_row
from library import Library
from server import LocalServer


def run(batch=False, directions=False):
    os.umask(0o077)
    with tempfile.TemporaryDirectory() as folder:
        database = Library(Path(folder) / 'demo.sqlite3')
        database.seed_demo()
        sources = []
        for browser, sites in [
            ('Chrome', ['figma.com', 'mobbin.com', 'fonts.google.com', 'www.w3.org/WAI', 'awwwards.com',
                        'example.org/mixed', 'motion.dev', 'example.net']),
            ('Safari', ['mobbin.com', 'material.io', 'nngroup.com', 'lottiefiles.com',
                        'canva.com', 'pinterest.com', 'example.org']),
        ]:
            if directions:
                sites += ['mobbin.com/demo', 'example.org/mobile']
            if batch:
                sites = (['www.w3.org/WAI', 'www.w3.org/standards', 'www.w3.org/WAI/#intro']
                         + ['example.org/design-' + str(index) for index in range(55)]
                         if browser == 'Chrome' else ['www.w3.org/WAI'])
            rows = [native_row('公开参考 · ' + site, 'https://' + site + '/',
                               ['收藏栏', '设计参考'] if 'example' not in site else ['读书'], browser, 'Default')
                    for site in sites]
            if browser == 'Chrome' and not batch:
                rows[sites.index('example.org/mixed')]['folder_path'] = ['收藏栏', 'UI / UX']
            if directions:
                rows[-1]['folder_path'] = ['收藏栏', '移动端']
            sources.append(dict(browser=browser, profile='Default', source=browser + ' · Default',
                                filename='Bookmarks', rows=rows))
        BrowserInbox(database.database).store_capture(sources, [])
        with LocalServer(8486 if batch else 8484, database) as server:
            server.daemon_threads = False
            print('Synthetic inbox on http://127.0.0.1:' + str(server.server_port), flush=True)
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                pass


if __name__ == '__main__':
    import sys
    run('--batch' in sys.argv, '--directions' in sys.argv)
