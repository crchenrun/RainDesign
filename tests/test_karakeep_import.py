import copy
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from backups import Backups
from library import Library, Problem


def export_sample():
    return dict(lists=[
        dict(id='root', name='设计 / 工作', parentId=None, type='manual'),
        dict(id='child', name='界面', parentId='root', type='manual'),
        dict(id='other', name='研究', parentId=None, type='manual'),
    ], bookmarks=[
        dict(title='公开设计文档', content=dict(type='link', url='https://example.org/design'),
             tags=['UI'], lists=['child', 'other'], createdAt=1700000000, note='保留笔记', archived=True),
        dict(title='另一份收藏', content=dict(type='link', url='https://example.org/design'),
             tags=['UX'], lists=['child'], createdAt=1700000010, note=None),
        dict(title='文字笔记', content=dict(type='text', text='不是网址'), tags=[], lists=[]),
    ])


class KarakeepImportTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.database = Path(self.directory.name) / 'test.sqlite3'
        self.library = Library(self.database)

    def tearDown(self):
        self.directory.cleanup()

    def preview(self, document=None, **changes):
        body = dict(format='karakeep', content=json.dumps(export_sample() if document is None else document),
                    filename='public-synthetic.json', source='Karakeep · 合成测试')
        body.update(changes)
        return self.library.preview(body)

    def commit(self, preview, selected, acknowledged=None):
        return self.library.commit_import(dict(token=preview['token'], selected=selected, acknowledged=acknowledged or []))

    def test_preview_is_readonly_and_expands_memberships_without_merging(self):
        before = self.database.read_bytes()
        preview = self.preview()
        self.assertEqual(self.database.read_bytes(), before)
        self.assertEqual(preview['format'], 'karakeep')
        self.assertEqual(preview['input_count'], 3)
        self.assertEqual(len(preview['candidates']), 4)
        rows = preview['candidates']
        self.assertEqual(rows[0]['folder_path'], ['设计 / 工作', '界面'])
        self.assertEqual(rows[1]['folder_path'], ['研究'])
        self.assertEqual(rows[0]['tags'], ['UI'])
        self.assertEqual(rows[2]['tags'], ['UX'])
        self.assertEqual(rows[0]['file_duplicate_count'], 2)
        self.assertIn('文字', rows[3]['error'])
        self.assertTrue(preview['warnings'])

    def test_selection_duplicate_confirmation_and_replay(self):
        preview = self.preview()
        with self.assertRaises(Problem):
            self.commit(preview, ['0', '1'])
        self.assertEqual(self.library.all(), [])
        receipt = self.commit(preview, ['0', '1'], ['0', '1'])
        self.assertEqual(receipt['imported'], 2)
        self.assertEqual(len(set(receipt['resource_ids'])), 2)
        saved = self.library.get(receipt['resource_ids'][0])
        self.assertEqual(saved['provenance']['kind'], 'karakeep_json')
        self.assertEqual(saved['provenance']['external']['list_path_ids'], ['root', 'child'])
        self.assertEqual(saved['provenance']['external']['archived'], True)
        self.assertEqual(saved['provenance']['bookmark_added_at'], 1700000000)
        self.assertTrue(Library(self.database).commit_import(dict(token=preview['token'], selected=['0', '1']))['replayed'])

    def test_repeat_import_preserves_existing_and_requires_reconfirmation(self):
        first = self.preview()
        self.commit(first, ['0'], ['0'])
        before = self.library.all()
        second = self.preview()
        self.assertEqual(second['candidates'][0]['existing_duplicate_count'], 1)
        with self.assertRaises(Problem):
            self.commit(second, ['0'])
        self.commit(second, ['0'], ['0'])
        self.assertEqual(self.library.get(before[0]['id']), before[0])
        self.assertEqual(len(self.library.all()), 2)

    def test_backup_restore_search_and_edit_preserve_provenance(self):
        receipt = self.commit(self.preview(), ['0', '1'], ['0', '1'])
        saved = self.library.get(receipt['resource_ids'][0])
        changed = self.library.save(dict(saved, source='整理后', folder_path=['新目录']), saved['id'])
        self.assertEqual(changed['provenance'], saved['provenance'])
        self.assertEqual(len(self.library.query(dict(folder_path=json.dumps(['设计 / 工作']), folder_scope='original'))), 1)
        self.assertEqual(len(self.library.query(dict(q='合成测试'))), 2)
        manager = Backups(self.library)
        backup = manager.create()
        self.library.save(dict(title='后来添加', url='https://example.org/later'))
        restore = manager.preview(dict(backup_id=backup['id']))
        result = manager.restore(dict(token=restore['token'], confirm_text=restore['confirm_text']))
        self.assertEqual(len(Library(self.database).all()), 2)
        self.assertEqual(self.library.get(saved['id'])['provenance'], saved['provenance'])
        self.assertEqual(len(manager.read(result['rollback_backup_id'])['payload']['resources']), 3)

    def test_mid_import_failure_rolls_back_resources_and_receipt(self):
        preview = self.preview()
        original_insert = self.library.insert
        def failing_insert(resource, connection, provenance=None):
            result = original_insert(resource, connection, provenance)
            if provenance['external']['list_id'] == 'other':
                raise sqlite3.OperationalError('synthetic failure')
            return result
        with patch.object(self.library, 'insert', side_effect=failing_insert):
            with self.assertRaises(sqlite3.Error):
                self.commit(preview, ['0', '1'], ['0', '1'])
        self.assertEqual(self.library.all(), [])
        self.assertEqual(self.commit(preview, ['0', '1'], ['0', '1'])['imported'], 2)

    def test_invalid_membership_never_falls_back_to_root(self):
        for membership in [['missing'], ['child', 'child'], 'child', [False]]:
            document = export_sample()
            document['bookmarks'][0]['lists'] = membership
            preview = self.preview(document)
            self.assertIsNotNone(preview['candidates'][0]['error'])
            with self.assertRaises(Problem):
                self.commit(preview, ['0'], ['0'])
            self.assertEqual(self.library.all(), [])

    def test_list_graph_errors_reject_entire_preview(self):
        documents = []
        for parent in ['missing', 'child']:
            document = export_sample()
            document['lists'][0]['parentId'] = parent
            documents.append(document)
        document = export_sample()
        document['lists'].append(copy.deepcopy(document['lists'][0]))
        documents.append(document)
        document = export_sample()
        document['lists'] = [dict(id=str(index), name='目录', parentId=str(index-1) if index else None) for index in range(65)]
        documents.append(document)
        for document in documents:
            with self.assertRaises(Problem):
                self.preview(document)
        self.assertEqual(self.library.all(), [])

    def test_strict_json_schema_format_and_size(self):
        for content in ['{', '{"bookmarks":[],"bookmarks":[]}', '{"bookmarks":NaN}', '[1]', '"text"', '{"resources":[]}']:
            with self.assertRaises(Problem):
                self.preview(content=content)
        with self.assertRaises(Problem):
            self.preview(format='guess')
        with self.assertRaises(Problem):
            self.preview(content=' ' * (8 * 1024 * 1024 + 1))
        with self.assertRaises(Problem):
            self.preview(dict(bookmarks=[{}] * 10001))

    def test_invalid_rows_are_visible_and_unselectable(self):
        mutations = [dict(content=dict(type='link', url='javascript:alert(1)')),
                     dict(title='x' * 301), dict(tags=['x'] * 31), dict(createdAt=True),
                     dict(createdAt=1e100), dict(archived='yes'), dict(note={'bad':1}), dict(unknown='field')]
        for mutation in mutations:
            document = export_sample()
            document['bookmarks'][0].update(mutation)
            preview = self.preview(document)
            self.assertIsNotNone(preview['candidates'][0]['error'], mutation)
            with self.assertRaises(Problem):
                self.commit(preview, ['0'], ['0'])
        self.assertEqual(self.library.all(), [])

    def test_root_empty_export_and_smart_list_notice(self):
        document = export_sample()
        document['bookmarks'] = [dict(title=None, content=dict(type='link', url='https://example.org/'), tags=[])]
        preview = self.preview(document)
        self.assertEqual(preview['candidates'][0]['folder_path'], [])
        self.assertEqual(preview['candidates'][0]['title'], 'https://example.org/')
        self.assertTrue(preview['warnings'])
        self.assertEqual(self.preview(dict(bookmarks=[]))['candidates'], [])
        document = export_sample()
        document['lists'][1].update(type='smart', query='tag:UI')
        preview = self.preview(document)
        self.assertIn('智能', ' '.join(preview['warnings']))
        self.commit(preview, ['0'], ['0'])
        self.assertEqual(self.library.all()[0]['provenance']['external']['list']['query'], 'tag:UI')

    def test_expansion_limit_is_not_silently_truncated(self):
        document = export_sample()
        document['bookmarks'] = [document['bookmarks'][0]] * 5001
        with self.assertRaises(Problem) as context:
            self.preview(document)
        self.assertEqual(context.exception.status, 413)
        self.assertEqual(self.library.all(), [])

    def test_ten_thousand_rows_commit_backup_and_restore(self):
        document = dict(bookmarks=[dict(title='合成条目 %s' % index,
                        content=dict(type='link', url='https://example.org/public/%s' % index),
                        tags=[], lists=[], createdAt=1700000000) for index in range(10000)])
        preview = self.preview(document)
        self.assertEqual(len(preview['candidates']), 10000)
        receipt = self.commit(preview, [str(index) for index in range(10000)])
        self.assertEqual(receipt['imported'], 10000)
        backups = Backups(self.library)
        envelope = backups.read(backups.create()['id'])
        other = Library(Path(self.directory.name) / 'restored.sqlite3')
        restore_manager = Backups(other)
        restore = restore_manager.preview(dict(backup=envelope))
        restore_manager.restore(dict(token=restore['token'], confirm_text=restore['confirm_text']))
        self.assertEqual(sorted(other.all(), key=lambda row: row['id']),
                         sorted(self.library.all(), key=lambda row: row['id']))

    def test_extreme_numbers_unicode_and_metadata_do_not_crash(self):
        for value in [10 ** 500, float('inf')]:
            document = export_sample()
            document['bookmarks'][0]['createdAt'] = value
            if value == float('inf'):
                with self.assertRaises(Problem):
                    self.preview(document)
            else:
                self.assertIsNotNone(self.preview(document)['candidates'][0]['error'])
        document = export_sample()
        document['bookmarks'][0]['title'] = chr(0xd800)
        result = self.preview(document)
        self.assertIsNotNone(result['candidates'][0]['error'])
        json.dumps(result, ensure_ascii=False).encode('utf-8')
        with self.assertRaises(Problem):
            self.preview(content=chr(0xd800))
        document = export_sample()
        document['lists'][1].update(query='字' * 20000, description='字' * 20000)
        self.assertIn('过大', self.preview(document)['candidates'][0]['error'])

    def test_expanded_metadata_has_a_total_memory_budget(self):
        document = export_sample()
        document['lists'][1].update(query='x' * 20000, description='x' * 20000)
        document['bookmarks'][0]['lists'] = ['child']
        document['bookmarks'] = [document['bookmarks'][0]] * 500
        self.assertLess(len(json.dumps(document).encode()), 8 * 1024 * 1024)
        with self.assertRaises(Problem) as context:
            self.preview(document)
        self.assertEqual(context.exception.status, 413)
        self.assertEqual(self.library.all(), [])
