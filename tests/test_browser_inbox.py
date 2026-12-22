import json
import plistlib
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

from backups import Backups
from browser_inbox import BrowserInbox
from capture_bookmarks import capture, tree_rows
from library import Library, Problem
from page_preview import resolve_target


class InboxTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.home = Path(temporary.name).resolve()
        self.support = self.home / 'Library/Application Support'
        self.database = self.home / 'private.sqlite3'
        self.library = Library(self.database)
        self.inbox = BrowserInbox(self.database)
        self.chrome = self.support / 'Google/Chrome/Default/Bookmarks'
        self.chrome.parent.mkdir(parents=True)
        self.document = dict(roots=dict(bar=dict(type='folder', name='书签栏', children=[
            dict(type='folder', name='设计 / 参考', children=[
                dict(type='url', name='公开资源', url='https://example.org/design', id='31')]),
            dict(type='url', name='另一条', url='https://example.com/')
        ])))
        self.chrome.write_text(json.dumps(self.document))

    def collect(self):
        capture(self.home, self.inbox)
        return self.inbox.listing()['batches'][0]['id']

    def test_dia_only_reads_current_bookmarks_across_profiles(self):
        for profile in ('Default', 'Profile 5', 'Profile 21'):
            directory = self.support / 'Dia/User Data' / profile
            directory.mkdir(parents=True)
            for filename in ('Bookmarks.bak', 'EncryptedBookmarks2'):
                (directory / filename).write_text(json.dumps(self.document))
            if profile != 'Profile 21':
                (directory / 'Bookmarks').write_text(json.dumps(self.document))
        result = capture(self.home, self.inbox, only_browser='Dia')
        self.assertEqual(result['bookmarks'], 4)
        batches = self.inbox.listing()['batches']
        self.assertEqual([batch['source'] for batch in batches], ['Dia · Default', 'Dia · Profile 5'])
        for batch in batches:
            row = self.inbox.read(batch)['rows'][0]
            self.assertEqual(row['external']['browser'], 'Dia')
            self.assertEqual(row['external']['profile'], batch['profile'])
            self.assertEqual(row['folder_path'], ['书签栏', '设计 / 参考'])
        self.assertEqual(self.library.all(), [])

    def test_long_bookmark_title_preserves_original_and_checks_url(self):
        title = '设计' * 200
        self.document['roots']['bar']['children'] = [
            dict(type='url', name=title, url='https://example.com/'),
            dict(type='url', name=title, url='https://example.org/?token=private')]
        self.chrome.write_text(json.dumps(self.document))
        self.collect()
        rows = self.inbox.read(self.inbox.listing()['batches'][0])['rows']
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['title'], title[:299] + '…')
        self.assertEqual(rows[0]['external']['original_title'], title)

    def test_bulk_links_resolve_only_saved_resources_and_separators(self):
        identity = self.collect()
        resource = self.library.save(dict(title='已有资源', url='https://example.org/design'))
        receipt = dict(inbox_positions={identity:[resource['id'], 'separator']})
        with closing(self.library.connect()) as connection, connection:
            connection.execute('INSERT INTO imports VALUES (?, ?, ?)',
                               ('inbox-bulk-test', '[]', json.dumps(receipt)))
        summary = self.inbox.summary(self.library)['batches'][0]
        self.assertEqual((summary['imported'], summary['archived']), (1, 1))
        self.assertFalse(self.inbox.gallery(self.library)['cards'])
        self.assertTrue(self.inbox.preview(self.library, identity)['candidates'][1]['separator'])
        with closing(self.library.connect()) as connection, connection:
            connection.execute('DELETE FROM resources WHERE id=?', (resource['id'],))
        self.assertEqual(len(self.inbox.gallery(self.library)['cards']), 1)

    def test_correct_and_import_only_after_confirmation(self):
        identity = self.collect()
        original = self.inbox.path(identity).read_bytes()
        rows = self.inbox.gallery(self.library)['cards']
        item = dict(rows[0], previous=None)
        old = self.inbox.preview(self.library, identity)
        self.inbox.correct(self.library, [item], '品牌平面')
        self.assertEqual(self.inbox.path(identity).read_bytes(), original)
        self.assertFalse(self.library.all())
        with self.assertRaisesRegex(Problem, '分类已变化'):
            self.library.commit_import(dict(token=old['token'], use_topics=True, selected=['0']), self.inbox.corrections)
        restarted = BrowserInbox(self.database)
        card = restarted.gallery(self.library)['cards'][0]
        self.assertEqual((card['topic'], card['evidence']), ('品牌平面', 'manual'))
        fresh = restarted.preview(self.library, identity)
        request = dict(token=fresh['token'], selected=['0'], use_topics=True)
        self.library.commit_import(request, restarted.corrections)
        self.assertTrue(Library(self.database).commit_import(request, restarted.corrections)['replayed'])
        saved = self.library.all()[0]
        self.assertEqual(saved['category'], '品牌平面')
        self.assertEqual(saved['provenance']['folder_path'], ['书签栏', '设计 / 参考'])
        with self.assertRaises(Problem):
            restarted.correct(self.library, [dict(item, previous='品牌平面')], '设计系统')

    def test_atomic_corrections_and_reset(self):
        identity = self.collect()
        rows = [dict(item, previous=None) for item in self.inbox.gallery(self.library)['cards']]
        self.inbox.correct(self.library, rows[1:], '字体排版')
        with self.assertRaises(Problem):
            self.inbox.correct(self.library, rows, '体验研究')
        self.assertEqual(list(self.inbox.corrections().values()), ['字体排版'])
        self.inbox.correct(self.library, [dict(rows[1], previous='字体排版')], '')
        self.assertEqual(self.inbox.corrections(), {})
        self.inbox.correct(self.library, rows, '体验研究')
        preview = self.inbox.preview(self.library, identity)
        self.library.commit_import(dict(token=preview['token'], selected=['0']), self.inbox.corrections)
        self.assertEqual(self.library.all()[0]['category'], '未分类')

    def test_invalid_correction_references(self):
        self.collect()
        item = dict(self.inbox.gallery(self.library)['cards'][0], previous=None)
        for invalid in [dict(url='https://example.net/'), dict(snapshot_index=False), dict(snapshot_id='../')]:
            with self.assertRaises(Problem):
                self.inbox.correct(self.library, [dict(item, **invalid)], '体验研究')
        with self.assertRaises(Problem):
            self.inbox.correct(self.library, [item], 'unknown')
        self.assertFalse(self.inbox.choices.exists())
        self.inbox.choices.symlink_to(self.database)
        with self.assertRaises(Problem):
            self.inbox.correct(self.library, [item], '设计工具')

    def test_nested_review_and_restart(self):
        before = self.database.read_bytes()
        original = self.chrome.read_bytes()
        identity = self.collect()
        self.assertNotIn('example.org', json.dumps(self.inbox.summary(self.library)))
        gallery = self.inbox.gallery(self.library)['cards']
        self.assertEqual(gallery[0]['design_hint'], '目录 · 设计')
        self.assertEqual(gallery[1]['folder_path'], ['书签栏'])
        preview = self.inbox.preview(self.library, identity)
        self.assertEqual(self.database.read_bytes(), before)
        self.assertEqual(self.chrome.read_bytes(), original)
        request = dict(token=preview['token'], selected=['0'])
        self.library.commit_import(request)
        restarted = Library(self.database)
        self.assertTrue(restarted.commit_import(request)['replayed'])
        self.assertEqual(self.inbox.summary(restarted)['batches'][0]['imported'], 1)
        self.assertEqual(len(self.inbox.gallery(restarted)['cards']), 1)
        original = restarted.all()[0]['provenance']
        self.assertEqual(original['kind'], 'browser_bookmarks')
        self.assertEqual(original['folder_path'], ['书签栏', '设计 / 参考'])
        self.assertEqual(original['external']['node_id'], '31')
        second = self.inbox.preview(restarted, identity)
        self.assertTrue(second['candidates'][0]['imported'])
        with self.assertRaises(Problem):
            restarted.commit_import(dict(token=second['token'], selected=['0']))

    def test_snapshot_preview_targets_exact_row(self):
        url = 'https://www.w3.org/WAI/'
        self.document['roots']['bar']['children'][0]['children'][0]['url'] = url
        self.chrome.write_text(json.dumps(self.document))
        identity = self.collect()
        target = dict(snapshot_id=identity,snapshot_index=0,url=url,confirmed=True)
        self.assertEqual(resolve_target(self.library,self.inbox,target),url)
        for index in (1, -1, False, '0', 2):
            with self.assertRaises(Problem):
                resolve_target(self.library,self.inbox,dict(target,snapshot_index=index))
        self.assertFalse(self.library.all())

    def test_safari_cross_batch(self):
        safari = self.home / 'Library/Safari/Bookmarks.plist'
        safari.parent.mkdir()
        leaf = dict(WebBookmarkType='WebBookmarkTypeLeaf', URLString='https://example.org/design/#top',
                    URIDictionary=dict(title='Safari 标题'))
        safari.write_bytes(plistlib.dumps(dict(WebBookmarkType='WebBookmarkTypeList', Children=[
            dict(WebBookmarkType='WebBookmarkTypeProxy'),
            dict(WebBookmarkType='WebBookmarkTypeList', Title='参考', Children=[leaf])
        ]), fmt=plistlib.FMT_BINARY))
        preview = self.inbox.preview(self.library, self.collect())
        first = preview['candidates'][0]
        self.assertEqual(first['other_batches'], 1)
        self.assertIn('规范化', first['other_examples'][0]['reason'])
        self.assertEqual(first['other_examples'][0]['folder_path'], ['参考'])
        cards = self.inbox.gallery(self.library)['cards']
        self.assertEqual(cards[0]['comparison_group'], cards[1]['comparison_group'])
        self.assertNotEqual(cards[0]['comparison_group'], cards[2]['comparison_group'])
        request = dict(token=preview['token'], selected=['0', '1'])
        with self.assertRaises(Problem):
            self.library.commit_import(request)
        self.assertEqual(self.library.all(), [])
        self.assertEqual(self.library.commit_import(dict(request, acknowledged=['0']))['imported'], 2)

    def test_topic_opt_in_and_replay(self):
        self.document['roots']['bar']['children'][0]['children'][0]['name'] = '设计系统'
        self.document['roots']['bar']['children'][1]['name'] = '配色'
        self.chrome.write_text(json.dumps(self.document))
        identity = self.collect()
        cards = self.inbox.gallery(self.library)['cards']
        self.assertEqual(cards[0]['topic'], '设计系统')
        preview = self.inbox.preview(self.library, identity)
        self.assertEqual(preview['candidates'][0]['topic'], cards[0]['topic'])
        request = dict(token=preview['token'], selected=['0'])
        self.library.commit_import(request)
        self.assertEqual(self.library.all()[0]['category'], '未分类')
        with self.assertRaises(Problem):
            self.library.commit_import(dict(request, use_topics=True))
        preview = self.inbox.preview(self.library, identity)
        request = dict(token=preview['token'], selected=['1'], use_topics=True)
        self.library.commit_import(request)
        self.assertTrue(self.library.commit_import(request)['replayed'])
        self.assertEqual(self.library.query({'category':'色彩搭配'})[0]['title'], '配色')
        backups = Backups(self.library)
        saved = backups.create()
        plan = backups.preview(dict(backup_id=saved['id']))
        self.assertEqual(plan['unchanged'], 2)

    def test_firefox_bookmarks_only(self):
        firefox = self.support / 'Firefox/Profiles/synthetic/places.sqlite'
        firefox.parent.mkdir(parents=True)
        with closing(sqlite3.connect(firefox)) as connection:
            connection.executescript("""
                CREATE TABLE moz_bookmarks(id,type,parent,position,title,dateAdded,guid,fk);
                CREATE TABLE moz_places(id,url);
                INSERT INTO moz_places VALUES (1,'https://example.net/'),(2,'https://unused.example.net/');
                INSERT INTO moz_bookmarks VALUES
                (1,2,0,0,NULL,0,'root________',NULL),(2,2,1,0,NULL,0,'toolbar_____',NULL),
                (3,2,2,1,'子目录',0,'child',NULL),(4,1,3,0,'字体',0,'test',1),
                (5,2,1,0,NULL,0,'tags________',NULL),(6,2,5,0,'参考',0,'tag',NULL),
                (7,1,6,0,NULL,0,'tagged',1);
            """)
        before = firefox.read_bytes()
        self.collect()
        cards = self.inbox.gallery(self.library)['cards']
        self.assertEqual(firefox.read_bytes(), before)
        self.assertEqual(len(cards), 3)
        self.assertNotIn('unused', json.dumps(cards))
        self.assertEqual(cards[0]['tags'], ['参考'])
        self.assertEqual(cards[0]['folder_path'], ['书签工具栏', '子目录'])

    def test_exclusions_and_invalid_source(self):
        for url in ('javascript:alert(1)', 'https://test:example@example.org/', 'https://example.org/#access_token=secret',
                    'https://example.org/?%74oken=secret', ['bad']):
            self.document['roots']['bar']['children'].append(dict(type='url', name='excluded', url=url))
        self.chrome.write_text(json.dumps(self.document))
        bad = self.support / 'Microsoft Edge/Default/Bookmarks'
        bad.parent.mkdir(parents=True)
        bad.write_text('invalid')
        result = capture(self.home, self.inbox)
        self.assertEqual(result['bookmarks'], 2)
        self.assertEqual(result['results'][1]['status'], 'unavailable')
        for file in self.inbox.directory.glob('*.json'):
            self.assertNotIn('excluded', file.read_text())
            self.assertEqual(file.stat().st_mode & 0o777, 0o600)
        self.assertEqual(self.inbox.directory.stat().st_mode & 0o777, 0o700)
        with self.assertRaises(Problem):
            tree_rows(dict(roots=dict(bar=42)), 'Edge', 'Default')

    def test_batch_limits_and_integrity(self):
        self.document['roots']['bar']['children'] = [dict(type='url', name='灵感', url='https://example.org/')]*1001
        self.chrome.write_text(json.dumps(self.document))
        identity = self.collect()
        self.assertEqual([batch['count'] for batch in self.inbox.listing()['batches']], [1000, 1])
        first = self.inbox.preview(self.library, identity)['candidates'][0]
        self.assertEqual((first['file_duplicate_count'], first['other_batches']), (999, 1))
        self.inbox.path(identity).write_bytes(b'{}')
        for invalid in (identity, '../invalid', 'a'*32, None):
            with self.assertRaises(Problem):
                self.inbox.preview(self.library, invalid)
        with self.assertRaises(Problem):
            self.inbox.gallery(self.library)

    def test_failed_staging(self):
        self.collect()
        before = {path: path.read_bytes() for path in self.inbox.directory.iterdir()}
        with patch('browser_inbox.os.replace', side_effect=OSError('synthetic failure')), self.assertRaises(OSError):
            self.collect()
        self.assertEqual(before, {path: path.read_bytes() for path in self.inbox.directory.iterdir()})

    def test_rollback_and_restore(self):
        identity = self.collect()
        preview = self.inbox.preview(self.library, identity)
        request = dict(token=preview['token'], selected=['0','1'])
        original = self.library.insert
        def fail_second(resource, connection, provenance):
            if resource['title'] == '另一条':
                raise sqlite3.Error('synthetic failure')
            return original(resource, connection, provenance)
        with patch.object(self.library, 'insert', fail_second), self.assertRaises(sqlite3.Error):
            self.library.commit_import(request)
        self.assertEqual(self.library.all(), [])
        backups = Backups(self.library)
        empty = backups.create()
        self.library.commit_import(request)
        state = self.library.all()
        def restore(identity):
            plan = backups.preview(dict(backup_id=identity))
            return backups.restore(plan)
        rollback = restore(empty['id'])
        self.assertEqual(len(self.inbox.gallery(self.library)['cards']), 2)
        restore(rollback['rollback_backup_id'])
        self.assertCountEqual(self.library.all(), state)
        self.assertEqual(self.inbox.gallery(self.library)['cards'], [])
