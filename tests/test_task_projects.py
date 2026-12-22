import hashlib
import io
import json
import sqlite3
import tempfile
import unittest
import zipfile
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

from knowledge import Sources
from library import Library, Problem
from server import LocalServer
from task_search import download, preview, search
from visuals import EXAMPLES, STUDIES


class ProjectTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.library = Library(Path(directory.name) / 'test.sqlite3')
        self.server = LocalServer(0, self.library)
        self.addCleanup(self.server.server_close)
        self.server.covers.public = Path(directory.name)
        dashboard = next(study for study in STUDIES if study['id'] == 'dashboard')
        identity = dashboard['steps'][0]['refs'][0][0]
        picture = bytes.fromhex('ffd8ffc0000b0801b802d001011100ffda00ffd9')
        (self.server.covers.public / (identity + '.jpg')).write_bytes(picture)
        labels = patch.dict(EXAMPLES[identity], digest=hashlib.sha256(picture).hexdigest(),
                            page_type='后台', scene='AI')
        labels.start()
        self.addCleanup(labels.stop)
        self.store = self.server.projects
        self.site = self.library.save(dict(title='订单退款', url='https://example.org/orders?secret=987',
                                           tags=[], description='原始笔记'))
        self.base = dict(action='create', query='退款', strict=True, selection=[])
        self.site_ref = self.choose('退款', 'sites', True)

    def choose(self, query, group, strict=False):
        row = search(self.server, dict(query=query, strict=strict))['groups'][group]['items'][0]
        return dict(id=row['id'], stamp=row['stamp'])

    def save(self, body, **changes):
        return self.store.save(self.server, dict(body, **changes))

    def edit(self, saved, **changes):
        return self.save(dict(saved, action='edit', decision='项目私有决策', questions='项目私有问题'), **changes)

    def detail(self, saved):
        return self.store.detail(self.server, saved['id'])

    def plan(self, saved):
        return dict(project=saved['id'], revision=saved['revision'],
                    selection=[dict(id=item['id'], stamp=item['stamp']) for item in self.detail(saved)['items']])

    def test_save_empty_then_add_from_different_searches(self):
        saved = self.save(self.base)
        self.assertTrue(saved['strict'])
        self.assertEqual(self.detail(saved)['items'], [])
        saved = self.save(saved, action='add', selection=[self.site_ref])
        image = self.choose('AI', 'images')
        saved = self.save(saved, action='add', query='AI', strict=False, selection=[image])
        items = self.detail(saved)['items']
        self.assertTrue(all(item['available'] for item in items))
        self.assertEqual([item['origin']['query'] for item in items], ['退款', 'AI'])
        self.assertEqual((saved['query'], saved['strict']), ('退款', True))
        self.assertNotIn('secret', json.dumps(items))
        with closing(sqlite3.connect(str(self.store.path))) as database:
            raw = database.execute('SELECT document FROM projects').fetchone()[0]
            self.assertNotIn('example.org', raw)
            self.assertNotIn('原始笔记', raw)
        updated = self.edit(saved, remove=[image['id']])
        self.assertEqual(updated['count'], 1)
        self.assertEqual(self.library.get(self.site['id']), self.site)

    def test_old_revision_and_transaction_failure_preserve_data(self):
        saved = self.save(self.base, selection=[self.site_ref])
        updated = self.edit(saved, title='已更新')
        with self.assertRaises(Problem) as error:
            self.edit(saved, title='其他窗口', remove=[self.site_ref['id']])
        self.assertEqual(error.exception.status, 409)
        with closing(sqlite3.connect(str(self.store.path))) as database, database:
            database.execute("CREATE TRIGGER fail AFTER UPDATE ON projects BEGIN SELECT RAISE(ABORT,'test rollback'); END")
        with self.assertRaises(sqlite3.IntegrityError):
            self.edit(updated, title='失败写入', remove=[self.site_ref['id']])
        self.assertEqual(self.store.listing(), [updated])
        self.assertEqual(len(self.detail(updated)['items']), 1)

    def test_duplicate_forged_and_archived(self):
        for changes in [dict(selection=[dict(self.site_ref, stamp='fake')]), dict(title='\ud800'),
                        dict(selection=[self.site_ref]*2), dict(strict=1), dict(selection=[{}]*25)]:
            with self.assertRaises(Problem):
                self.save(self.base, **changes)
        self.assertFalse(self.store.path.exists())
        saved = self.save(self.base, selection=[self.site_ref])
        with self.assertRaises(Problem):
            self.save(saved, action='add', selection=[self.site_ref])
        for change in [dict(stage='bad'), dict(decision='字'*1201), dict(remove=['bad'])]:
            with self.assertRaises(Problem):
                self.edit(saved, **change)
        saved = self.edit(saved, stage='archived')
        with self.assertRaises(Problem):
            self.save(saved, action='add', query='AI', strict=False, selection=[self.choose('AI', 'images')])
        self.assertEqual(self.edit(saved, stage='active')['stage'], 'active')

    def test_packages_opt_in_and_recheck(self):
        image = self.choose('后台', 'images')
        saved = self.save(self.base, selection=[self.site_ref])
        saved = self.save(saved, action='add', query='后台', strict=False, selection=[image])
        saved = self.edit(saved)
        body = self.plan(saved)
        result = preview(self.server, body)
        for private in ['项目私有', 'secret', '原始笔记']:
            self.assertNotIn(private, json.dumps(result, ensure_ascii=False))
        changed = dict(body, notes=True, urls=True, pictures=True)
        with self.assertRaises(Problem):
            download(self.server, dict(changed, digest=result['digest']))
        full = preview(self.server, changed)
        self.assertEqual(full['manifest']['project']['decision'], '项目私有决策')
        self.assertIn('secret', full['manifest']['references'][0]['url'])
        packed = dict(changed, digest=full['digest'])
        data, _, _ = download(self.server, packed)
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            self.assertEqual(json.loads(archive.read('task.json')), full['manifest'])
            self.assertEqual(archive.namelist(), ['task.json', 'images/02.jpg'])
        self.edit(saved, decision='修改后')
        with self.assertRaises(Problem):
            download(self.server, packed)

    def test_pin_survives_ranking_change_but_not_content_change(self):
        saved = self.save(self.base, selection=[self.site_ref])
        with patch('task_search.LIMIT', 1):
            for index in range(4):
                self.library.save(dict(title='退款', url='https://example.org/'+str(index), tags=[]))
            self.assertTrue(self.detail(saved)['items'][0]['available'])
        plan = self.plan(saved)
        self.library.save(dict(self.site, title='新版退款'), self.site['id'])
        self.assertFalse(self.detail(saved)['items'][0]['available'])
        with self.assertRaises(Problem):
            preview(self.server, plan)

    def test_withdrawal_blocks_previous_export(self):
        ref = Sources(self.server).list('builtin:dashboard')['options'][0]
        card = self.server.knowledge.save(self.server, dict(action='create', title='退款', scene='后台',
            principle='不应进入撤回后的包', source=ref['source'], stamp=ref['stamp'], tags=[],
            interaction='', mistakes='', verification=''))
        approved = self.server.knowledge.save(self.server, dict(card, action='confirm', reviewed=True))
        saved = self.save(self.base, selection=[self.choose('退款', 'principles', True)])
        body = self.plan(saved)
        body['digest'] = preview(self.server, body)['digest']
        self.server.knowledge.save(self.server, dict(approved, action='withdraw'))
        detail = self.detail(saved)
        self.assertNotIn('不应进入撤回后的包', json.dumps(detail, ensure_ascii=False))
        self.assertFalse(detail['items'][0]['available'])
        with self.assertRaises(Problem):
            download(self.server, body)

    def test_no_follow_symlink(self):
        self.store.path.symlink_to(self.library.database)
        with self.assertRaises(Problem):
            self.store.listing()
        with self.assertRaises(Problem):
            self.save(self.base)
