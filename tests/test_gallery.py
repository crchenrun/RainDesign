import base64
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from covers import Covers, DEMOS
from directions import candidate_directions
from page_preview import allowed_page
from library import Library, Problem
from visuals import EXAMPLES, gallery, labels_for, studies, update_labels


class GalleryTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name)
        self.database = self.path / 'test.sqlite3'
        self.library = Library(self.database)
        self.covers = Covers(self.database, self.path)
        self.url = 'https://example.org/public'
        self.jpeg = bytes.fromhex('ffd8ffc0000b0801b802d001011100ffda00ffd9')
        self.labels = dict(style='简约', color='蓝色', page_type='首页', scene='文档', note='标题留白')

    def add(self, url, previous=None):
        return self.covers.update(dict(url=url, jpeg=base64.b64encode(self.jpeg).decode(), kind='page', previous=previous))

    def index(self, private=True, **filters):
        return gallery(self.covers, self.library, filters, private=private)['images']

    def test_empty_gallery_is_read_only(self):
        self.assertEqual(self.index(), [])
        self.assertFalse(self.covers.path.exists())
        for entry in EXAMPLES.values():
            self.assertEqual(labels_for(entry)['color'], entry['color'])

    def test_demo_exact_scope_and_no_implicit_capture(self):
        identity = 'shadcn-dashboard'
        url = DEMOS[identity]
        (self.path / (identity + '.jpg')).write_bytes(self.jpeg)
        self.assertEqual(self.covers.index()['sites'], {})
        with self.assertRaises(Problem):
            allowed_page(url)
        self.library.save(dict(title='其他入口', url=url + '?view=full'))
        self.assertFalse(self.index(False))
        self.assertFalse(self.covers.illustrated(self.library.all()))
        self.library.save(dict(title='演示页', url=url))
        self.assertEqual(len(self.covers.illustrated(self.library.all())), 1)
        item, = self.index(False, kind='demo')
        self.assertEqual((item['url'], item['status']), (url, 'unlabeled'))
        self.assertNotIn('directions', item['labels'])

    def test_multi_direction_revision_and_export(self):
        self.add(self.url)
        item = self.index()[0]
        for invalid in ['AI 产品', ['AI 产品'] * 2, ['未定义'], [{}]]:
            with self.assertRaises(Problem):
                update_labels(self.covers, dict(item, labels=dict(self.labels, directions=invalid)))
        labels = dict(self.labels, directions=['AI 产品', 'SaaS 官网'])
        update_labels(self.covers, dict(item, labels=labels))
        self.assertEqual(self.index(False, direction='ai'), [])
        self.library.save(dict(title='样例', url=self.url))
        exported, = self.index(False, direction='saas', q='ai 产品')
        self.assertEqual(exported['labels'], labels)
        self.assertEqual(self.index(False, direction='ai', intent='SaaS 官网', strict='1')[0]['id'], item['id'])
        self.assertEqual(self.index(direction='system'), [])
        with self.assertRaises(Problem):
            self.index(direction='unrecognized')
        update_labels(self.covers, dict(self.index()[0], reset=True))
        self.assertEqual(self.index(direction='saas'), [])

    def test_candidate_evidence_is_separate_from_urls(self):
        card = dict(url='https://notmobbin.com/dashboard?tag=AI', title='Mail', tags=[], folder_path=[])
        self.assertEqual(candidate_directions(card), {})
        evidence = candidate_directions(dict(card, url='https://mobbin.com/x', title='AI 工具', tags=['仪表盘'],
                                             folder_path=['收藏栏', '设计系统']))
        self.assertEqual(evidence, dict(ai='标题 · AI', mobile='域名 · mobbin.com', dashboard='标签 · 仪表盘',
                                        system='目录 · 设计系统'))

    def test_studies_only_reference_expected_public_images(self):
        self.library.save(dict(title='不应进入专题', url=self.url))
        self.add(self.url)
        catalog = studies(self.covers)
        self.assertTrue(all(not ref['key'] for ref in catalog['references'].values()))
        self.assertNotIn(self.url, str(catalog))
        for study in catalog['studies']:
            identities = [entry[0] for step in study['steps'] for entry in step['refs']]
            self.assertEqual(len(study['steps']), 3)
            self.assertEqual(len(identities), 6)
            self.assertEqual(len(set(identities)), len(identities))
        identity = 'shadcn-dashboard'
        path = self.path / (identity + '.jpg')
        path.write_bytes(self.jpeg)
        self.assertIsNone(studies(self.covers)['references'][identity]['key'])
        key = self.index()[-1]['image_key']
        with patch.dict(EXAMPLES[identity], digest=key.split(':')[1]):
            self.assertEqual(studies(self.covers)['references'][identity]['key'], key)
            path.write_bytes(self.jpeg[:-2] + b'replaced' + self.jpeg[-2:])
            self.assertIsNone(studies(self.covers)['references'][identity]['key'])

    def test_revision_reset_and_restart(self):
        self.add(self.url)
        item = self.index()[0]
        record = dict(item, labels=self.labels)
        result = update_labels(self.covers, record)
        restarted = Covers(self.database, self.path)
        saved = gallery(restarted, Library(self.database), {}, private=True)['images'][0]
        self.assertEqual(saved['labels'], self.labels)
        self.assertEqual(saved['status'], 'confirmed')
        self.assertEqual(saved['revision'], result['revision'])
        with self.assertRaisesRegex(Problem, '另一窗口'):
            update_labels(self.covers, record)
        update_labels(restarted, dict(saved, reset=True))
        self.assertEqual(self.index()[0]['status'], 'unlabeled')
        with self.assertRaises(Problem):
            update_labels(self.covers, record)

    def test_matching_uses_whole_url_and_keeps_duplicate_resources(self):
        self.add(self.url)
        self.add(self.url + '#part')
        self.add(self.url + '?other=1')
        self.add('https://example.org')
        self.assertEqual(self.index(False), [])
        self.library.save(dict(title='A', url=self.url))
        self.library.save(dict(title='B', url=self.url, keep_duplicate=True))
        self.library.save(dict(title='C', url='https://example.org'))
        linked = self.index(False)
        self.assertEqual({item['url'] for item in linked}, {self.url, 'https://example.org'})
        self.assertEqual(sorted(len(item['resources']) for item in linked), [1, 2])
        self.assertTrue(all('revision' not in item and 'image_key' not in item for item in linked))

    def test_filter_by_all_facets_and_note(self):
        self.library.save(dict(title='测试', url=self.url))
        self.add(self.url)
        update_labels(self.covers, dict(self.index()[0], labels=self.labels))
        query = dict(kind='page', style='简约', color='蓝色', page_type='首页', scene='文档', q='测试 留白', status='confirmed')
        self.assertEqual(len(self.index(False, **query)), 1)
        for key in query:
            self.assertEqual(self.index(False, **dict(query, **{key:'不匹配'})), [])

    def test_replacement_removal_and_invalid_values(self):
        self.add(self.url)
        item = dict(self.index()[0], labels=self.labels)
        for bad in [None, {}, dict(self.labels, color='无效'), dict(self.labels, scene='A'*33),
                    dict(self.labels, note='A'*501), dict(self.labels, style='A\nB')]:
            with self.assertRaises(Problem):
                update_labels(self.covers, dict(item, labels=bad))
        with self.assertRaises(Problem):
            update_labels(self.covers, dict(item, image_key='../'))
        update_labels(self.covers, item)
        self.add(self.url, item['id'])
        self.assertEqual(self.index()[0]['labels'], {})
        with self.assertRaisesRegex(Problem, '原图已变化'):
            update_labels(self.covers, item)
        self.covers.update(dict(url=self.url, previous=self.index()[0]['id'], remove=True))
        self.assertEqual(self.index(), [])

    def test_site_suggestions_bound_to_content(self):
        host = 'mobbin.com'
        image = self.path / (host + '.jpg')
        image.write_bytes(self.jpeg)
        self.library.save(dict(title='同站内页', url='https://mobbin.com/page'))
        self.assertEqual(self.index(False), [])
        key = self.index()[0]['image_key']
        with patch.dict(EXAMPLES, {host:dict(self.labels, title='Mobbin', digest=key.split(':')[1])}):
            first = self.index()[0]
            self.assertEqual(first['status'], 'suggested')
            update_labels(self.covers, dict(first, labels=dict(self.labels, color='紫色')))
            self.assertEqual(self.index()[0]['labels']['color'], '紫色')
            update_labels(self.covers, dict(self.index()[0], reset=True))
            self.assertEqual(self.index()[0]['labels']['color'], '蓝色')
            image.write_bytes(self.jpeg + b'changed')
            self.assertEqual(self.index(), [])
            image.write_bytes(self.jpeg[:-2] + b'changed' + self.jpeg[-2:])
            self.assertEqual(self.index()[0]['status'], 'unlabeled')
            with self.assertRaisesRegex(Problem, '已更换'):
                update_labels(self.covers, first)
