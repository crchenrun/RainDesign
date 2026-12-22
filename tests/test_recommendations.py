import base64
import json
import unittest
from pathlib import Path

import test_library
import test_task_search
from knowledge import Sources
from library import Problem
from task_search import download, preview, recommend


class RecommendationTests(unittest.TestCase):
    setUp = test_task_search.TaskTests.setUp
    picture = test_task_search.TaskTests.picture

    def site(self, host, title='订单退款后台', **changes):
        return self.library.save(dict(dict(title=title, url='https://' + host + '/?secret=example',
                                           description='私人描述', folder_path=['原始目录']), **changes))

    def approved(self, key):
        source = 'gallery:' + key
        option = Sources(self.server).list(source)['options'][0]
        card = self.server.knowledge.save(self.server, dict(
            action='create', title='订单退款保留筛选', scene='管理后台', principle='记录查询范围',
            verification='返回后能否继续查询？', interaction='', mistakes='', tags=[], source=source, stamp=option['stamp']))
        return self.server.knowledge.save(self.server, dict(card, action='confirm', reviewed=True))

    def plan(self, query=None, **changes):
        return recommend(self.server, dict(query=query or self.query, **changes))['recommendations']

    def selection(self, result):
        rows = {row['id']: row for bucket in result['groups'].values() for row in bucket['items']}
        return [dict(id=item['id'], stamp=rows[item['id']]['stamp']) for item in result['recommendations']['items']]

    def test_mixed_coverage_diversity_privacy_and_stable_order(self):
        key, _ = self.picture()
        self.approved(key)
        for host in ('example.org', 'www.example.org', 'example.net', 'example.com'):
            self.site(host)
        result = recommend(self.server, dict(query=self.query))
        self.assertEqual(result, recommend(self.server, dict(query=self.query)))
        plan = result['recommendations']
        self.assertEqual(len(plan['items']), 5)
        self.assertEqual(plan['uncovered'], [])
        self.assertEqual({item['group'] for item in plan['items']}, {'cases', 'images', 'principles', 'sites'})
        self.assertEqual(result['groups']['sites']['total'], 4)
        self.assertEqual(sum(item['group']=='sites' for item in plan['items'] + plan['alternatives']), 3)
        self.assertEqual(len({item['id'] for item in plan['items'] + plan['alternatives']}), 6)
        self.assertTrue(any('继续查询' in item['inspect'] for item in plan['items']))
        text = json.dumps(result, ensure_ascii=False)
        for phrase in ['secret=', 'example.org', '原始目录', '私人描述', '私人图片笔记']:
            self.assertNotIn(phrase, text)
        self.assertFalse(self.server.projects.path.exists())
        self.assertEqual(len(self.library.all()), 4)

    def test_complementary_results_and_omissions(self):
        self.site('example.org', '退款筛选')
        self.site('example.net', '退款筛选')
        self.site('example.com', '筛选明细')
        plan = self.plan('退款 筛选 明细')
        sites = [item for item in plan['items'] if item['group']=='sites']
        self.assertEqual({tuple(item['direct']) for item in sites}, {('退款','筛选'), ('筛选','明细')})
        omitted = [item['id'] for item in plan['items']]
        new = self.plan('退款 筛选 明细', omit=omitted)
        self.assertTrue(new['items'])
        self.assertFalse(set(omitted).intersection(item['id'] for item in new['items'] + new['alternatives']))
        for invalid in [None, {}, [None], ['entry']*25]:
            with self.assertRaises(Problem):
                self.plan(omit=invalid)

    def test_only_unlabeled_screenshot_linked_by_exact_saved_title(self):
        content = base64.b64encode(bytes.fromhex('ffd8ffc0000b0801b802d001011100ffda00ffd9')).decode()
        url = 'https://example.org/private?session=abc'
        key = self.server.covers.update(dict(url=url, jpeg=content))['id']
        other = self.site('example.org', '库存调拨', url=url+'#other')
        self.assertFalse(any(item['group']=='images' for item in self.plan('库存调拨')['items']))
        row = self.site('example.org', '库存调拨 私有标题 插画', url=url, keep_duplicate=True)
        result = recommend(self.server, dict(query='库存调拨'))
        image, = result['groups']['images']['items']
        self.assertEqual(image['id'], 'image:' + key)
        self.assertEqual(image['match']['direct'], [])
        self.assertEqual(image['match']['related'][0]['field'], '关联收藏标题')
        self.assertFalse(self.plan('库存调拨', strict=True)['items'][0]['related'])
        self.assertFalse(any(item['group']=='images' for item in self.plan('库存调拨', strict=True)['items']))
        filtered = self.plan('库存调拨，不要插画')
        self.assertEqual([item['id'] for item in filtered['items']], ['site:' + other['id']])
        request = dict(query='库存调拨', selection=[item for item in self.selection(result) if item['id']==image['id']])
        package = preview(self.server, request)
        self.assertFalse(package['manifest']['coverage'][0]['direct'])
        for text in ('私有标题', 'session=abc', 'example.org'):
            self.assertNotIn(text, json.dumps(package, ensure_ascii=False))
        self.library.save(dict(row, title='已改名'), row['id'])
        with self.assertRaises(Problem):
            download(self.server, dict(request, digest=package['digest']))

    def test_exclusions_uncovered_and_weak_evidence(self):
        self.site('example.org', 'AI 工具')
        self.site('example.net', 'AI 工具插画')
        plan = self.plan('AI 工具，不要插画')
        self.assertEqual(len(plan['items']), 1)
        self.assertFalse(plan['alternatives'])
        self.assertEqual(self.plan('AI 对话生成中断')['uncovered'], ['中断'])
        self.assertFalse(self.plan('AI 对话生成中断', strict=True)['items'])
        self.assertFalse(self.plan('完全陌生123')['items'])
        self.assertFalse(self.plan('后台 完全陌生123')['items'])

    def test_export_uses_checked_selection_and_project_order(self):
        key, _ = self.picture()
        approved = self.approved(key)
        self.site('example.org')
        result = recommend(self.server, dict(query=self.query))
        selection = list(reversed(self.selection(result)))
        body = dict(query=self.query, selection=selection, reading_guide=['伪造'])
        output = preview(self.server, body)
        manifest = output['manifest']
        self.assertEqual([row['id'] for row in manifest['references']], [entry['id'] for entry in selection])
        self.assertEqual([item['position'] for item in manifest['reading_guide']], [1, 2, 3, 4])
        self.assertNotIn('伪造', str(manifest))
        store = self.server.projects
        project = store.save(self.server, dict(body, action='create'))
        checked = preview(self.server, dict(project=project['id'], revision=project['revision'], selection=selection))
        self.assertEqual(checked['manifest']['reading_guide'], manifest['reading_guide'])
        self.server.knowledge.save(self.server, dict(approved, action='withdraw'))
        self.assertFalse(any(item['group']=='principles' for item in self.plan()['items']))
        with self.assertRaises(Problem) as caught:
            download(self.server, dict(body, digest=output['digest']))
        self.assertEqual(caught.exception.status, 409)

    def test_private_notes_and_absent_images(self):
        board = self.server.boards.save(dict(action='create', name='订单退款后台', items=[], notes='个人想法'))
        plan = self.plan(omit=['builtin:dashboard'])
        self.assertEqual(plan['items'][0]['id'], 'board:'+board['id'])
        self.assertNotIn('个人想法', str(plan))
        self.assertFalse(self.server.covers.path.exists())


class RecommendationHTTPTests(unittest.TestCase):
    setUp = test_library.HTTPTests.setUp
    tearDown = test_library.HTTPTests.tearDown
    request = test_library.HTTPTests.request

    def test_scope_and_session(self):
        self.server.covers.public = Path(self.directory.name) / 'public'
        endpoint = '/api/tasks/search'
        for headers in [{'Origin':'https://example.org'}, {'X-RainDesign-Token':''}]:
            self.assertEqual(self.request(endpoint, 'POST', dict(query='退款'), headers=headers)[0], 403)
        status, result, _ = self.request(endpoint, 'POST', dict(query='订单退款后台'))
        self.assertEqual(status, 200)
        self.assertEqual(result['recommendations']['items'][0]['id'], 'builtin:dashboard')
        self.assertEqual(self.request(endpoint, 'POST', dict(query='订单', omit='bad'))[0], 400)
