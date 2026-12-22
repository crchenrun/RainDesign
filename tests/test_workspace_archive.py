import base64
import io
import json
import os
import sqlite3
import tempfile
import unittest
import warnings
import zipfile
from contextlib import closing
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import test_library
import workspace_archive as archive
from backups import canonical, strict_json
from knowledge import Sources
from library import Library, Problem
from server import LocalServer
from task_search import search
from visuals import update_labels


JPEG = bytes.fromhex('ffd8ffc0000b0801b802d001011100ffda00ffd9')


def confirmation(preview):
    return dict(token=preview['token'], accepted=True, confirm_text=preview['confirm_text'])


class WorkspaceTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.folder = Path(directory.name)
        self.db = self.folder / 'test.sqlite3'
        self.library = Library(self.db)
        self.server = LocalServer(0, self.library)
        self.addCleanup(self.server.server_close)
        self.store = self.server.archives
        self.public = self.folder / 'public'
        self.public.mkdir()
        self.server.covers.public = self.public

    def seed(self):
        server = self.server
        html = '<DL><H3>设计</H3><DL><H3>后台</H3><DL><A HREF="https://example.org/order">订单退款</A></DL></DL></DL>'
        preview = self.library.preview(dict(source='合成 Firefox', html=html))
        self.library.commit_import(dict(token=preview['token'], selected=['0']))
        self.resource, = self.library.all()
        (self.public / 'shadcn-dashboard.jpg').write_bytes(JPEG)
        self.image = server.covers.update(dict(url=self.resource['url'], jpeg=base64.b64encode(JPEG).decode(), kind='page'))['id']
        update_labels(server.covers, dict(id=self.image, image_key=self.image, revision='',
                                          labels=dict(style='简洁', color='蓝色', page_type='后台', scene='订单')))
        board = server.boards.save(dict(action='create', name='退款', items=[dict(key=self.image, note='图旁备注')]))
        self.board = board['id']
        step = dict(title='发起退款', question='', advice='保留订单号', exception='失败', reason='', recovery='重试',
                    refs=[dict(key=self.image, caption='详情', note='右栏')])
        study = server.my_studies.save(dict(action='create', title='订单流程', goal='', subtitle='', check='',
                                             direction='', steps=[step]))
        self.study = study['id']
        option = Sources(server).list('board:' + self.board)['options'][0]
        card = server.knowledge.save(server, dict(action='create', title='退款状态', scene='订单', principle='保留输入',
                                                 interaction='', verification='', mistakes='', tags=['退款'],
                                                 source=option['source'], stamp=option['stamp']))
        server.knowledge.save(server, dict(action='confirm', reviewed=True, **card))
        query = dict(query='退款', strict=True)
        groups = search(server, query)['groups']
        selection = [dict(id=row['id'], stamp=row['stamp']) for group in groups.values() for row in group['items']]
        self.project = server.projects.save(server, dict(action='create', selection=selection, **query))['id']

    def test_full_roundtrip_replay_and_rollback(self):
        self.seed()
        (self.public / 'unknown.jpg').write_bytes(b'not included')
        self.server.inbox.directory.mkdir()
        (self.server.inbox.directory / 'unreviewed.json').write_bytes(b'not included')
        saved = self.store.create()
        self.assertEqual(len(saved['counts']), 10)
        self.assertEqual(saved['missing'], 0)
        self.assertEqual(os.stat(self.store.path(saved['id'])).st_mode & 0o777, 0o600)
        self.assertNotIn(b'not included', self.store.download(saved['id']))
        self.library.save(dict(self.resource, title='改动'), self.resource['id'])
        self.library.save(dict(title='另一个', url='https://example.org/b'))
        before = self.store.current()
        preview = self.store.preview(saved['id'])
        self.assertEqual(preview['changes']['resources'], dict(current=2, target=1, present=True, changed=1, added=0, removed=1))
        self.assertEqual(self.store.listing()['copies'], [])
        body = confirmation(preview)
        result = self.store.restore(body)
        self.assertEqual(self.store.current().checksum, before.checksum)
        database = self.store.copy_path(result['id'])
        with LocalServer(0, Library(database)) as recovered:
            self.assertEqual(recovered.archives.current().checksum, saved['checksum'])
            self.assertEqual(recovered.library.all()[0]['provenance']['folder_path'], ['设计', '后台'])
            self.assertEqual(recovered.boards.get(self.board)['items'][0]['image']['labels']['color'], '蓝色')
            self.assertTrue(recovered.my_studies.get(self.study)['steps'][0]['refs'][0]['available'])
            self.assertEqual(recovered.knowledge.search(recovered, {})['total'], 1)
            refs = recovered.projects.detail(recovered, self.project)['items']
            self.assertTrue(len(refs) >= 3 and all(row['available'] for row in refs))
            self.assertEqual(recovered.covers.read('shadcn-dashboard'), JPEG)
            self.assertEqual(recovered.covers.read(self.image), JPEG)
            self.assertFalse(recovered.inbox.directory.exists())
        with LocalServer(0, Library(self.db)) as restarted:
            self.assertTrue(restarted.archives.restore(body)['replayed'])
            self.assertEqual(len(restarted.archives.listing()['copies']), 1)
        reverse = self.store.restore(confirmation(self.store.preview(result['rollback'])))
        with LocalServer(0, Library(self.store.copy_path(reverse['id']))) as prior:
            self.assertEqual(prior.archives.current().checksum, before.checksum)

    def test_empty_and_missing_optional_stores_are_isolated(self):
        saved = self.store.create()
        self.seed()
        preview = self.store.preview(saved['id'])
        self.assertFalse(preview['changes']['cards']['present'])
        self.assertEqual(preview['changes']['covers']['removed'], 1)
        result = self.store.restore(confirmation(preview))
        with LocalServer(0, Library(self.store.copy_path(result['id']))) as recovered:
            self.assertFalse(recovered.boards.path.exists())
            self.assertFalse(recovered.covers.path.exists())
            self.assertEqual(recovered.covers.index()['sites'], {})
            self.assertEqual(recovered.library.all(), [])
        self.assertTrue(self.server.boards.path.exists())

    def test_missing_references_are_reported_without_losing_notes(self):
        self.seed()
        self.server.covers.update(dict(url=self.resource['url'], previous=self.image, remove=True))
        saved = self.store.create()
        preview = self.store.preview(saved['id'])
        self.assertGreaterEqual(preview['missing'], 3)
        result = self.store.restore(confirmation(preview))
        with LocalServer(0, Library(self.store.copy_path(result['id']))) as recovered:
            item = recovered.boards.get(self.board)['items'][0]
            self.assertEqual((item['image'], item['note']), (None, '图旁备注'))
            self.assertEqual(recovered.knowledge.search(recovered, {})['total'], 0)

    def test_confirmation_expiry_stale_source_or_target(self):
        saved = self.store.create()
        body = confirmation(self.store.preview(saved['id']))
        for invalid in [dict(body, accepted=False), dict(body, confirm_text='恢复资源库'), dict(body, token='0'*48)]:
            with self.assertRaises(Problem):
                self.store.restore(invalid)
        self.store.pending['expires'] = 0
        with self.assertRaises(Problem) as caught:
            self.store.restore(body)
        self.assertEqual(caught.exception.status, 410)
        body = confirmation(self.store.preview(saved['id']))
        self.seed()
        with self.assertRaises(Problem) as caught:
            self.store.restore(body)
        self.assertEqual(caught.exception.status, 409)
        body = confirmation(self.store.preview(saved['id']))
        self.store.path(saved['id']).write_bytes(self.store.download(self.store.create()['id']))
        with self.assertRaises(Problem) as caught:
            self.store.restore(body)
        self.assertEqual(caught.exception.status, 409)
        self.assertEqual(self.store.listing()['copies'], [])

    def test_partial_failure_space_and_rollback_failure(self):
        self.seed()
        saved = self.store.create()
        body = confirmation(self.store.preview(saved['id']))
        with patch('workspace_archive.shutil.disk_usage', return_value=SimpleNamespace(free=1)):
            with self.assertRaises(Problem) as caught:
                self.store.restore(body)
            self.assertEqual(caught.exception.status, 507)
        with patch.object(self.store, 'store', side_effect=OSError('simulated rollback failure')):
            with self.assertRaises(OSError):
                self.store.restore(body)
        self.assertEqual(len(self.store.listing()['backups']), 1)
        with patch('workspace_archive.sync_path', side_effect=lambda path: self.fail_public(path)):
            with self.assertRaisesRegex(OSError, 'partial'):
                self.store.restore(body)
        self.assertFalse(list(self.store.root.glob('.building-*')))
        self.assertEqual(self.store.listing()['copies'], [])
        rollback, = self.store.root.glob('rollback-*')
        self.assertEqual(self.store.load(rollback.name, None).checksum, saved['checksum'])
        self.assertEqual(self.store.current().checksum, saved['checksum'])

    def fail_public(self, path):
        if path.suffix == '.jpg':
            raise OSError('partial restore')

    def test_corrupt_untrusted_or_oversized_archives(self):
        self.seed()
        raw = self.store.download(self.store.create()['id'])
        with zipfile.ZipFile(io.BytesIO(raw)) as pack:
            files = {key: pack.read(key) for key in pack.namelist()}
        manifest = strict_json(files['manifest.json'])
        records = strict_json(files['records.json'])
        records['projects'][0][-1] = '{}'
        invalid = canonical(records)
        forged = dict(manifest, files=dict(manifest['files'], **{'records.json': archive.details(invalid)}))
        forged['checksum'] = archive.digest(forged['files'])
        def repack(changes, duplicate=False, compression=0):
            stream = io.BytesIO()
            with zipfile.ZipFile(stream, 'w', compression=compression) as target:
                for name, content in {**files, **changes}.items():
                    target.writestr(name, content)
                if duplicate:
                    with warnings.catch_warnings():
                        warnings.simplefilter('ignore', UserWarning)
                        target.writestr('records.json', b'{}')
            return stream.getvalue()
        for broken in [raw[:-5], b'PK', repack({'../test.sqlite3':b'invalid'}), repack({}, True),
                       repack({}, compression=zipfile.ZIP_DEFLATED), repack({'records.json':b'{}'}),
                       repack({'manifest.json':canonical(dict(manifest, version=2))}),
                       repack({'manifest.json':canonical(forged), 'records.json':invalid}),
                       repack({'public/shadcn-dashboard.jpg':JPEG[:-2]+b'abc'+JPEG[-2:]}),
                       repack({'public/shadcn-dashboard.jpg':b'a'*(archive.LIMIT+1)})]:
            with self.assertRaises(Problem):
                self.store.upload(io.BytesIO(broken), len(broken))
        self.assertIsNone(self.store.pending)
        self.assertEqual(self.library.all(), [self.resource])

    def test_symlinks_unknown_tables_and_locked_database(self):
        (self.public / 'shadcn-dashboard.jpg').symlink_to(self.db)
        with self.assertRaises(Problem):
            self.store.create()
        (self.public / 'shadcn-dashboard.jpg').unlink()
        with closing(self.library.connect()) as connection:
            connection.execute('BEGIN EXCLUSIVE')
            with self.assertRaises(sqlite3.OperationalError):
                self.store.create()
            connection.rollback()
            connection.execute('CREATE TABLE unknown(value TEXT)')
        with self.assertRaises(Problem):
            self.store.create()
        self.assertFalse(self.store.root.exists())

    def test_archive_link_and_invalid_identifier(self):
        saved = self.store.create()
        for name in ['../' + saved['id'], 'ordinary.zip', None]:
            with self.assertRaises(Problem):
                self.store.preview(name)
        path = self.store.path(saved['id'])
        path.unlink()
        path.symlink_to(self.db)
        with self.assertRaises(Problem):
            self.store.preview(saved['id'])


