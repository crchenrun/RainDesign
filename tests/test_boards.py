import base64
import io
import json
import sqlite3
import tempfile
import threading
import unittest
import zipfile
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from boards import Boards
from covers import Covers
from library import Library, Problem
from server import LocalServer
from visuals import gallery, update_labels


class BoardTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name)
        self.library = Library(self.path / 'test.sqlite3')
        self.covers = Covers(self.library.database, self.path)
        self.boards = Boards(self.library, self.covers)
        self.jpeg = bytes.fromhex('ffd8ffc0000b0801b802d001011100ffda00ffd9')
        self.url = 'https://example.org/design?part=1'
        self.library.save(dict(url=self.url, title='设计参考', source='不应导出的来源'))
        self.first = self.add(self.url)
        self.second = self.add('https://example.org/unlisted')
        self.rows = [dict(key=self.first, note='首屏'), dict(key=self.second, note='未入库观察')]

    def add(self, url, previous=None):
        self.covers.update(dict(kind='page', url=url, previous=previous,
                                jpeg=base64.b64encode(self.jpeg).decode()))
        return self.covers.index()['manual'][url]

    def create(self, name='研究', items=None):
        return self.boards.save(dict(name=name, action='create', goal='设计目标', notes='草稿',
                                     items=self.rows if items is None else items))

    def test_no_creation_on_read_and_symlink(self):
        self.assertEqual(self.boards.index(), dict(boards=[]))
        self.assertFalse(self.boards.path.exists())
        self.boards.path.symlink_to(self.library.database)
        for operation in (self.boards.index, self.create):
            with self.assertRaisesRegex(Problem, '符号链接'):
                operation()

    def test_edit_order_restart_and_isolation(self):
        project = self.create()
        other = self.create('第二个')
        self.boards.save(dict(project, action='edit', name='改名', items=self.rows[::-1],
                              goal='新目标', notes='新思路'))
        library = Library(self.library.database)
        reopened = Boards(library, Covers(library.database, self.path))
        record = reopened.get(project['id'])
        self.assertEqual((record['name'], record['goal'], record['notes']), ('改名', '新目标', '新思路'))
        self.assertEqual([row['note'] for row in record['items']], ['未入库观察', '首屏'])
        self.assertEqual(reopened.get(other['id'])['notes'], '草稿')
        self.assertEqual(len(library.all()), 1)

    def test_conflict_and_rollback(self):
        project = self.create(items=self.rows[:1])
        with self.assertRaises(Problem):
            self.boards.save(dict(project, action='append', items=[self.rows[1], dict(key='unknown')]))
        self.assertEqual(self.boards.index()['boards'][0]['keys'], [self.first])
        with self.assertRaises(Problem):
            self.create()
        with self.assertRaises(Problem):
            self.boards.save(dict(project, action='delete'))
        changed = self.boards.save(dict(project, action='append', items=[dict(key=self.first, note='覆盖？'), self.rows[1]]))
        self.assertEqual(changed['added'], 1)
        self.assertEqual(self.boards.get(project['id'])['items'][0]['note'], '首屏')
        for action in ('delete', 'append', 'edit'):
            with self.assertRaisesRegex(Problem, '其他窗口'):
                self.boards.save(dict(project, action=action, confirm=True, items=[], goal='', notes=''))
        with sqlite3.connect(self.boards.path) as connection:
            connection.execute("CREATE TRIGGER fail AFTER UPDATE ON boards BEGIN SELECT RAISE(ABORT, 'test'); END")
        with self.assertRaisesRegex(sqlite3.IntegrityError, 'test'):
            self.boards.save(dict(changed, action='edit', name='测试', goal='', notes='失败', items=[]))
        self.assertEqual(len(self.boards.get(project['id'])['items']), 2)

    def test_invalid_fields(self):
        for rows in (None, [None], [dict(key=self.first, note='字'*1001)], self.rows*2, self.rows*51):
            with self.assertRaises(Problem):
                self.boards.save(dict(action='create', name='测试', items=rows))
        self.assertEqual(self.boards.index()['boards'], [])

    def test_missing_image_is_not_rebound(self):
        project = self.create()
        self.add(self.url, self.first)
        record = self.boards.get(project['id'])
        self.assertIsNone(record['items'][0]['image'])
        self.boards.save(dict(record, action='edit', notes='仍可修改'))
        saved = self.boards.get(project['id'])
        preview, _ = self.boards.preview(dict(saved, unlisted=True, pictures=True))
        missing = preview['manifest']['references'][0]
        self.assertFalse(missing['available'])
        self.assertNotIn('file', missing)
        self.assertEqual(missing['note'], '首屏')

    def test_public_image_digest(self):
        path = self.path / 'mobbin.com.jpg'
        path.write_bytes(self.jpeg)
        key = next(key for key in self.boards.images() if key.startswith('mobbin.com:'))
        project = self.create(items=[dict(key=key)])
        path.write_bytes(self.jpeg[:-2]+b'new'+self.jpeg[-2:])
        with self.assertRaises(Problem):
            self.covers.read_checked('mobbin.com', key)
        self.assertIsNone(self.boards.get(project['id'])['items'][0]['image'])

    def test_private_export_and_zip(self):
        project = self.create()
        preview, _ = self.boards.preview(project)
        content, _, _ = self.boards.download(dict(project, digest=preview['digest']))
        self.assertEqual(json.loads(content), preview['manifest'])
        for value in ['未入库观察', '不应导出的来源', 'https://', self.first, self.second]:
            self.assertNotIn(value, content.decode())
        self.assertEqual(preview['manifest']['omitted'], 1)
        options = dict(project, unlisted=True, pictures=True, urls=True)
        with self.assertRaises(Problem):
            self.boards.download(dict(options, digest=preview['digest']))
        preview, _ = self.boards.preview(options)
        content, _, _ = self.boards.download(dict(options, digest=preview['digest']))
        with zipfile.ZipFile(io.BytesIO(content)) as archive:
            self.assertEqual(len(archive.namelist()), 3)
            self.assertEqual(archive.read('images/002.jpg'), self.jpeg)
            self.assertEqual(json.loads(archive.read('project.json'))['references'][0]['url'], self.url)
        self.assertNotIn('首屏', str(gallery(self.covers, self.library, {})))

    def test_preview_stale_after_labels(self):
        project = self.create()
        preview, _ = self.boards.preview(project)
        image = self.boards.images()[self.first]
        labels = dict(style='简约', color='蓝色', page_type='首页', scene='文档', note='新标注')
        update_labels(self.covers, dict(image, labels=labels))
        with self.assertRaisesRegex(Problem, '重新预览'):
            self.boards.download(dict(project, digest=preview['digest']))

    def test_http_guards_and_restart(self):
        project = self.create()
        for _ in range(2):
            server = LocalServer(0, Library(self.library.database))
            thread = threading.Thread(target=server.serve_forever, args=(0.02,))
            thread.start()
            try:
                origin = 'http://127.0.0.1:%d' % server.server_port
                for path, data in [('', None), ('?id='+project['id'], None), ('', b'{}'),
                                   ('/preview', b'{}'), ('/download', b'{}')]:
                    with self.assertRaises(HTTPError) as failure:
                        urlopen(Request(origin+'/api/boards'+path, data=data))
                    self.assertEqual(failure.exception.code, 403)
                request = Request(origin+'/api/boards?id='+project['id'], headers={'X-RainDesign-Token':server.token})
                with urlopen(request) as response:
                    self.assertEqual(json.load(response)['goal'], '设计目标')
            finally:
                server.shutdown()
                server.server_close()
                thread.join()
