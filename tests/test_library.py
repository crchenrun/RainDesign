import json
import http.client
import sqlite3
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from library import BookmarkParser, Library, Problem, url_key, MAX_BOOKMARKS, MAX_IMPORT_BYTES
from server import LocalServer, load_prompt_examples


ROOT = Path(__file__).resolve().parents[1]
SAMPLE = (ROOT / 'examples/bookmarks-demo.html').read_text()


class LibraryTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.path = Path(self.directory.name) / 'library.sqlite3'
        self.library = Library(self.path)

    def tearDown(self):
        self.directory.cleanup()

    def resource(self, **changes):
        return dict(dict(title='公共测试资源', url='https://example.org/reference', category='体验研究',
                         tags=['UX', 'Research'], source='人工测试', folder_path=['书签栏', '研究'],
                         description='用于自动化测试，不是真实收藏。', favorite=True), **changes)

    def preview(self, html=SAMPLE):
        return self.library.preview(dict(html=html, source='示例浏览器', filename='demo.html'))

    def test_create_edit_persist_and_original_provenance(self):
        saved = self.library.save(self.resource())
        updated = self.library.save(dict(saved, title='修改后的标题', source='新来源', folder_path=['重新整理']), saved['id'])
        self.assertEqual(updated['revision'], 2)
        self.assertEqual(updated['provenance']['source'], '人工测试')
        self.assertEqual(updated['provenance']['folder_path'], ['书签栏', '研究'])
        self.assertEqual(Library(self.path).get(saved['id'])['title'], '修改后的标题')

    def test_search_and_combined_filters(self):
        self.library.save(self.resource())
        self.library.save(self.resource(title='另一个', url='https://example.net/', category='设计工具', favorite=False))
        for filters in [{'q':'公共 测试'}, {'category':'体验研究'}, {'favorite':'true'},
                        {'q':'reference', 'source':'人工测试', 'folder':'研究', 'tag':'UX'}, {'q':'EXAMPLE.ORG'}]:
            self.assertEqual(len(self.library.query(filters)), 1, filters)
        self.assertEqual(self.library.query({'tag':'不存在'}), [])

    def test_manual_duplicates_are_confirmed_not_merged(self):
        first = self.library.save(self.resource())
        with self.assertRaises(Problem) as context:
            self.library.save(self.resource(url='https://EXAMPLE.org/reference/#section'))
        self.assertEqual(context.exception.payload['code'], 'duplicate_confirmation')
        second = self.library.save(self.resource(url='https://EXAMPLE.org/reference/#section', keep_duplicate=True))
        self.assertNotEqual(first['id'], second['id'])
        self.assertEqual(len(self.library.all()), 2)
        self.assertEqual(self.library.get(first['id']), first)

    def test_resource_groups_preserve_categories_and_custom_entries(self):
        saved = self.library.save(self.resource())
        other = self.library.save(self.resource(url='https://example.org/custom', category='自定义'))
        self.assertEqual(self.library.query({'group':'产品设计', 'tag':'UX'}), [saved])
        self.assertEqual(self.library.query({'group':'视觉素材', 'category':'体验研究'}), [])
        self.assertEqual(self.library.query({'category':'自定义'}), [other])
        with self.assertRaises(Problem):
            self.library.query({'group':'缺少分组'})
        self.assertEqual(self.library.get(saved['id']), saved)

    def test_concurrent_revision_conflict(self):
        saved = self.library.save(self.resource())
        self.library.save(dict(saved, title='最新标题'), saved['id'])
        with self.assertRaises(Problem) as context:
            self.library.save(dict(saved, title='陈旧标题'), saved['id'])
        self.assertEqual(context.exception.payload['code'], 'revision_conflict')
        self.assertEqual(self.library.get(saved['id'])['title'], '最新标题')

    def test_parser_preserves_hierarchy_tags_description_and_entities(self):
        rows = BookmarkParser().parse(SAMPLE)
        self.assertEqual(rows[0]['folder_path'], ['书签栏', '设计研究'])
        self.assertEqual(rows[1]['folder_path'], ['书签栏', '设计研究', '设计系统'])
        self.assertEqual(rows[-1]['folder_path'], ['书签栏', '待检查'])
        self.assertEqual(rows[0]['tags'], ['UX', '研究'])
        self.assertIn('人工编写', rows[0]['description'])
        html = '<DL><DT><H3>UI &amp; UX</H3><DL><DT><A HREF="https://example.org/?a=1&amp;b=2">A &amp; B</A><DD>' + '长描述' * 400 + '</DL></DL>'
        row = BookmarkParser().parse(html)[0]
        self.assertEqual(row['title'], 'A & B')
        self.assertEqual(row['url'], 'https://example.org/?a=1&b=2')
        self.assertEqual(row['folder_path'], ['UI & UX'])
        self.assertEqual(len(row['description']), 1200)

    def test_preview_has_zero_persistent_writes_and_marks_duplicates(self):
        self.library.seed_demo()
        before = self.library.all()
        preview = self.preview()
        self.assertEqual(self.library.all(), before)
        self.assertEqual(len(preview['candidates'][1]['existing_duplicates']), 1)
        self.assertEqual(preview['candidates'][2]['file_duplicates'], ['3'])
        self.assertEqual(preview['candidates'][3]['file_duplicates'], ['2'])
        self.assertIsNotNone(preview['candidates'][4]['error'])

    def test_selected_only_import_and_receipt_replay_survives_restart(self):
        preview = self.preview()
        payload = dict(token=preview['token'], selected=['0'])
        receipt = self.library.commit_import(payload)
        self.assertEqual(receipt['imported'], 1)
        self.assertEqual(len(self.library.all()), 1)
        saved = self.library.all()[0]
        self.assertEqual(saved['provenance']['filename'], 'demo.html')
        self.assertEqual(saved['provenance']['bookmark_added_at'], '1700000000')
        self.assertEqual(saved['folder_path'], ['书签栏', '设计研究'])
        updated = self.library.save(dict(saved, folder_path=['新目录'], source='整理后'), saved['id'])
        self.assertEqual(updated['provenance']['folder_path'], ['书签栏', '设计研究'])
        replay = Library(self.path).commit_import(payload)
        self.assertTrue(replay['replayed'])
        self.assertEqual(replay['resource_ids'], receipt['resource_ids'])
        self.assertEqual(len(self.library.all()), 1)
        with self.assertRaises(Problem):
            self.library.commit_import(dict(token=preview['token'], selected=['1']))

    def test_duplicate_confirmation_is_atomic(self):
        preview = self.preview()
        with self.assertRaises(Problem) as context:
            self.library.commit_import(dict(token=preview['token'], selected=['0', '2', '3']))
        self.assertEqual(context.exception.status, 409)
        self.assertEqual(len(self.library.all()), 0)
        self.library.commit_import(dict(token=preview['token'], selected=['0', '2', '3'], acknowledged=['2', '3']))
        self.assertEqual(len(self.library.all()), 3)

    def test_duplicate_added_after_preview_is_rechecked(self):
        preview = self.preview()
        original = self.library.save(self.resource(url=preview['candidates'][0]['url']))
        with self.assertRaises(Problem) as context:
            self.library.commit_import(dict(token=preview['token'], selected=['0']))
        self.assertEqual(context.exception.payload['conflicts'][0]['existing_duplicates'][0]['id'], original['id'])
        self.assertEqual(len(self.library.all()), 1)

    def test_existing_records_unchanged_after_duplicate_import(self):
        self.library.seed_demo()
        before = self.library.all()
        preview = self.preview()
        self.library.commit_import(dict(token=preview['token'], selected=['1'], acknowledged=['1']))
        self.assertEqual(len(self.library.all()), 9)
        for resource in before:
            self.assertEqual(self.library.get(resource['id']), resource)

    def test_invalid_or_empty_selection_never_writes(self):
        preview = self.preview()
        for selected in [[], ['4'], ['99'], ['0', '0'], ['0', '4']]:
            with self.assertRaises(Problem):
                self.library.commit_import(dict(token=preview['token'], selected=selected))
        self.assertEqual(len(self.library.all()), 0)

    def test_preview_expiry_and_restart(self):
        preview = self.preview()
        payload = dict(token=preview['token'], selected=['0'])
        with self.assertRaises(Problem) as context:
            Library(self.path).commit_import(payload)
        self.assertEqual(context.exception.status, 410)
        self.library.previews[preview['token']]['expires_at'] = time.time() - 1
        with self.assertRaises(Problem) as context:
            self.library.commit_import(payload)
        self.assertEqual(context.exception.status, 410)

    def test_url_validation_and_conservative_matching(self):
        self.assertEqual(url_key('https://EXAMPLE.com:443/path/#fragment'), url_key('https://example.com/path'))
        self.assertNotEqual(url_key('https://example.com/?a=1'), url_key('https://example.com/?a=2'))
        self.assertNotEqual(url_key('http://example.com/'), url_key('https://example.com/'))
        for url in ['javascript:alert(1)', 'file:///tmp/a', 'data:text/html,test', '//example.com',
                    'https://user:password@example.com', 'https://example.com:bad', 'https://example.com/with space']:
            with self.assertRaises(Problem, msg=url):
                url_key(url)

    def test_limits_and_types_are_explicit(self):
        for changes in [dict(title=''), dict(title='a' * 301), dict(description='a' * 20001),
                        dict(tags='not-an-array'), dict(tags=['a'] * 31), dict(favorite='yes'),
                        dict(folder_path=['a'] * 65), dict(cover='arbitrary-class')]:
            with self.assertRaises(Problem):
                self.library.save(self.resource(**changes))
        preview = self.preview('<DL><DT><A HREF="https://example.org">' + 'a' * 301 + '</A></DL>')
        self.assertIsNotNone(preview['candidates'][0]['error'])

    def test_malformed_and_oversized_import(self):
        for html in ['hello', '<a href="https://example.org">not a bookmark file</a>', 'a' * (MAX_IMPORT_BYTES + 1)]:
            with self.assertRaises(Problem):
                self.preview(html)
        html = '<DL>' + '<DT><A HREF="https://example.org">x</A>' * (MAX_BOOKMARKS + 1) + '</DL>'
        with self.assertRaises(Problem) as context:
            self.preview(html)
        self.assertEqual(context.exception.status, 413)
        preview = self.preview('<DL><H3>未闭合目录</H3><DL><A HREF="https://example.org">测试</A>')
        self.assertTrue(preview['warnings'])

    def test_seed_is_explicit_and_never_overwrites(self):
        self.assertEqual(len(self.library.all()), 0)
        self.assertEqual(self.library.seed_demo(), 8)
        original = self.library.all()
        self.assertEqual(self.library.seed_demo(), 0)
        self.assertEqual(self.library.all(), original)

    def test_unrelated_database_is_not_modified(self):
        foreign = Path(self.directory.name) / 'unrelated.sqlite3'
        connection = sqlite3.connect(foreign)
        connection.execute('CREATE TABLE important (value TEXT)')
        connection.execute('INSERT INTO important VALUES (?)', ('preserve',))
        connection.commit()
        connection.close()
        before = foreign.read_bytes()
        with self.assertRaises(Problem):
            Library(foreign)
        self.assertEqual(before, foreign.read_bytes())

    def test_simultaneous_commit_returns_one_receipt(self):
        preview = self.preview()
        payload = dict(token=preview['token'], selected=['0'])
        receipts = []
        threads = [threading.Thread(target=lambda: receipts.append(self.library.commit_import(payload))) for number in range(2)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
        self.assertEqual(len(receipts), 2)
        self.assertEqual(receipts[0]['resource_ids'], receipts[1]['resource_ids'])
        self.assertEqual(len(self.library.all()), 1)

    def test_script_in_html_does_not_execute_or_become_a_bookmark(self):
        preview = self.preview('<DL><script><a href="https://evil.example">bad</a></script><A HREF="https://example.org">&lt;img src=x onerror=alert(1)&gt;</A></DL>')
        self.assertEqual(len(preview['candidates']), 1)
        self.assertIn('<img', preview['candidates'][0]['title'])
        self.assertEqual(preview['candidates'][0]['url'], 'https://example.org')


class PromptExampleTests(unittest.TestCase):
    def test_optional_local_mapping(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'prompt-examples.json'
            self.assertEqual(load_prompt_examples(path), {})
            for invalid in ('[', '[]', 'null'):
                path.write_text(invalid)
                self.assertEqual(load_prompt_examples(path), {})
            path.write_text(json.dumps({'123': 'landing', 'invalid': 'login', '456': '../file'}))
            self.assertEqual(load_prompt_examples(path), {'123': 'landing'})


class HTTPTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.library = Library(Path(self.directory.name) / 'http.sqlite3')
        self.server = LocalServer(0, self.library)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.base = 'http://127.0.0.1:' + str(self.server.server_port)

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()
        self.directory.cleanup()

    def request(self, path, method='GET', data=None, headers=None, raw=None):
        merged = {'Content-Type':'application/json', 'X-RainDesign-Token':self.server.token}
        merged.update(headers or {})
        request = Request(self.base + path, method=method, headers=merged,
                          data=raw if raw is not None else json.dumps(data).encode() if data is not None else None)
        try:
            response = urlopen(request, timeout=5)
        except HTTPError as error:
            response = error
        with response:
            body = response.read()
            if response.headers.get_content_type() == 'application/json':
                body = json.loads(body)
            return response.status, body, response.headers

    def test_example_images_do_not_require_private_mapping(self):
        self.server.prompt_examples = {}
        self.assertEqual(self.request('/api/session')[1]['prompt_examples'], {})
        self.assertEqual(self.request('/prompt-examples/landing.svg')[0], 200)
        self.assertEqual(self.request('/.local/prompt-examples.json')[0], 404)

    def test_editorial_private_routes(self):
        self.assertIn(b'/editorial.js', self.request('/editorial')[1])
        self.assertIn(b'data-editorial', self.request('/')[1])
        self.assertNotIn(b'local-editions', self.request('/discover')[1])
        self.assertEqual(self.request('/api/daily', headers={'X-RainDesign-Token': ''})[0], 403)
        self.assertEqual(self.request('/api/daily')[1], {'editions': []})
        self.assertEqual(self.request('/api/editorial/feature', 'POST', {}, headers={'X-RainDesign-Token': ''})[0], 403)
        for path in ('/api/editorial', '/api/editorial/draft', '/api/editorial/issue'):
            self.assertEqual(self.request(path, headers={'X-RainDesign-Token': ''})[0], 403)
            self.assertEqual(self.request(path)[1]['items'], [])
        self.assertEqual(self.request('/api/editorial/issue', 'POST', {}, headers={'X-RainDesign-Token': ''})[0], 403)
        with patch('editorial.fetch') as fetch:
            self.assertEqual(self.request('/api/editorial', 'POST', dict(action='check', source='css'),
                                          headers={'Origin': 'https://example.org'})[0], 403)
            self.assertEqual(self.request('/api/editorial', 'POST', dict(action='check', source='unknown'))[0], 400)
            fetch.assert_not_called()

    def test_learning_home_and_private_library_are_separate(self):
        home = self.request('/')[1]
        self.assertIn(b'id="feed"', home)
        self.assertIn(b'id="feed"', self.request('/ai')[1])
        self.assertIn(b'id="feed"', self.request('/prompts')[1])
        self.assertIn(b'id="preview"', self.request('/prompts?id=missing')[1])
        for page in ['/skills', '/resources']:
            catalog = self.request(page)[1]
            self.assertIn(b'id="catalog"', catalog)
            self.assertIn(b'/catalog.js', catalog)
            self.assertIn(b'/catalog.css', catalog)
        for asset in ['/catalog.js', '/catalog.css']:
            self.assertEqual(self.request(asset)[0], 200)
        for asset in ['/guide.js', '/discover.js', '/discover.css', '/motion-library.js', '/prompt-library.js',
                      '/dashboard.js', '/dashboard.css', '/practice-path.js', '/garden.js', '/garden.css',
                      '/page-studies.js', '/page-studies.css']:
            self.assertIn(asset.encode(), home)
            self.assertEqual(self.request(asset)[0], 200)
        self.assertIn(b'id="composer"', self.request('/learn?path=workflow&lesson=5')[1])
        self.assertIn(b'/app.js', self.request('/?collection=library')[1])
        self.assertIn(b'/app.js', self.request('/?view=inbox')[1])
        self.assertIn(b'/app.js', self.request('/?category=demo')[1])
        course = self.request('/api/lessons')[1]
        self.assertEqual([card['id'] for card in course['cards']], list(range(1, 21)))
        self.assertTrue(all('sources' not in card and 'path' not in card for card in course['cards']))
        self.assertIn('报名', course['cards'][-1]['context'])
        self.assertEqual(len(course['project']['steps']), 6)
        self.assertEqual(len(course['enrollment']['steps']), 7)
        for key, count in [('tools',11),('skills',6),('cases',10),('prompts',48)]:
            self.assertEqual(len(course['toolkit'][key]),count)
        self.assertEqual(self.request('/data/teaching/toolkit-sources.json')[0], 404)
        self.assertEqual(self.request('/data/teaching/visual-sources.json')[0], 404)
        self.assertEqual(len(course['visual']['steps']), 6)
        self.assertEqual(len(course['revision']['steps']), 6)
        self.assertEqual(len(course['judgment']['steps']), 3)
        self.assertEqual(self.request('/data/teaching/judgment-sources.json')[0],404)
        self.assertNotRegex(json.dumps(course), r'[BNX][0-9a-f]{20}')
        for asset in ['/practice/judgment.js','/practice/judgment.css']:
            self.assertEqual(self.request(asset)[0],200)
        self.assertEqual(self.request('/data/teaching/revision-sources.json')[0], 404)
        self.assertNotIn('media_id',json.dumps(course))
        self.assertNotIn('企业真正需要的是生产力',json.dumps(course,ensure_ascii=False))
        self.assertIn(b'id="visual-lab"',self.request('/practice?case=visual')[1])
        self.assertEqual(self.request('/toolkit.js')[0], 200)
        self.assertEqual(self.request('/toolkit.css')[0], 200)
        self.assertEqual([case['id'] for case in course['enrollment']['cases']], ['T1','T2','T3','T4','T5'])
        for url, panel in [('/practice', 'lab'), ('/practice?case=search&step=3', 'project'),
                           ('/practice?case=enroll&step=2', 'enrollment'),
                           ('/practice?case=revision&step=4', 'revision-lab'),
                           ('/practice?case=../data/teaching', 'lab')]:
            status, body, headers = self.request(url)
            self.assertEqual(status, 200)
            self.assertIn(('id="' + panel + '"').encode(), body)
            self.assertNotIn(b'__PRACTICE_PANEL__', body)
            self.assertNotIn(b'/Users/', body)
            self.assertNotIn('unsafe-inline', headers['Content-Security-Policy'])
        self.assertEqual(self.request('/data/teaching/project-sources.json')[0], 404)
        self.assertEqual(self.request('/data/teaching/enrollment-sources.json')[0], 404)
        self.assertEqual(self.request('/practice/../teaching/build.py')[0], 404)
        self.assertEqual(self.request('/api/lessons', 'POST', {})[0], 404)
        self.assertEqual(self.request('/data/teaching/lesson-sources.json')[0], 404)
        self.assertEqual(self.request('/teaching/lessons.py')[0], 404)
        self.assertEqual(self.library.all(), [])

    def test_gallery_privacy_and_readonly_export(self):
        self.assertEqual(self.request('/gallery')[0], 200)
        self.assertEqual(self.request('/api/gallery', headers={'X-RainDesign-Token':''})[0], 403)
        self.assertEqual(self.request('/api/gallery/labels', 'POST', {}, {'X-RainDesign-Token':''})[0], 403)
        self.assertEqual(self.request('/api/gallery/labels', 'POST', {}, {'Origin':'https://example.org'})[0], 403)
        self.assertEqual(self.request('/api/visuals')[1]['total'], 0)
        self.assertEqual(self.request('/api/visuals', 'POST', {})[0], 404)

    def test_task_search_is_private_and_does_not_create_data(self):
        self.assertEqual(self.request('/tasks')[0], 200)
        for path in ['/api/tasks/search', '/api/tasks/preview', '/api/tasks/download']:
            self.assertEqual(self.request(path)[0], 404)
            for header in [{'X-RainDesign-Token': ''}, {'Origin': 'https://example.org'}, {'Sec-Fetch-Site': 'cross-site'}]:
                self.assertEqual(self.request(path, 'POST', dict(query='订单退款后台'), header)[0], 403)
        result = self.request('/api/tasks/search', 'POST', dict(query='订单退款后台'))[1]
        self.assertEqual(result['groups']['cases']['items'][0]['id'], 'builtin:dashboard')
        self.assertEqual(self.library.all(), [])
        self.assertFalse(self.server.knowledge.path.exists())

    def test_project_api_private_and_read_only_until_save(self):
        path = '/api/tasks/projects'
        self.assertEqual(self.request('/projects')[0], 200)
        for header in [{'X-RainDesign-Token': ''}, {'Origin': 'https://example.org'}, {'Sec-Fetch-Site':'cross-site'}]:
            for method in ('GET', 'POST'):
                self.assertEqual(self.request(path, method, headers=header)[0], 403)
        self.assertEqual(self.request(path)[1], dict(projects=[]))
        self.assertFalse(self.server.projects.path.exists())
        status, saved, _ = self.request(path, 'POST', dict(action='create', query='订单', selection=[]))
        self.assertEqual(status, 200)
        self.assertEqual(self.request(path+'?id='+saved['id'])[1]['items'], [])
        self.assertEqual(self.request(path, 'POST', dict(action='edit', **saved,
                         decision='', questions='', remove=['site:unknown']))[0], 409)
        self.assertEqual(self.request(path)[1]['projects'], [saved])
        self.assertEqual(self.library.all(), [])

    def test_knowledge_private_and_readonly(self):
        self.assertEqual(self.request('/knowledge')[0], 200)
        for endpoint in ['/api/knowledge', '/api/knowledge/cards', '/api/knowledge/sources']:
            for header in [{'X-RainDesign-Token': ''}, {'Origin': 'https://example.org'}, {'Sec-Fetch-Site': 'cross-site'}]:
                self.assertEqual(self.request(endpoint, headers=header)[0], 403)
                self.assertEqual(self.request(endpoint, 'POST', {}, header)[0], 403)
        self.assertEqual(self.request('/api/knowledge', 'POST', {})[0], 404)
        self.assertEqual(self.request('/api/knowledge')[1]['scope'], 'confirmed-current')
        self.assertEqual(self.request('/api/knowledge/cards')[1]['total'], 0)
        self.assertFalse(self.server.knowledge.path.exists())

    def test_cases_guard_and_read_only(self):
        self.assertEqual(self.request('/cases')[0], 200)
        for header in [{'X-RainDesign-Token': ''}, {'Origin': 'https://example.org'}, {'Sec-Fetch-Site': 'cross-site'}]:
            self.assertEqual(self.request('/api/cases', headers=header)[0], 403)
        self.assertEqual(self.request('/api/cases', 'POST', {})[0], 404)
        self.assertEqual(self.request('/api/cases?related=gone')[0], 404)
        self.assertEqual(self.request('/api/cases?limit=0')[0], 400)
        status, result, headers = self.request('/api/cases?kind=builtin&q=AI')
        self.assertEqual((status, result['visibility'], headers['Cache-Control']), (200, 'local-private', 'no-store'))
        self.assertIn('builtin:assistant', [card['id'] for card in result['cases']])

    def test_studies_guard_and_read_only(self):
        self.assertEqual(self.request('/studies')[0], 200)
        self.assertEqual(self.request('/api/studies', headers={'X-RainDesign-Token':''})[0], 403)
        self.assertEqual(self.request('/api/studies', headers={'Origin':'https://example.org'})[0], 403)
        self.assertEqual(self.request('/api/studies', 'POST', {})[0], 404)
        self.assertEqual(self.request('/studies.json')[0], 404)
        catalog = self.request('/api/studies')[1]
        self.assertEqual(len(catalog['studies']), 3)
        self.assertEqual(self.library.all(), [])
        self.assertFalse(self.server.boards.path.exists())
        self.assertFalse(self.server.covers.path.exists())

    def test_category_batch_guard_limit_and_rollback(self):
        self.library.seed_demo()
        saved = self.library.all()[:2]
        request = dict(items=saved, scope='library', category='品牌平面')
        endpoint = '/api/categories'
        self.assertEqual(self.request(endpoint, 'POST', request, {'X-RainDesign-Token':''})[0], 403)
        for items in [[], [None], [saved[0]] * 51, [dict(saved[0], revision=True)]]:
            self.assertEqual(self.request(endpoint, 'POST', dict(request, items=items))[0], 400)
        stale = dict(request, items=[saved[0], dict(saved[1], revision=0)])
        self.assertEqual(self.request(endpoint, 'POST', stale)[0], 409)
        self.assertEqual(self.library.all()[:2], saved)
        self.assertEqual(self.request(endpoint, 'POST', request)[0], 200)
        for item in saved:
            changed = self.library.get(item['id'])
            self.assertEqual(changed['category'], '品牌平面')
            self.assertEqual(changed['provenance'], item['provenance'])
            self.assertEqual(changed['revision'], item['revision'] + 1)
        self.assertEqual(self.request('/api/export?category=%E5%93%81%E7%89%8C%E5%B9%B3%E9%9D%A2')[1]['total'], 2)

    def test_end_to_end_http_create_edit_export_import(self):
        status, session, _ = self.request('/api/session')
        self.assertEqual(status, 200)
        self.assertEqual(session['mode'], 'local-private')
        status, item, _ = self.request('/api/resources', 'POST', dict(title='HTTP example', url='https://example.org/', tags=['UI']))
        self.assertEqual(status, 201)
        status, item, _ = self.request('/api/resources/' + item['id'], 'PUT', dict(item, title='HTTP updated'))
        self.assertEqual(status, 200)
        status, export, headers = self.request('/api/export?q=updated&tag=UI')
        self.assertEqual(status, 200)
        self.assertEqual(export['total'], 1)
        self.assertEqual(export['resources'][0]['title'], 'HTTP updated')
        self.assertIn('attachment', headers['Content-Disposition'])
        status, preview, _ = self.request('/api/import/preview', 'POST', dict(html=SAMPLE, source='公开样本'))
        self.assertEqual(status, 200)
        status, receipt, _ = self.request('/api/import/commit', 'POST', dict(token=preview['token'], selected=['0']))
        self.assertEqual(status, 200)
        self.assertEqual(receipt['imported'], 1)
        self.assertEqual(self.request('/api/resources')[1]['total'], 2)

    def test_loopback_binding_and_origin_host_guards(self):
        self.assertEqual(self.request('/api/covers/preview', 'POST', {}, headers={'X-RainDesign-Token':''})[0], 403)
        self.assertEqual(self.request('/api/covers', headers={'X-RainDesign-Token':''})[0], 403)
        self.assertEqual(self.request('/api/covers', 'POST', {}, headers={'X-RainDesign-Token':''})[0], 403)
        self.assertEqual(self.request('/covers/../server.py')[0], 404)
        self.assertEqual(self.server.server_address[0], '127.0.0.1')
        for headers in [{'Origin':'https://evil.example'}, {'Host':'evil.example'},
                        {'Sec-Fetch-Site':'cross-site'}, {'Sec-Fetch-Site':'same-site'}]:
            self.assertEqual(self.request('/api/export', headers=headers)[0], 403)
        self.assertEqual(self.request('/api/resources', 'POST', {}, headers={'X-RainDesign-Token':''})[0], 403)
        self.assertEqual(self.request('/api/resources', 'POST', {}, headers={'Origin':'https://evil.example'})[0], 403)
        self.assertIsNone(self.request('/api/resources')[2].get('Access-Control-Allow-Origin'))
        navigation = {'Sec-Fetch-Site':'cross-site', 'Sec-Fetch-Mode':'navigate', 'Sec-Fetch-Dest':'document'}
        self.assertEqual(self.request('/', headers=navigation)[0], 200)
        self.assertEqual(self.request('/api/export', headers=navigation)[0], 403)
        self.assertEqual(self.request('/', headers=dict(navigation, **{'Sec-Fetch-Dest':'iframe'}))[0], 403)

    def test_page_permission_link_and_filter(self):
        endpoint = '/api/covers/preview'
        url = 'https://www.w3.org/WAI/'
        resource = self.library.save(dict(title='WAI', url=url))
        target = dict(id=resource['id'], url=url, confirmed=True)
        jpeg = bytes.fromhex('ffd8ffc0000b0801b802d001011100ffda00ffd9')
        with patch('page_preview.subprocess.run') as run, patch.object(self.server.pages, 'available', return_value=True):
            for invalid in [dict(target, confirmed=False),dict(target, confirmed='true'),dict(target, id='missing'),
                            dict(target, url=url+'changed'),dict(target, snapshot_id='../invalid')]:
                self.assertGreaterEqual(self.request(endpoint, 'POST', invalid)[0], 400)
            run.assert_not_called()
            run.return_value.returncode = 1
            self.assertEqual(self.request(endpoint,'POST',target)[0],422)
            self.assertFalse(self.server.covers.path.exists())
            self.server.pages.slot.acquire()
            try:
                self.assertEqual(self.request(endpoint,'POST',target)[0],429)
            finally:
                self.server.pages.slot.release()
            run.return_value.returncode = 0
            run.return_value.stdout = jpeg
            status, preview, _ = self.request(endpoint,'POST',target)
            self.assertEqual(status,200)
            self.assertEqual(run.call_args.kwargs['input'],url.encode())
            self.assertNotIn(url,run.call_args.args[0])
            self.assertFalse(self.server.covers.path.exists())
            self.assertEqual(self.request('/api/export?preview=ready')[1]['total'],1)
            self.assertEqual(self.request('/api/export?preview=saved')[1]['total'],0)
            payload = dict(url=url, jpeg=preview['jpeg'], kind='page')
            status, result, _ = self.request('/api/covers','POST',payload)
            self.assertEqual(status,200)
            self.assertEqual(self.request('/api/covers','POST',payload)[0],409)
            self.assertEqual(self.request('/api/export?preview=saved')[1]['resources'],[resource])
            self.assertEqual(self.request('/api/covers','POST',dict(url=url,remove=True,previous=result['id']))[0],200)
            self.assertEqual(self.request('/api/export?preview=saved')[1]['total'],0)

    def test_karakeep_http_preview_commit_export_and_restore_separation(self):
        status, document, headers = self.request('/examples/karakeep-demo.json')
        self.assertEqual(status, 200)
        self.assertIn('karakeep-demo.json', headers['Content-Disposition'])
        payload = dict(format='karakeep', content=json.dumps(document), source='HTTP 合成 Karakeep', filename='demo.json')
        status, preview, _ = self.request('/api/import/preview', 'POST', payload)
        self.assertEqual(status, 200)
        self.assertEqual(self.library.all(), [])
        self.assertEqual(len(preview['candidates']), 6)
        status, _, _ = self.request('/api/import/commit', 'POST', dict(token=preview['token'], selected=['0']))
        self.assertEqual(status, 409)
        status, receipt, _ = self.request('/api/import/commit', 'POST', dict(token=preview['token'], selected=['0'], acknowledged=['0']))
        self.assertEqual(status, 200)
        self.assertEqual(receipt['imported'], 1)
        exported = self.request('/api/export')[1]
        self.assertEqual(exported['resources'][0]['provenance']['external']['list_path_ids'], ['design', 'systems'])
        self.assertEqual(self.request('/api/restore/preview', 'POST', dict(backup=document))[0], 400)
        self.assertEqual(self.request('/api/import/preview', 'POST', dict(payload, content='{'))[0], 400)
        self.assertEqual(self.request('/api/import/preview', 'POST', payload, headers={'X-RainDesign-Token':''})[0], 403)
        self.assertEqual(self.request('/api/import/preview', 'POST', payload, headers={'Origin':'https://example.org'})[0], 403)
        self.assertEqual(self.request('/research/karakeep/package.json')[0], 404)

    def test_static_allowlist_and_response_security_headers(self):
        for path in ['/data/library.sqlite3', '/.env', '/../server.py', '/server.py', '/api/unknown', '/static/../library.py']:
            self.assertEqual(self.request(path)[0], 404, path)
        status, body, headers = self.request('/')
        self.assertEqual(status, 200)
        self.assertIn(b'RainDesign', body)
        self.assertEqual(headers['Cache-Control'], 'no-store')
        self.assertEqual(headers['X-Frame-Options'], 'DENY')
        self.assertIn("script-src 'self'", headers['Content-Security-Policy'])

    def test_bad_requests_return_errors_not_partial_writes(self):
        for raw in [b'{', b'[]', b'null', b'\xff']:
            self.assertEqual(self.request('/api/resources', 'POST', raw=raw)[0], 400)
        self.assertEqual(self.request('/api/resources', 'POST', {}, headers={'Content-Type':'text/plain'})[0], 415)
        connection = http.client.HTTPConnection('127.0.0.1', self.server.server_port, timeout=5)
        connection.putrequest('POST', '/api/resources')
        connection.putheader('Content-Type', 'application/json')
        connection.putheader('X-RainDesign-Token', self.server.token)
        connection.putheader('Content-Length', str(40 * 1024 * 1024 + 1))
        connection.endheaders()
        self.assertEqual(connection.getresponse().status, 413)
        connection.close()
        self.assertEqual(self.library.all(), [])


if __name__ == '__main__':
    unittest.main(verbosity=2)