class ArchiveHTTPTests(unittest.TestCase):
    setUp = test_library.HTTPTests.setUp
    tearDown = test_library.HTTPTests.tearDown
    request = test_library.HTTPTests.request

    def test_local_token_upload_recheck_and_open(self):
        self.server.covers.public = Path(self.directory.name) / 'public'
        self.library.seed_demo()
        for path, method in [('/api/archives', 'GET'), ('/api/archives/create', 'POST')]:
            self.assertEqual(self.request(path, method, headers={'X-RainDesign-Token':''})[0], 403)
            self.assertEqual(self.request(path, method, headers={'Origin':'https://example.org'})[0], 403)
        status, saved, _ = self.request('/api/archives/create', 'POST', {})
        self.assertEqual(status, 201)
        status, content, headers = self.request('/api/archives/download', 'POST', saved)
        self.assertEqual((status, headers.get_content_type()), (200, 'application/zip'))
        self.assertEqual(self.request('/api/archives/upload', 'POST', raw=content)[0], 415)
        status, preview, _ = self.request('/api/archives/upload', 'POST', raw=content, headers={'Content-Type':'application/zip'})
        self.assertEqual(status, 200)
        status, receipt, _ = self.request('/api/archives/restore', 'POST', confirmation(preview))
        self.assertEqual(status, 200)
        status, opened, _ = self.request('/api/archives/open', 'POST', dict(id=receipt['id']))
        self.assertEqual(status, 200)
        self.assertEqual(self.server.archives.children[receipt['id']].server_address, ('127.0.0.1', opened['port']))
