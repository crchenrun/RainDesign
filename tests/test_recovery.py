import copy
import json
import os
import sqlite3
import tempfile
import time
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

from backups import Backups, canonical, digest, strict_json, validate_backup
from library import Library, Problem, MAX_BOOKMARKS
import test_library


class RecoveryTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.library = Library(Path(self.directory.name) / 'test.sqlite3')
        self.backups = Backups(self.library)
        self.first = self.library.save(dict(title='公开合成 A', url='https://example.org/a', source='浏览器 A', folder_path=['书签栏', '设计/参考'], tags=['UI']))

    def tearDown(self):
        self.directory.cleanup()

    def snapshot(self):
        with closing(self.library.connect()) as connection:
            return self.backups.snapshot(connection)

    def backup_then_change(self):
        backup = self.backups.create()
        self.library.save(dict(self.first, title='后来修改'), self.first['id'])
        self.library.save(dict(title='公开合成 B', url='https://example.org/b', source='浏览器 B'))
        return backup

    def restore(self, preview):
        return self.backups.restore(dict(token=preview['token'], confirm_text=preview['confirm_text']))

    def test_backup_valid_unique_private_and_read_only(self):
        before = self.snapshot()
        first = self.backups.create()
        second = self.backups.create()
        self.assertNotEqual(first['id'], second['id'])
        self.assertEqual(self.snapshot(), before)
        self.assertEqual(validate_backup(self.backups.read(first['id'])), before)
        self.assertEqual(os.stat(self.backups.path(first['id'])).st_mode & 0o777, 0o600)
        self.assertEqual(len(self.backups.list()['backups']), 2)

    def test_reopening_supported_database_does_not_rewrite_it(self):
        path = Path(self.library.database)
        before = path.read_bytes()
        Library(path)
        self.assertEqual(path.read_bytes(), before)

    def test_synthetic_browser_variants_and_dangling_folders(self):
        for attributes in ['PERSONAL_TOOLBAR_FOLDER="true"', 'FOLDED', 'ADD_DATE="1700000000"']:
            html = '<DL><p><DT><H3 '+attributes+'>书签栏 &amp; 工作</H3><DL><p><DT><H3>空目录</H3><DL></DL><DT><H3>父目录</H3><DL><DT><A HREF="https://example.org/child">嵌套</A></DL><DT><A HREF="https://example.org/sibling">同级</A></DL></DL>'
            preview = self.library.preview(dict(html=html, source='合成变体'))
            self.assertEqual(preview['candidates'][0]['folder_path'], ['书签栏 & 工作', '父目录'])
            self.assertEqual(preview['candidates'][1]['folder_path'], ['书签栏 & 工作'])
        malformed = self.library.preview(dict(html='<DL><H3>孤立目录</H3><DT><A HREF="https://example.org/">链接</A></DL>', source='合成变体'))
        self.assertTrue(malformed['warnings'])
        self.assertEqual(malformed['candidates'][0]['folder_path'], [])

    def test_preview_restore_rollback_and_restart(self):
        backup = self.backup_then_change()
        current = self.snapshot()
        preview = self.backups.preview(dict(backup_id=backup['id']))
        self.assertEqual((preview['current_count'], preview['restored_count'], preview['removed'], preview['changed']), (2, 1, 1, 1))
        self.assertEqual(self.snapshot(), current)
        result = self.restore(preview)
        self.assertEqual(self.library.get(self.first['id']), self.first)
        self.assertEqual(len(self.library.all()), 1)
        rollback = self.backups.read(result['rollback_backup_id'])
        self.assertEqual(rollback['payload'], current)
        restarted = Backups(Library(self.library.database))
        replay = restarted.restore(dict(token=preview['token'], confirm_text=preview['confirm_text']))
        self.assertTrue(replay['replayed'])
        reverse = restarted.preview(dict(backup_id=result['rollback_backup_id']))
        restarted.restore(dict(token=reverse['token'], confirm_text=reverse['confirm_text']))
        with closing(self.library.connect()) as connection:
            self.assertEqual(restarted.snapshot(connection)['resources'], current['resources'])

    def test_import_receipts_and_original_paths_survive_backup(self):
        preview = self.library.preview(dict(source='Firefox 合成', html='<DL><H3>A / B</H3><DL><A HREF="https://example.org/nested" TAGS="UI,UX">公开样例</A></DL></DL>'))
        payload = dict(token=preview['token'], selected=['0'])
        receipt = self.library.commit_import(payload)
        backup = self.backup_then_change()
        restore_preview = self.backups.preview(dict(backup_id=backup['id']))
        self.restore(restore_preview)
        self.assertTrue(self.library.commit_import(payload)['replayed'])
        imported = self.library.get(receipt['resource_ids'][0])
        self.assertEqual(imported['folder_path'], ['A / B'])
        self.assertEqual(imported['provenance']['source'], 'Firefox 合成')

    def test_corrupt_checksum_schema_duplicates_and_invalid_url_rejected(self):
        valid = self.backups.read(self.backups.create()['id'])
        mutations = []
        damaged = copy.deepcopy(valid); damaged['payload']['resources'][0]['title'] = 'changed'; mutations.append(damaged)
        wrong_version = copy.deepcopy(valid); wrong_version['version'] = 2; mutations.append(wrong_version)
        duplicate = copy.deepcopy(valid); duplicate['payload']['resources'] *= 2; duplicate['checksum'] = digest(duplicate['payload']); mutations.append(duplicate)
        unsafe = copy.deepcopy(valid); unsafe['payload']['resources'][0]['url'] = 'javascript:alert(1)'; unsafe['checksum'] = digest(unsafe['payload']); mutations.append(unsafe)
        missing = copy.deepcopy(valid); del missing['payload']['resources'][0]['provenance']; missing['checksum'] = digest(missing['payload']); mutations.append(missing)
        before = self.snapshot()
        for value in mutations:
            with self.assertRaises(Problem):
                self.backups.preview(dict(backup=value))
        self.assertEqual(self.snapshot(), before)

    def test_json_duplicate_keys_nan_and_wrong_types_rejected(self):
        for content in ['{"a":1,"a":2}', '{"a":NaN}', '{', '\ufeffbad']:
            with self.assertRaises(Problem):
                strict_json(content)
        for body in [{}, {'backup_text':{}}, {'backup':{}, 'backup_id':'x'}, {'backup':None}]:
            with self.assertRaises(Problem):
                self.backups.preview(body)

    def test_corrupted_managed_backup_is_visible_but_not_restorable(self):
        metadata = self.backups.create()
        self.backups.path(metadata['id']).write_text('{damaged', encoding='utf-8')
        listing = self.backups.list()['backups']
        self.assertFalse(listing[0]['valid'])
        with self.assertRaises(Problem):
            self.backups.preview(dict(backup_id=metadata['id']))

    def test_confirmation_and_stale_preview_prevent_any_restore(self):
        backup = self.backup_then_change()
        preview = self.backups.preview(dict(backup_id=backup['id']))
        before = self.snapshot()
        with self.assertRaises(Problem):
            self.backups.restore(dict(token=preview['token'], confirm_text='yes'))
        self.assertEqual(self.snapshot(), before)
        self.library.save(dict(title='第三条', url='https://example.org/c'))
        with self.assertRaises(Problem) as context:
            self.restore(preview)
        self.assertEqual(context.exception.status, 409)
        self.assertEqual(len(self.library.all()), 3)
        self.assertEqual(len(self.backups.list()['backups']), 1)

    def test_expired_and_lost_previews_are_not_restored(self):
        preview = self.backups.preview(dict(backup_id=self.backups.create()['id']))
        self.backups.previews[preview['token']]['expires_at'] = time.time() - 1
        with self.assertRaises(Problem) as context:
            self.restore(preview)
        self.assertEqual(context.exception.status, 410)
        with self.assertRaises(Problem):
            Backups(Library(self.library.database)).restore(dict(token=preview['token'], confirm_text=preview['confirm_text']))

    def test_write_failure_rolls_back_and_keeps_pre_restore_copy(self):
        backup = self.backup_then_change()
        preview = self.backups.preview(dict(backup_id=backup['id']))
        before = self.snapshot()
        def fail_midway(connection, payload):
            connection.execute('DELETE FROM resources')
            raise sqlite3.OperationalError('synthetic disk write failure')
        with patch.object(self.backups, 'replace', side_effect=fail_midway):
            with self.assertRaises(sqlite3.Error):
                self.restore(preview)
        self.assertEqual(self.snapshot(), before)
        rollback = next(item for item in self.backups.list()['backups'] if item['kind'] == 'before-restore')
        self.assertEqual(self.backups.read(rollback['id'])['payload'], before)

    def test_failed_backup_stops_restore_before_modifying_data(self):
        preview = self.backups.preview(dict(backup_id=self.backup_then_change()['id']))
        before = self.snapshot()
        with patch.object(self.backups, 'store', side_effect=OSError('synthetic permission denied')):
            with self.assertRaises(OSError):
                self.restore(preview)
        self.assertEqual(self.snapshot(), before)

    def test_empty_backup_needs_explicit_empty_phrase(self):
        other = Library(Path(self.directory.name) / 'empty.sqlite3')
        manager = Backups(other)
        envelope = manager.read(manager.create()['id'])
        preview = self.backups.preview(dict(backup=envelope))
        self.assertEqual(preview['confirm_text'], '恢复为空库')
        with self.assertRaises(Problem):
            self.backups.restore(dict(token=preview['token'], confirm_text='恢复资源库'))
        result = self.restore(preview)
        self.assertEqual(self.library.all(), [])
        self.assertEqual(len(self.backups.read(result['rollback_backup_id'])['payload']['resources']), 1)

    def test_uploaded_backup_text_and_preview_snapshot_cannot_mutate(self):
        envelope = self.backups.read(self.backups.create()['id'])
        preview = self.backups.preview(dict(backup_text=canonical(envelope).decode()))
        self.assertEqual(preview['restored_count'], 1)
        second_preview = self.backups.preview(dict(backup=envelope))
        envelope['payload']['resources'].clear()
        self.restore(second_preview)
        self.assertEqual(len(self.library.all()), 1)

    def test_path_traversal_and_symlink_rejected(self):
        for identity in ['../library.sqlite3', '/tmp/a.json', 'a.json']:
            with self.assertRaises(Problem):
                self.backups.read(identity)
        self.backups.directory.symlink_to(Path(self.directory.name), target_is_directory=True)
        with self.assertRaises(Problem):
            self.backups.create()

    def test_10000_duplicate_candidates_are_bounded_and_selected_only(self):
        html = '<DL><H3>合成大样本</H3><DL>' + '<A HREF="https://example.org/a">同网址不同收藏</A>' * MAX_BOOKMARKS + '</DL></DL>'
        start = time.monotonic()
        preview = self.library.preview(dict(html=html, source='合成浏览器'))
        self.assertEqual(len(preview['candidates']), MAX_BOOKMARKS)
        self.assertEqual(preview['candidates'][-1]['file_duplicate_count'], MAX_BOOKMARKS - 1)
        self.assertLessEqual(len(preview['candidates'][-1]['file_duplicates']), 10)
        self.assertLess(len(canonical(preview)), 15 * 1024 * 1024)
        self.assertLess(time.monotonic() - start, 20)
        result = self.library.commit_import(dict(token=preview['token'], selected=['0', str(MAX_BOOKMARKS-1)], acknowledged=['0', str(MAX_BOOKMARKS-1)]))
        self.assertEqual(result['imported'], 2)
        again = self.library.preview(dict(html=html, source='再次导入'))
        self.assertEqual(again['candidates'][0]['existing_duplicate_count'], 3)

    def test_changed_duplicate_requires_reconfirmation_even_if_acknowledged(self):
        preview = self.library.preview(dict(html='<DL><A HREF="https://example.org/a#anchor">候选</A></DL>', source='公开样本'))
        self.assertIn('规范化', preview['candidates'][0]['existing_duplicates'][0]['reason'])
        self.library.save(dict(self.first, title='预览后修改'), self.first['id'])
        payload = dict(token=preview['token'], selected=['0'], acknowledged=['0'])
        with self.assertRaises(Problem) as context:
            self.library.commit_import(payload)
        self.assertTrue(context.exception.payload['conflicts'][0]['changed_since_preview'])
        self.assertEqual(len(self.library.all()), 1)
        self.assertEqual(self.library.commit_import(payload)['imported'], 1)

    def test_import_failure_midway_rolls_back_and_can_retry(self):
        preview = self.library.preview(dict(html='<DL><A HREF="https://example.org/c">C</A><A HREF="https://example.org/d">D</A></DL>', source='公开测试'))
        original = self.library.insert
        count = []
        def fail_second(*args, **kwargs):
            count.append(1)
            if len(count) == 2:
                raise sqlite3.OperationalError('synthetic import failure')
            return original(*args, **kwargs)
        payload = dict(token=preview['token'], selected=['0','1'])
        with patch.object(self.library, 'insert', side_effect=fail_second):
            with self.assertRaises(sqlite3.Error):
                self.library.commit_import(payload)
        self.assertEqual(len(self.library.all()), 1)
        self.assertEqual(self.library.commit_import(payload)['imported'], 2)

    def test_original_directory_prefix_is_not_ambiguous(self):
        other = self.library.save(dict(title='same display', url='https://example.org/other', folder_path=['书签栏', '设计', '参考']))
        self.library.save(dict(self.first, folder_path=['整理后']), self.first['id'])
        filters = dict(folder_path=json.dumps(['书签栏', '设计/参考']), folder_scope='original')
        self.assertEqual([item['id'] for item in self.library.query(filters)], [self.first['id']])
        self.assertEqual([item['id'] for item in self.library.query(dict(folder_path=json.dumps(['书签栏','设计'])))], [other['id']])


