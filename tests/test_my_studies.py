import base64
import json
import sqlite3
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from covers import Covers
from library import Library, Problem
from my_studies import MyStudies
from server import LocalServer
from visuals import studies


class StudyTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.library = Library(self.root / 'sample.sqlite3')
        self.covers = Covers(self.library.database, self.root)
        self.personal = MyStudies(self.library, self.covers)
        self.url = 'https://example.org/design'
        self.jpeg = bytes.fromhex('ffd8ffc0000b0801b802d001011100ffda00ffd9')
        self.first = self.add(self.url)
        self.second = self.add('https://example.org/other')
        self.step = dict(title='查看列表', question='需要哪些信息？', advice='主次有别', exception='暂无数据',
                         reason='筛选过严', recovery='清除筛选',
                         refs=[dict(key=self.first, caption='布局', note='笔记 A', title='冒名', id='../../'),
                               dict(key=self.second, caption='留白', note='笔记 B')])
        self.body = dict(action='create', title='个人案例', subtitle='筛选流程', direction='dashboard',
                         goal='私有目标', check='保留条件', steps=[self.step, dict(self.step, title='完成', refs=[])])

    def add(self, url, previous=None):
        self.covers.update(dict(kind='page', url=url, previous=previous,
                                jpeg=base64.b64encode(self.jpeg).decode()))
        return self.covers.index()['manual'][url]

    def test_private_empty_and_symlink(self):
        self.assertEqual(self.personal.index()['studies'], [])
        self.assertFalse(self.personal.path.exists())
        self.personal.path.symlink_to(self.library.database)
        for run in (self.personal.index, lambda: self.personal.save(self.body), lambda: self.personal.get('x')):
            with self.assertRaisesRegex(Problem, '符号链接'):
                run()

    def test_order_and_independent_reuse(self):
        result = self.personal.save(self.body)
        result['steps'][0]['refs'].reverse()
        result['steps'][1]['refs'] = [dict(key=self.first, caption='结果', note='另一处')]
        result['steps'].reverse()
        saved = self.personal.save(dict(result, action='edit'))
        reopened = MyStudies(Library(self.library.database), self.covers).get(saved['id'])
        self.assertEqual(reopened, saved)
        self.assertEqual([step['title'] for step in saved['steps']], ['完成', '查看列表'])
        refs = [row for step in saved['steps'] for row in step['refs']]
        self.assertEqual([ref['note'] for ref in refs], ['另一处', '笔记 B', '笔记 A'])
        self.assertEqual(refs[2]['id'], self.first)
        self.assertNotIn('冒名', str(saved))
        self.assertEqual(self.library.all(), [])

    def test_missing_image_keeps_notes(self):
        result = self.personal.save(self.body)
        replacement = self.add(self.url, self.first)
        self.assertNotEqual(replacement, self.first)
        edited = self.personal.save(dict(result, action='edit', title='改名'))
        ref = edited['steps'][0]['refs'][0]
        self.assertFalse(ref['available'])
        self.assertEqual(ref['note'], '笔记 A')
        self.assertEqual(ref['key'], self.first)
        with self.assertRaisesRegex(Problem, '失效'):
            self.personal.save(self.body)

    def test_public_changed_digest(self):
        path = self.root / 'shadcn-dashboard.jpg'
        path.write_bytes(self.jpeg)
        key = next(key for key in self.personal.images() if key.startswith('shadcn-dashboard:'))
        doc = self.personal.save(dict(self.body, steps=[dict(self.step, refs=[dict(key=key, caption='', note='原图')])]))
        path.write_bytes(self.jpeg[:-2] + b'changed' + self.jpeg[-2:])
        self.assertFalse(self.personal.get(doc['id'])['steps'][0]['refs'][0]['available'])
        self.assertFalse(studies(self.covers)['references']['shadcn-dashboard']['key'])

    def test_validation(self):
        for changes in [dict(title=' '), dict(title='不\n允许'), dict(direction='unknown'), dict(steps=[]),
                        dict(steps=[None]), dict(steps=[self.step]*21), dict(goal='字'*1001),
                        dict(steps=[dict(self.step, exception='')]), dict(steps=[dict(self.step, refs=[None])]),
                        dict(steps=[dict(self.step, refs=self.step['refs']*2)]),
                        dict(steps=[dict(self.step, refs=self.step['refs']*7)]),
                        dict(steps=[dict(self.step, refs=[dict(key='../../', caption='', note='')])])]:
            with self.assertRaises(Problem):
                self.personal.save(dict(self.body, **changes))
        self.assertEqual(self.personal.index()['studies'], [])

    def test_conflict_confirm_and_rollback(self):
        original = self.personal.save(self.body)
        with self.assertRaisesRegex(Problem, '同名'):
            self.personal.save(self.body)
        updated = self.personal.save(dict(original, action='edit', title='修改'))
        for action in ('edit', 'delete'):
            with self.assertRaisesRegex(Problem, '其他窗口'):
                self.personal.save(dict(original, action=action, confirm=True))
        with self.assertRaisesRegex(Problem, '确认'):
            self.personal.save(dict(updated, action='delete', confirm=1))
        with sqlite3.connect(self.personal.path) as connection:
            connection.execute("CREATE TRIGGER fail AFTER UPDATE ON studies BEGIN SELECT RAISE(ABORT, 'failed'); END")
        with self.assertRaisesRegex(sqlite3.IntegrityError, 'failed'):
            self.personal.save(dict(updated, action='edit', title='不能写入'))
        self.assertEqual(self.personal.get(updated['id']), updated)
        self.personal.save(dict(updated, action='delete', confirm=True))
        self.assertFalse(self.personal.index()['studies'])
        self.assertEqual(len(self.personal.images()), 2)

    def test_http_restart_and_isolation(self):
        for attempt in range(2):
            server = LocalServer(0, Library(self.library.database))
            thread = threading.Thread(target=server.serve_forever, args=(0.01,))
            thread.start()
            try:
                origin = 'http://127.0.0.1:%d' % server.server_port
                endpoint = origin + '/api/my-studies'
                headers = {'X-RainDesign-Token': server.token, 'Content-Type': 'application/json', 'Origin': origin}
                for data in (None, b'{}'):
                    with self.assertRaises(HTTPError) as failure:
                        urlopen(Request(endpoint, data=data))
                    self.assertEqual(failure.exception.code, 403)
                if not attempt:
                    with urlopen(Request(endpoint, headers=headers, data=json.dumps(self.body).encode())) as response:
                        doc = json.load(response)
                with urlopen(Request(endpoint+'?id='+doc['id'], headers=headers)) as response:
                    self.assertEqual(json.load(response), doc)
                for path in ('/api/visuals', '/api/studies', '/api/export'):
                    with urlopen(Request(origin+path, headers=headers)) as response:
                        self.assertNotIn('私有目标', response.read().decode())
            finally:
                server.shutdown()
                server.server_close()
                thread.join()
