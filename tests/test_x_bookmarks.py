import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

from backups import Backups, canonical
from import_x_bookmarks import LINK, POST, SOURCE, collect, organize, related_ids
from library import Library, Problem


class XBookmarksTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.library = Library(self.root / 'test.sqlite3')

    def write(self, filename, identity, body):
        (self.root / filename).write_text(f"""---
id: "{identity}"
author: "Test"
username: "@sample"
published: 2026-10-20
scraped_date: 2026-10-21
url: "https://x.com/sample/status/{identity}"
---
# Tweet by Test (@sample)

{body}

[View on X](https://x.com/sample/status/{identity})
""", encoding='utf-8')

    def test_link_originals_and_preserve_prior_edits(self):
        self.write('first.md', 123, '动效参考 http://example.org—动画\nhttps://example.org/a#part')
        self.write('copy.md', 123, 'https://example.org/?utm_source=demo\nhttps://example.org/a#other')
        self.write('second.md', 124, 'Another https://example.org/')
        with closing(self.library.connect()) as connection, connection:
            old = self.library.insert(dict(title='已有笔记', url='https://example.org/', favorite=True,
                description='个人备注', category='体验与研究', tags=['UX'], folder_path=['研究'],
                source='浏览器', cover='grid'), connection)
        scan = collect(self.root)
        preview = organize(self.library, scan)
        self.assertEqual(len(self.library.all()), 1)
        self.assertEqual((preview['new'], preview['linked']), (4, 1))
        result = organize(self.library, scan, True)
        self.assertTrue(organize(self.library, scan, True)['replayed'])
        self.assertEqual(result['stats']['duplicate_files'], 1)
        current = self.library.get(old['id'])
        self.assertEqual(current, dict(old, tags=['UX', SOURCE, LINK], revision=2, updated_at=current['updated_at']))
        self.assertEqual(len(related_ids(self.library, old['id'])), 2)
        self.assertEqual(len(self.library.query(dict(tag=POST))), 2)
        self.assertEqual(len(self.library.query(dict(tag=LINK))), 3)
        self.assertEqual(len(Backups(self.library).read(result['before'])['payload']['resources']), 1)
        self.assertEqual(len(Backups(self.library).read(result['after'])['payload']['resources']), 5)

    def test_private_and_media_not_imported(self):
        self.write('post.md', 125, """设计系统与组件
![](https://pbs.twimg.com/media/test.jpg)
[▶ Video](https://x.com/sample/status/125/video/1)
https://example.org/?pwd=hiddenvalue
https://example.org/short…
https://localhost/demo
https://example.org/a?first=1&amp;second=2""")
        result = organize(self.library, collect(self.root), True)
        self.assertEqual(result['new'], 2)
        self.assertNotIn(b'hiddenvalue', canonical(self.library.all()))
        link = self.library.query(dict(tag=LINK))[0]
        self.assertEqual(link['url'], 'https://example.org/a?first=1&second=2')
        post = self.library.query(dict(tag=POST))[0]
        self.assertEqual(post['category'], '设计系统')
        self.assertEqual(related_ids(self.library, post['id']), [link['id']])

    def test_failed_backup_rolls_back_everything(self):
        self.write('post.md', 126, 'https://example.org/')
        with patch.object(Backups, 'store', side_effect=Problem('无法备份')):
            with self.assertRaises(Problem):
                organize(self.library, collect(self.root), True)
        with closing(self.library.connect()) as connection:
            self.assertEqual(Backups(self.library).snapshot(connection), dict(resources=[], imports=[]))