class RecoveryHTTPTests(unittest.TestCase):
    setUp = test_library.HTTPTests.setUp
    tearDown = test_library.HTTPTests.tearDown
    request = test_library.HTTPTests.request

    def test_duplicate_candidates_are_paginated_without_merging(self):
        for number in range(62):
            self.library.save(dict(title='独立收藏 '+str(number), url='https://example.org/same',
                                   source='公开来源', folder_path=['目录 '+str(number)], keep_duplicate=True))
        first = self.request('/api/duplicates?url=https%3A%2F%2Fexample.org%2Fsame&offset=0&limit=50')[1]
        last = self.request('/api/duplicates?url=https%3A%2F%2Fexample.org%2Fsame&offset=50&limit=50')[1]
        self.assertEqual((first['total'],len(first['duplicates']),first['has_more']), (62,50,True))
        self.assertEqual((len(last['duplicates']),last['has_more']), (12,False))
        self.assertEqual(len({item['id'] for item in first['duplicates']+last['duplicates']}),62)

    def test_backup_restore_http_rotates_session_and_paginates(self):
        self.library.seed_demo()
        status, backup, _ = self.request('/api/backups', 'POST', {})
        self.assertEqual(status, 201)
        self.assertEqual(self.request('/api/backups/' + backup['id'])[0], 200)
        self.library.save(dict(title='temporary public', url='https://example.org/new'))
        status, preview, _ = self.request('/api/restore/preview', 'POST', dict(backup_id=backup['id']))
        self.assertEqual(status, 200)
        old_token = self.server.token
        payload = dict(token=preview['token'], confirm_text=preview['confirm_text'])
        status, receipt, _ = self.request('/api/restore/commit', 'POST', payload)
        self.assertEqual(status, 200)
        self.assertEqual(receipt['restored'], 8)
        self.assertNotEqual(old_token, self.server.token)
        self.assertEqual(self.request('/api/resources', 'POST', {}, headers={'X-RainDesign-Token':old_token})[0], 403)
        self.assertTrue(self.request('/api/restore/commit', 'POST', payload)[1]['replayed'])
        status, page, _ = self.request('/api/resources?limit=2&offset=2')
        self.assertEqual((status,page['total'],len(page['resources']),page['has_more']), (200,8,2,True))
        for query in ['limit=-1','limit=5001','offset=bad','offset=-1']:
            self.assertEqual(self.request('/api/resources?'+query)[0],400)
        self.assertEqual(self.request('/api/duplicates?url=https%3A%2F%2Fmobbin.com%2F')[1]['total'],1)
        self.assertEqual(self.request('/api/backups',headers={'Origin':'https://example.org'})[0],403)


if __name__ == '__main__':
    unittest.main()
