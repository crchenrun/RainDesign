import base64
import io
import json
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

from knowledge import Sources
from library import Library, Problem
from server import LocalServer
from task_search import LIMIT, conditions, download, preview, search
from visuals import update_labels


class TaskTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.library = Library(self.root / 'sample.sqlite3')
        self.server = LocalServer(0, self.library)
        self.addCleanup(self.server.server_close)
        self.server.covers.public = self.root
        self.query = '我要设计一个 B 端订单退款后台'

    def lookup(self, query=None, strict=False):
        return search(self.server, dict(query=query or self.query, strict=strict))['groups']

    def picture(self, previous=None):
        content = bytes.fromhex('ffd8ffc0000b0801b802d001011100ffda00ffd9')
        result = self.server.covers.update(dict(url='https://example.org/private?key=secret', previous=previous,
                                           jpeg=base64.b64encode(content).decode()))
        key = result['id']
        update_labels(self.server.covers, dict(id=key, image_key=key, revision='', labels=dict(
            style='简洁', color='黑白', scene='订单退款', page_type='后台', note='私人图片笔记')))
        return key, content

    def select(self, *groups, **options):
        rows = self.lookup()
        return dict(query=self.query, selection=[{key: rows[group]['items'][0][key] for key in ('id', 'stamp')}
                                                 for group in groups], **options)

    def test_task_conditions(self):
        self.assertEqual(conditions(dict(query=self.query))['terms'], ['后台', '订单', '退款'])
        self.assertEqual(conditions(dict(query='设计系统表单组件'))['terms'], ['设计系统', '表单', '组件'])
        self.assertEqual(conditions(dict(query='会员权益领取页面'))['terms'], ['会员', '权益', '领取'])
        self.assertEqual(conditions(dict(query='ＡＩ 对话，不要插画'))['excluded'], ['插画'])
        self.assertEqual(conditions(dict(query='生成式 AI 工具'))['terms'], ['AI', '工具'])
        for query in ['', '设计一个', '后台不要后台', '不要插画', '订单不要', '退款' * 81, '\ud800']:
            with self.assertRaises(Problem):
                conditions(dict(query=query))
        with self.assertRaises(Problem):
            conditions(dict(query='订单', strict='false'))

    def test_read_only_sources_no_private_library_scan(self):
        with patch.object(self.library, 'all', side_effect=AssertionError):
            groups = self.lookup()
        self.assertEqual(groups['cases']['total'], 1)
        case = groups['cases']['items'][0]
        self.assertEqual(case['id'], 'builtin:dashboard')
        self.assertTrue(case['href'].endswith('&step=3'))
        self.assertEqual(case['focus_step'], 3)
        self.assertEqual([step['number'] for step in case['steps']], [1, 2, 3])
        self.assertFalse(any(store.path.exists() for store in [self.server.covers, self.server.boards,
                                                               self.server.my_studies, self.server.knowledge]))
        self.assertFalse(any(bucket['total'] for bucket in self.lookup('找不到的词987').values()))

    def test_sites_and_filters(self):
        self.library.save(dict(title='退款后台', tags=['订单'], url='https://example.org/private?secret=1',
                               description='私人原始描述', folder_path=['私人文件夹']))
        self.library.save(dict(title='后台插画', tags=[], url='https://example.org/other'))
        matches = self.lookup()['sites']
        self.assertEqual(matches['total'], 1)
        self.assertEqual(matches['items'][0]['title'], '退款后台')
        self.assertEqual(matches['required_any'], ['订单', '退款'])
        self.assertEqual(self.lookup('后台')['sites']['total'], 2)
        self.assertEqual(self.lookup(strict=True)['sites']['total'], 1)
        self.assertEqual(self.lookup('后台，不要插画')['sites']['total'], 1)
        plan = self.select('sites')
        result = preview(self.server, plan)
        serialized = json.dumps([matches, result], ensure_ascii=False)
        for private in ('example.org', 'secret', '私人原始描述', '私人文件夹'):
            self.assertNotIn(private, serialized)
        self.assertIn('secret', preview(self.server, dict(plan, urls=True))['manifest']['references'][0]['url'])
        with self.assertRaises(Problem):
            download(self.server, dict(plan, urls=True, digest=result['digest']))

    def test_specific_terms_filter_broad_categories(self):
        for index, title in enumerate(['AI 生成工具', 'AI 对话', '停止生成', '移动端', '会员中心',
                                       '后台管理表格', '售后', '订单列表', '简约官网', '简洁官网插画']):
            self.library.save(dict(title=title, url='https://example.org/'+str(index), tags=[]))

        def titles(query):
            return {row['title'] for row in self.lookup(query)['sites']['items']}

        self.assertEqual(titles(self.query), {'售后', '订单列表'})
        self.assertEqual(titles('AI 对话生成中断'), {'AI 对话', '停止生成'})
        self.assertEqual(titles('移动端会员权益领取'), {'会员中心'})
        self.assertEqual(titles('简洁的 SaaS 官网，不要插画'), {'简约官网'})
        self.assertEqual(titles('AI 生成'), {'AI 对话', 'AI 生成工具', '停止生成'})
        self.assertFalse(titles('移动端退款率'))

    def test_no_duplicate_collapse_and_limit(self):
        for index in range(LIMIT+3):
            self.library.save(dict(title='退款', url='https://example.org/'+str(index), tags=[]))
        results = self.lookup()['sites']
        self.assertEqual(results['total'], LIMIT+3)
        self.assertEqual(len({row['id'] for row in results['items']}), LIMIT)
        self.assertEqual(self.lookup()['sites'], results)

    def test_zip_checked_and_replaced(self):
        key, content = self.picture()
        plan = self.select('images', 'cases', pictures=True)
        result = preview(self.server, plan)
        self.assertNotIn('私人图片笔记', json.dumps(result, ensure_ascii=False))
        data, mime, name = download(self.server, dict(plan, digest=result['digest']))
        self.assertEqual((mime, name), ('application/zip', 'raindesign-task.zip'))
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            self.assertIsNone(archive.testzip())
            self.assertEqual(archive.namelist(), ['task.json', 'images/01.jpg'])
            self.assertEqual(json.loads(archive.read('task.json')), result['manifest'])
            self.assertEqual(archive.read('images/01.jpg'), content)
        self.picture(key)
        with self.assertRaises(Problem) as error:
            download(self.server, dict(plan, digest=result['digest']))
        self.assertEqual(error.exception.status, 409)

    def test_candidate_withdrawn_and_broken_evidence(self):
        key, _ = self.picture()
        ref = self.server.knowledge
        source = 'gallery:' + key
        option = Sources(self.server).list(source)['options'][0]
        saved = ref.save(self.server, dict(action='create', title='保留筛选', scene='退款订单', principle='保留日期',
                                           interaction='', mistakes='', verification='', tags=[], source=source, stamp=option['stamp']))
        self.assertEqual(self.lookup()['principles']['total'], 0)
        approved = ref.save(self.server, dict(saved, action='confirm', reviewed=True))
        plan = self.select('principles')
        output = preview(self.server, plan)
        self.assertEqual(output['manifest']['coverage'][0]['direct'], [])
        self.assertEqual(output['manifest']['coverage'][1]['direct'], [1])
        self.assertNotIn('私人图片笔记', json.dumps(output, ensure_ascii=False))
        withdrawn = ref.save(self.server, dict(approved, action='withdraw'))
        with self.assertRaises(Problem):
            download(self.server, dict(plan, digest=output['digest']))
        ref.save(self.server, dict(withdrawn, action='confirm', reviewed=True))
        self.picture(key)
        self.assertEqual(self.lookup()['principles']['total'], 0)

    def test_forged_stale_oversized_and_duplicate_requests(self):
        site = self.library.save(dict(title='订单退款', tags=[], url='https://example.org/'))
        plan = self.select('sites')
        for change in [dict(selection=[]), dict(selection=plan['selection']*2), dict(selection=[{}]*25),
                       dict(selection=[{'id':'file:/etc','stamp':'unknown'}]), dict(selection=['a']),
                       dict(pictures=True), dict(urls='yes')]:
            with self.assertRaises(Problem):
                preview(self.server, dict(plan, **change))
        with self.assertRaises(Problem):
            download(self.server, plan)
        self.library.save(dict(site, title='订单退款新版'), site['id'])
        with self.assertRaises(Problem):
            preview(self.server, plan)

    def test_board_title_only(self):
        board = self.server.boards.save(dict(action='create', name='订单退款后台', goal='项目隐私',
                                             notes='保密笔记', items=[]))
        cards = self.lookup()['cases']['items']
        self.assertTrue(any(card['id'] == 'board:' + board['id'] for card in cards))
        self.assertNotIn('项目隐私', json.dumps(cards, ensure_ascii=False))
        self.assertFalse(self.lookup('保密笔记')['cases']['items'])
