import base64
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from boards import Boards
from case_library import cases
from covers import Covers
from library import Library, Problem
from my_studies import MyStudies
from visuals import update_labels


class CaseTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name)
        self.library = Library(self.path / 'test.sqlite3')
        self.covers = Covers(self.library.database, self.path)
        self.boards = Boards(self.library, self.covers)
        self.personal = MyStudies(self.library, self.covers)
        self.service = SimpleNamespace(boards=self.boards, my_studies=self.personal, covers=self.covers)

    def add(self, url, previous=None):
        jpeg = bytes.fromhex('ffd8ffc0000b0801b802d001011100ffda00ffd9')
        self.covers.update(dict(url=url, previous=previous, kind='manual', jpeg=base64.b64encode(jpeg).decode()))
        return self.covers.index()['manual'][url]

    def seed(self):
        self.first = self.add('https://example.org/secret')
        self.second = self.add('https://example.org/other')
        update_labels(self.covers, dict(id=self.first, image_key=self.first, revision='',
                      labels=dict(style='简洁', color='蓝色', scene='开通流程', page_type='确认页',
                                  directions=['移动端界面'], note='隐藏的标注')))
        self.board = self.boards.save(dict(action='create', name='同名案例', goal='选择套餐', notes='支付倒计时',
                                      items=[dict(key=self.first, note='续费提醒'), dict(key=self.second)]))
        step = dict(title='提交表单', question='需要几步？', advice='保留草稿', exception='无法连接',
                    reason='未联网', recovery='重试', refs=[dict(key=self.first, caption='选项', note='续费提醒')])
        self.doc = self.personal.save(dict(action='create', title='同名案例', subtitle='下单', direction='mobile',
                                      goal='快速下单', check='保留选择', steps=[step, step]))

    def test_empty_sources_no_mutation(self):
        with patch.object(self.library, 'all', side_effect=AssertionError):
            result = cases(self.service, {})
        self.assertEqual(result['total'], 3)
        self.assertTrue(all(card['missing'] == 6 and not card['covers'] for card in result['cases']))
        self.assertFalse(any(path.exists() for path in [self.covers.path, self.personal.path, self.boards.path]))
        self.assertEqual(cases(self.service, {'q': 'ＡＩ 生成中'})['total'], 1)

    def test_demo_labels_link_to_steps(self):
        for query, identity, number in [('退款趋势', 'dashboard', 2), ('已停止生成', 'assistant', 2),
                                        ('我的权益', 'membership', 3)]:
            result = cases(self.service, dict(kind='builtin', q=query))
            self.assertEqual(result['total'], 1)
            self.assertEqual(result['cases'][0]['source_id'], identity)
            self.assertEqual(result['cases'][0]['matched_steps'], [number])

    def test_facets_keywords_and_privacy(self):
        self.seed()
        with patch.object(self.library, 'all', side_effect=AssertionError):
            result = cases(self.service, dict(direction='移动端界面', scene='开通流程', q='同名 续费提醒'))
        self.assertEqual(result['total'], 2)
        self.assertEqual(result['counts'], dict(builtin=0, board=1, personal=1))
        self.assertNotIn('example.org/secret', str(result))
        self.assertNotIn('隐藏的标注', str(result))
        self.assertNotIn('支付倒计时', str(result))
        matches = {entry['kind']: entry for entry in result['cases']}
        self.assertEqual(matches['personal']['matched_steps'], [1, 2])
        self.assertEqual(matches['board']['matched_steps'], [])
        self.assertEqual(matches['personal']['detail_api'], '/api/my-studies?id='+self.doc['id'])
        self.assertEqual(matches['board']['detail_api'], '/api/boards?id='+self.board['id'])
        self.assertEqual(cases(self.service, dict(pattern='异常恢复', q='未联网'))['total'], 1)
        self.assertEqual(cases(self.service, dict(q='支付倒计时', kind='board'))['total'], 1)
        self.assertEqual(cases(self.service, dict(q='支付倒计时', kind='builtin'))['total'], 0)

    def test_related_and_disappearing_covers(self):
        self.seed()
        identity = 'personal:' + self.doc['id']
        result = cases(self.service, dict(related=identity))
        match = result['cases'][0]
        self.assertEqual(match['id'], 'board:' + self.board['id'])
        self.assertIn('共用 1 张参考图', match['reasons'])
        self.assertNotIn(identity, [row['id'] for row in result['cases']])
        self.add('https://example.org/secret', self.first)
        board = cases(self.service, dict(kind='board'))['cases'][0]
        self.assertEqual(board['covers'][0]['key'], self.second)
        self.assertEqual(board['missing'], 1)
        self.assertFalse(board['scenes'])
        self.assertEqual(cases(self.service, dict(kind='personal'))['cases'][0]['missing'], 1)
        self.boards.save(dict(self.board, action='delete', confirm=True))
        self.assertEqual(cases(self.service, dict(kind='board'))['total'], 0)

    def test_pagination_and_input(self):
        self.seed()
        ids = [card['id'] for card in cases(self.service, {})['cases']]
        self.assertEqual(len(set(ids)), 5)
        self.assertEqual(ids, [cases(self.service, dict(offset=str(index), limit='1'))['cases'][0]['id']
                               for index in range(5)])
        for filters in [dict(kind='x'), dict(limit='101'), dict(offset='-1'), dict(q='a'*161), dict(limit='x')]:
            with self.assertRaises(Problem):
                cases(self.service, filters)

    def test_refuse_linked_database(self):
        for path in [self.covers.path, self.boards.path, self.personal.path]:
            path.symlink_to(self.library.database)
            with self.assertRaisesRegex(Problem, '符号链接'):
                cases(self.service, {})
            path.unlink()
