import json
import base64
import sqlite3
from contextlib import closing
import tempfile
import unittest
from pathlib import Path

from covers import Covers, approve_public
from design_topics import classify, suggest
from library import Problem
from page_preview import allowed_page


class VisualTests(unittest.TestCase):
    def test_preview_scope(self):
        for suffix in ('/WAI/', '/standards/', '/TR/WCAG22/'):
            url = 'https://www.w3.org' + suffix
            self.assertEqual(allowed_page(url),url)
        for address in ['http://www.w3.org/WAI/', 'https://w3.org.example.org/', 'https://test.w3.org/',
                        'https://x.com/', 'file:///tmp/page', 'https://localhost/', 'https://127.0.0.1/',
                        'https://user@www.w3.org/WAI/', 'https://www.w3.org:8443/', 'https://www.w3.org/a?key=example',
                        'https://www.w3.org/#a','https://www.w3.org/login','https://www.w3.org/a/../b',
                        'https://www.w3.org/%2e', 'https://www.w3.org/logout/', 'https://www.w3.org//test']:
            with self.subTest(address=address), self.assertRaises(Problem):
                allowed_page(address)

    def test_existing_covers_and_exact_page_restart(self):
        with tempfile.TemporaryDirectory() as folder:
            database = Path(folder) / 'demo.sqlite3'
            store = Covers(database)
            jpeg = bytes.fromhex('ffd8ffc0000b0801b802d001011100ffda00ffd9')
            with closing(sqlite3.connect(store.path)) as connection, connection:
                connection.execute('CREATE TABLE covers (url TEXT PRIMARY KEY, id TEXT UNIQUE, content BLOB)')
                connection.execute('INSERT INTO covers VALUES (?,?,?)', ('https://www.w3.org/','a'*32,jpeg))
            self.assertEqual(store.index()['details'],{})
            url = 'https://www.w3.org/WAI/'
            result = store.update(dict(url=url,jpeg=base64.b64encode(jpeg).decode(),kind='page'))
            reopened = Covers(database)
            index = reopened.index()
            self.assertEqual(index['manual'], {url:result['id'],'https://www.w3.org/':'a'*32})
            self.assertEqual(index['details'][result['id']]['kind'],'page')
            self.assertEqual(reopened.read(result['id']),jpeg)
            self.assertNotIn(url+'#intro',index['manual'])
            self.assertNotIn(url+'?variant=2',index['manual'])
            self.assertNotIn('https://www.w3.org/standards/',index['manual'])

    def test_topic_cases(self):
        cases = json.loads(Path(__file__).with_name('topic_cases.json').read_text())
        for title, host, expected, *extra in cases:
            with self.subTest(title=title, host=host, extra=extra):
                row = dict(title=title, url='https://' + host, folder_path=extra[0] if extra else [],
                           tags=extra[1] if len(extra) > 1 else [])
                self.assertEqual(suggest(row)[0], expected)

    def test_uncertain_evidence(self):
        row = dict(title='案例', url='https://example.org/', folder_path=['配色', 'UI / UX'], tags=[])
        self.assertEqual(classify(row), ('', '', '目录含多个方向', 'mixed'))
        self.assertEqual(classify(dict(row, folder_path=['字体']))[1], '目录 · 字体（推测）')
        for title in ['Promotion guide', '数据库设计', 'Linux', 'Redesignation']:
            self.assertEqual(classify(dict(row, title=title, folder_path=[])), ('', '', '', 'none'))

    def test_topic_evidence(self):
        row = dict(title='案例', url='https://www.figma.com/', folder_path=['字体','渲染'], tags=[])
        self.assertEqual(suggest(row), ('设计工具','域名 · figma.com'))
        self.assertEqual(suggest(dict(row,title='品牌视觉'))[0], '品牌平面')
        self.assertEqual(suggest(dict(row,tags=['用研','可用性']))[0], '体验研究')
        self.assertEqual(suggest(dict(row,url='https://notfigma.com/'))[0], '三维与渲染')
        self.assertEqual(suggest(dict(row,folder_path=[],title='Quick guide',url='https://example.org/?ref=figma')), ('',''))

    def test_private_store_rejects_invalid_images(self):
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            store = Covers(folder / 'test.sqlite3', folder)
            for invalid in ('','***','/9j/2Q==','X'*700001):
                with self.assertRaises(Problem):
                    store.update(dict(url='https://example.org/',jpeg=invalid))
            for name in ('../example.org', 'arbitrary.jpg', 'mobbin.com/..', 'a'*32):
                with self.assertRaises(Problem):
                    store.read(name)
            self.assertFalse(store.path.exists())

    def test_no_follow_links(self):
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            store = Covers(folder / 'test.sqlite3', folder)
            target = folder / 'other.jpg'
            target.write_bytes(b'test')
            (folder / 'mobbin.com.jpg').symlink_to(target)
            self.assertFalse(store.index()['sites'])
            with self.assertRaises(Problem):
                store.read('mobbin.com')

    def test_pending_is_private_and_never_overwrites(self):
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            pending = folder / 'pending'
            pending.mkdir()
            store = Covers(folder / 'test.sqlite3', folder)
            source = pending / 'mobbin.com.jpg'
            source.write_bytes(b'broken')
            with self.assertRaises(Problem):
                approve_public(folder, 'mobbin.com')
            source.write_bytes(bytes.fromhex('ffd8ffc0000b0801b802d001011100ffda00ffd9'))
            self.assertFalse(store.index()['sites'])
            with self.assertRaises(Problem):
                store.read('mobbin.com')
            with self.assertRaises(Problem):
                approve_public(folder, '../mobbin.com')
            approve_public(folder, 'mobbin.com')
            self.assertFalse(source.exists())
            original = store.read('mobbin.com')
            source.write_bytes(original)
            with self.assertRaises(Problem):
                approve_public(folder, 'mobbin.com')
            self.assertEqual(store.read('mobbin.com'), original)
            self.assertTrue(source.exists())
            rows = [dict(url='https://www.mobbin.com/one'), dict(url='https://notmobbin.com/')]
            self.assertEqual(store.illustrated(rows), rows[:1])
