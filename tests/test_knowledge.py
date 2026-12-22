import base64
import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from boards import Boards
from covers import Covers
from knowledge import Knowledge, Sources
from library import Library, Problem
from my_studies import MyStudies
from visuals import update_labels


class KnowledgeTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name)
        self.library = Library(self.path / 'demo.sqlite3')
        self.store = Knowledge(self.library.database)
        self.covers = Covers(self.library.database, self.path)
        self.boards = Boards(self.library, self.covers)
        self.personal = MyStudies(self.library, self.covers)
        self.server = SimpleNamespace(covers=self.covers, boards=self.boards, my_studies=self.personal)

    def image(self, previous=None):
        jpeg = bytes.fromhex('ffd8ffc0000b0801b802d001011100ffda00ffd9')
        return self.covers.update(dict(url='https://example.org/private-note', previous=previous,
                                       jpeg=base64.b64encode(jpeg).decode()))['id']

    def body(self, source, index=0):
        option = Sources(self.server).list(source)['options'][index]
        return dict(action='create', source=source, stamp=option['stamp'], title='表单中断后保留输入',
                    principle='保留原问题', scene='AI 对话', tags=['恢复', '中断'], interaction='继续生成',
                    mistakes='清空草稿', verification='重新进入时输入是否保留？')

    def save(self, **body):
        return self.store.save(self.server, body)

    def confirm(self, result):
        return self.save(action='confirm', reviewed=True, **result)

    def read(self, **filters):
        return self.store.search(self.server, filters, private=True)['cards']

    def export(self, **filters):
        return self.store.search(self.server, filters)['cards']

    def test_empty_and_invalid_source_no_side_effect(self):
        self.assertEqual(self.read(), [])
        self.assertEqual(self.export(), [])
        for source in ['builtin:assistant', 'gallery:../secret', 'board:fake', 'gallery:pixso.cn:fake']:
            self.assertEqual(Sources(self.server).list(source)['options'], [])
        with self.assertRaises(Problem):
            self.save(action='confirm', id='fake')
        self.assertFalse(any(path.exists() for path in (self.store.path, self.covers.path, self.personal.path, self.boards.path)))

    def test_confirmation_projection_and_restart(self):
        key = self.image()
        board = self.boards.save(dict(action='create', name='私人项目', items=[dict(key=key, note='私人备注')]))
        body = self.body('board:' + board['id'])
        result = self.save(**body, confirmed_at='forged', evidence=dict(href='https://example.org/forged'))
        self.assertEqual(self.export(state='candidate'), [])
        with self.assertRaises(Problem):
            self.save(action='confirm', **result)
        confirmed = self.confirm(result)
        self.store = Knowledge(self.library.database)
        with patch.object(self.library, 'all', side_effect=AssertionError):
            cards = self.export(q='ＡＩ 草稿', tag='中断', scene='AI 对话')
            self.assertEqual(len(cards), 1)
            self.assertEqual(cards[0]['reference']['key'], key)
            self.assertEqual(self.export(q='私人项目'), [])
            self.assertEqual(self.export(tag='其他'), [])
            self.assertEqual(self.read(q='私人项目')[0]['state'], 'confirmed')
        serialized = json.dumps(cards, ensure_ascii=False)
        for word in ('私人备注', '私人项目', 'private-note', 'forged', 'example.org'):
            self.assertNotIn(word, serialized)
        self.save(action='withdraw', **confirmed)
        self.assertEqual(self.export(), [])

    def test_edit_conflict_and_delete(self):
        body = self.body('gallery:' + self.image())
        candidate = self.save(**body)
        confirmed = self.confirm(candidate)
        edit = dict(body, action='edit', scene='编辑表单', **confirmed)
        updated = self.save(**edit)
        self.assertEqual(self.export(), [])
        with self.assertRaises(Problem) as conflict:
            self.save(**edit)
        self.assertEqual(conflict.exception.status, 409)
        with self.assertRaises(Problem):
            self.save(action='delete', **updated)
        self.assertEqual(self.read()[0]['scene'], '编辑表单')
        self.save(action='delete', remove=True, **updated)
        self.assertEqual(self.read(), [])

    def test_reordered_personal_steps_and_rebind(self):
        key = self.image()
        first = dict(title='起点', question='', advice='', exception='', reason='', recovery='',
                     refs=[dict(key=key, caption='输入', note='第一步笔记')])
        second = dict(first, title='终点', refs=[dict(key=key, caption='退出', note='第二步笔记')])
        doc = dict(title='对话专题', subtitle='', goal='', check='', direction='ai', steps=[first, second])
        saved = self.personal.save(dict(doc, action='create'))
        source = 'personal:' + saved['id']
        body = self.body(source, 1)
        confirmed = self.confirm(self.save(**body))
        self.assertEqual(self.export()[0]['reference']['step'], 2)
        self.personal.save(dict(saved, action='edit', steps=[second, first]))
        self.assertEqual(self.export(), [])
        self.assertEqual(self.read(state='review')[0]['evidence']['note'], '第二步笔记')
        with self.assertRaises(Problem):
            self.confirm(confirmed)
        with self.assertRaises(Problem):
            self.save(**body)
        edited = self.save(**dict(self.body(source), action='edit', **confirmed))
        self.assertEqual(self.read()[0]['state'], 'candidate')
        self.confirm(edited)
        self.assertEqual(self.export()[0]['reference']['step'], 1)

    def test_deleted_board_keeps_text(self):
        board = self.boards.save(dict(action='create', name='项目', items=[dict(key=self.image())]))
        self.confirm(self.save(**self.body('board:' + board['id'])))
        self.boards.save(dict(board, action='delete', confirm=True))
        self.assertEqual(self.export(), [])
        self.assertEqual(self.read(state='review')[0]['principle'], '保留原问题')

    def test_gallery_annotation_and_replaced_image(self):
        key = self.image()
        source = 'gallery:' + key
        self.confirm(self.save(**self.body(source)))
        update_labels(self.covers, dict(id=key, image_key=key, revision='', labels=dict(
            style='简洁', color='黑白', scene='表单', page_type='确认页', note='来源笔记')))
        self.assertEqual(self.export(), [])
        self.assertTrue(self.read(state='review')[0]['available'])
        self.image(key)
        self.assertFalse(self.read(state='review')[0]['available'])
        self.assertEqual(Sources(self.server).list(source)['options'], [])

    def test_input_limits_and_symlinks(self):
        body = self.body('gallery:' + self.image())
        for change in [dict(title=' '), dict(tags=['标签'] * 11), dict(tags='不合法'), dict(principle='过长' * 601),
                       dict(stamp='fake'), dict(source='builtin:assistant'), dict(action='publish')]:
            with self.assertRaises(Problem):
                self.save(**dict(body, **change))
        self.store.path.symlink_to(self.path / 'unrelated.sqlite3')
        with self.assertRaises(Problem):
            self.save(**body)
        with self.assertRaises(Problem):
            self.read()
        self.assertFalse(self.store.path.exists())

    def test_invalid_text_rolls_back(self):
        body = self.body('gallery:' + self.image())
        confirmed = self.confirm(self.save(**body))
        with self.assertRaises(Problem):
            self.save(**dict(body, action='edit', title='\ud800', **confirmed))
        self.assertEqual(self.export()[0]['revision'], confirmed['revision'])
