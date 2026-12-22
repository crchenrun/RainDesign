import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from editorial import Editorial, MAX_BYTES, SOURCES, parse_feed
from library import Problem


def feed(*links):
    items = ''.join('<item><title>Example &amp; Design</title><link>%s</link>'
                    '<description>Do not copy</description><pubDate>Fri, 18 Dec 2026 11:00:00 GMT</pubDate></item>'
                    % link.replace('&', '&amp;') for link in links)
    return ('<rss><channel>' + items + '</channel></rss>').encode(), 'test-tag', 'fixture-date'


class EditorialTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / 'unit.sqlite3'
        self.store = Editorial(self.path)
        self.check = dict(action='check', source='css')

    def test_incremental_and_rejection(self):
        prefix = 'https://css-tricks.com/article'
        raw = feed(prefix + '/', prefix + '?utm_source=feed#top', prefix + '?page=1',
                   'http://css-tricks.com/', 'https://other.example/post', 'javascript:alert(1)')
        with patch('editorial.fetch', return_value=raw):
            self.assertEqual(self.store.update(self.check), dict(added=2, duplicates=1, skipped=3, unchanged=False))
            self.assertEqual(self.store.update(self.check)['duplicates'], 3)
        with patch('editorial.fetch', return_value=None) as fetch:
            self.assertTrue(Editorial(self.path).update(self.check)['unchanged'])
            fetch.assert_called_once_with('css', 'test-tag', 'fixture-date')
        items = self.store.listing(dict(source='css', q='Example'))['items']
        self.assertEqual(len(items), 2)
        self.assertNotIn('Do not copy', json.dumps(items))
        self.assertTrue(items[0]['published'].startswith('2026-12-18'))
        self.assertFalse(self.path.exists())

    def test_failed_update_retains_previous_checkpoint(self):
        with patch('editorial.fetch', return_value=feed('https://css-tricks.com/example')):
            self.store.update(self.check)
        for raw in (b'badxml', b'<!DOCTYPE rss><rss/>', b'<rss/>', b'x' * (MAX_BYTES + 1)):
            with patch('editorial.fetch', return_value=(raw, 'wrong', 'wrong')), self.assertRaises(Problem):
                self.store.update(self.check)
        with patch('editorial.fetch', return_value=None) as fetch:
            self.store.update(self.check)
            fetch.assert_called_once_with('css', 'test-tag', 'fixture-date')
        self.assertEqual(self.store.listing({})['counts'], {'pending': 1})

    def test_paused_sources_no_network(self):
        with patch('editorial.fetch') as fetch:
            self.store.update(dict(action='toggle', source='css', enabled=False))
            self.assertEqual(len(self.store.listing({})['feeds']), len(SOURCES))
            for source in ('css', 'https://example.org', None, []):
                with self.assertRaises(Problem):
                    self.store.update(dict(self.check, source=source))
            fetch.assert_not_called()

    def test_offline_retry_preserves_review(self):
        original = 'https://css-tricks.com/original'
        with patch('editorial.fetch', return_value=feed(original)):
            self.store.update(self.check)
        before = self.store.listing({})
        previous = next(row for row in before['feeds'] if row['source'] == 'css')
        self.store.update(dict(action='review', id=before['items'][0]['id'], revision=0,
                               state='selected', topic='设计工程', note='验证键盘操作'))
        with patch('urllib.request.build_opener') as opener, self.assertRaises(Problem) as failure:
            opener.return_value.open.side_effect = TimeoutError()
            self.store.update(self.check)
        self.assertEqual(failure.exception.status, 502)
        failed = next(row for row in self.store.listing({})['feeds'] if row['source'] == 'css')
        self.assertTrue(failed['error'])
        self.assertEqual(failed['checked'], previous['checked'])
        with patch('editorial.fetch', return_value=feed(original, original + '-new')) as fetch:
            self.assertEqual(self.store.update(self.check)['added'], 1)
            fetch.assert_called_once_with('css', 'test-tag', 'fixture-date')
        after = self.store.listing({})
        self.assertEqual(after['counts'], {'pending': 1, 'selected': 1})
        self.assertFalse(next(row for row in after['feeds'] if row['source'] == 'css')['error'])
        self.assertEqual(self.store.draft()['items'][0]['note'], '验证键盘操作')

    def test_review_stale_write_and_export(self):
        with patch('editorial.fetch', return_value=feed('https://css-tricks.com/one', 'https://css-tricks.com/two')):
            self.store.update(self.check)
        row = self.store.listing({})['items'][0]
        select = dict(action='review', id=row['id'], revision=0, state='selected', topic='界面设计', note='速度变化')
        for invalid in (dict(note=' '), dict(topic='invalid'), dict(state='public'), dict(revision=False)):
            with self.assertRaises(Problem):
                self.store.update(dict(select, **invalid))
        self.store.update(select)
        with self.assertRaises(Problem) as stale:
            self.store.update(dict(select, state='skipped'))
        self.assertEqual(stale.exception.status, 409)
        self.assertEqual(len(self.store.draft()['items']), 1)
        self.assertEqual(self.store.listing(dict(state='selected', q='速度'))['items'][0]['note'], '速度变化')
        self.store.update(dict(select, revision=1, state='pending'))
        self.assertEqual(self.store.draft()['items'], [])

    def test_review_guides_and_reference_only_issue(self):
        with patch('editorial.fetch', return_value=feed('https://css-tricks.com/one', 'https://css-tricks.com/two')):
            self.store.update(self.check)
        first, second = self.store.listing({})['items']
        review = dict(action='review', id=first['id'], state='selected', revision=0, topic='界面设计', note='对比层次')
        for purpose, suggested in [('未知', ''), ('收藏参考', 'garden'), ('设计拆解', ''), ('动手实践', 'fake'),
                                   ('动手实践', []), (None, 'garden')]:
            with self.assertRaises(Problem):
                self.store.update(dict(review, purpose=purpose, suggested=suggested))
        self.store.update(dict(review, purpose='收藏参考', suggested=''))
        self.store.update(dict(review, id=second['id'], purpose='动手实践', suggested='garden'))
        self.assertEqual(self.store.listing(dict(q='动手实践', state='selected'))['items'][0]['suggested'], 'garden')
        self.assertEqual({row['purpose'] for row in self.store.draft()['items']}, {'收藏参考', '动手实践'})
        reference = dict(id=first['id'], revision=1, track='')
        practice = dict(id=second['id'], revision=1, track='dashboard')
        body = dict(date='2026-12-20', revision=0, headline='同一期')
        for invalid in [dict(reference, track='garden'), dict(practice, track='')]:
            with self.assertRaises(Problem):
                self.store.issue(dict(body, entries=[invalid]))
        self.store.issue(dict(body, entries=[reference, practice]))
        self.assertFalse(self.store.has_daily())
        self.store.feature(dict(action='feature', revision=1))
        items = Editorial(self.path).daily()['editions'][0]['items']
        self.assertEqual([(item['purpose'], item['track']) for item in items], [('收藏参考', ''), ('动手实践', 'dashboard')])
        self.assertFalse(any({'suggested', 'id', 'pick', 'revision'} & set(item) for item in items))
        self.assertEqual(self.store.update(dict(review, revision=1, purpose='设计拆解', suggested='garden'))['withdrawn'], 1)
        self.assertFalse(self.store.has_daily())
        self.assertEqual(self.store.issue()['entries'], [practice])

    def test_previous_daily_works_before_opening_editorial(self):
        with patch('editorial.fetch', return_value=feed('https://css-tricks.com/one')):
            self.store.update(self.check)
        row = self.store.listing({})['items'][0]
        self.store.review(dict(id=row['id'], state='selected', revision=0, topic='界面设计', note='旧稿'))
        self.store.issue(dict(date='2026-12-20', revision=0, headline='旧版', entries=[
            dict(id=row['id'], revision=1, track='garden')]))
        self.store.feature(dict(action='feature', revision=1))
        expected = self.store.daily()
        with self.store.connection() as connection:
            connection.execute('DROP TABLE pick_guides')
        self.assertEqual(self.store.daily(), expected)
        self.assertIsNone(self.store.issue()['items'][0]['purpose'])
        self.assertEqual(self.store.daily(), expected)

    def test_issue_order_and_withdrawal(self):
        with patch('editorial.fetch', return_value=feed('https://css-tricks.com/first', 'https://css-tricks.com/second')):
            self.store.update(self.check)
        for row in self.store.listing({})['items']:
            self.store.update(dict(action='review', id=row['id'], revision=0, state='selected', topic='界面设计', note='练习'))
        entries = [dict(id=row['id'], revision=row['revision'], track='garden')
                   for row in reversed(self.store.issue()['items'])]
        body = dict(headline='本期主题', date='2026-12-20', summary='试做', entries=entries, revision=0)
        self.assertEqual(self.store.issue(body), {'revision': 1})
        self.assertEqual(Editorial(self.path).issue()['entries'], entries)
        with self.assertRaises(Problem) as conflict:
            self.store.issue(body)
        self.assertEqual(conflict.exception.status, 409)
        self.store.update(dict(action='review', state='pending', id=entries[0]['id'], revision=1))
        self.assertEqual(self.store.issue()['entries'], entries[1:])
        self.assertEqual(self.store.issue()['omitted'], 1)
        with self.assertRaises(Problem) as stale:
            self.store.issue(dict(body, revision=1))
        self.assertEqual(stale.exception.status, 409)
        self.store.issue(dict(body, revision=1, entries=entries[1:]))
        self.assertEqual(self.store.issue()['omitted'], 0)
        self.assertFalse(self.path.exists())

    def test_issue_requires_selected_revision_and_known_track(self):
        with patch('editorial.fetch', return_value=feed('https://css-tricks.com/first')):
            self.store.update(self.check)
        row = self.store.listing({})['items'][0]
        entry = dict(id=row['id'], revision=0, track='garden')
        body = dict(headline='练习', date='2026-12-20', entries=[entry], revision=0)
        with self.assertRaises(Problem):
            self.store.issue(body)
        self.store.update(dict(action='review', id=row['id'], revision=0, state='selected', note='练习', topic='移动端'))
        entry['revision'] = 1
        for invalid in (dict(date='2026-02-29'), dict(headline=' '), dict(entries=[]), dict(entries=[entry, entry]),
                        dict(entries=[dict(entry, track='https://example.org')]), dict(entries=[dict(entry, url='fake')]),
                        dict(entries=[dict(entry, revision=True)])):
            with self.subTest(invalid=invalid), self.assertRaises(Problem):
                self.store.issue(dict(body, **invalid))
        self.assertEqual(self.store.issue()['revision'], 0)
        self.store.issue(body)
        self.store.update(dict(action='review', id=row['id'], revision=1, state='selected', note='改稿', topic='移动端'))
        self.assertEqual(self.store.issue()['entries'], [])
        self.assertEqual(self.store.issue()['items'][0]['note'], '改稿')

    def test_daily_requires_confirmation_and_preserves_old_editions(self):
        self.assertEqual(self.store.daily(), {'editions': []})
        self.assertFalse(self.store.path.exists())
        with patch('editorial.fetch', return_value=feed('https://css-tricks.com/one', 'https://css-tricks.com/two',
                                                       'https://css-tricks.com/pending')):
            self.store.update(self.check)
        for row in self.store.listing({})['items']:
            if row['url'].endswith('pending'):
                continue
            self.store.review(dict(id=row['id'], revision=0, state='selected', topic='设计工程', note='核对间距'))
        entries = [dict(id=row['id'], revision=row['revision'], track='garden') for row in self.store.issue()['items']]
        body = dict(date='2026-12-20', headline='间距', summary='第一期', revision=0, entries=entries)
        self.store.issue(body)
        self.assertFalse(self.store.has_daily())
        self.assertEqual(self.store.daily()['editions'], [])
        confirm = dict(action='feature', revision=1)
        for invalid in (dict(revision=True), dict(revision=0), dict(action='publish')):
            with self.assertRaises(Problem):
                self.store.feature(dict(confirm, **invalid))
        number = self.store.feature(confirm)['editions'][0]['number']
        initial = self.store.daily()['editions'][0]
        self.assertEqual(set(initial), {'date', 'headline', 'summary', 'items'})
        self.assertEqual([item['url'] for item in initial['items']], [row['url'] for row in self.store.issue()['items']])
        for item in initial['items']:
            self.assertEqual(set(item), {'url', 'track', 'title', 'sources', 'topic', 'note'})
            self.assertEqual(item['sources'], ['CSS-Tricks'])
        self.store.issue(dict(body, revision=1, headline='另一版'))
        for revision in (1, 2):
            with self.assertRaises(Problem) as conflict:
                self.store.feature(dict(confirm, revision=revision))
            self.assertEqual(conflict.exception.status, 409)
        self.store.issue(dict(body, revision=2, date='2026-12-21', entries=[dict(entries[0], track='dashboard')]))
        self.store.feature(dict(confirm, revision=3))
        latest, previous = Editorial(self.path).daily()['editions']
        self.assertEqual(previous, initial)
        self.assertEqual(latest['items'][0]['track'], 'dashboard')
        self.assertEqual(self.store.listing({'state': 'selected'})['items'][0]['featured'], 2)
        self.store.feature(dict(action='withdraw', number=number))
        self.assertEqual(self.store.daily()['editions'], [latest])
        self.assertEqual(len(self.store.issue()['items']), 2)
        with self.assertRaises(Problem):
            self.store.feature(dict(action='withdraw', number=number))
        self.assertFalse(self.path.exists())

    def test_review_withdraws_linked_editions_and_blocks_stale_confirmation(self):
        with patch('editorial.fetch', return_value=feed('https://css-tricks.com/one', 'https://css-tricks.com/two')):
            self.store.update(self.check)
        for row in self.store.listing({})['items']:
            self.store.review(dict(id=row['id'], revision=0, state='selected', topic='移动端', note='核对'))
        entries = [dict(id=row['id'], revision=1, track='garden') for row in self.store.issue()['items']]
        for revision, day in enumerate(('2026-12-20', '2026-12-19')):
            self.store.issue(dict(date=day, headline='标题', revision=revision, entries=entries))
            self.store.feature(dict(action='feature', revision=revision+1))
        result = self.store.review(dict(id=entries[1]['id'], revision=1, state='selected', topic='移动端', note='改稿'))
        self.assertEqual(result['withdrawn'], 2)
        with self.assertRaises(Problem):
            self.store.feature(dict(action='feature', revision=2))
        self.assertEqual(self.store.issue()['editions'], [])
        self.assertFalse(self.store.has_daily())
        entries[1]['revision'] = 2
        self.store.issue(dict(date='2026-12-20', headline='标题', revision=2, entries=entries))
        self.store.feature(dict(action='feature', revision=3))
        self.assertEqual(self.store.daily()['editions'][0]['items'][1]['note'], '改稿')
        self.store.review(dict(id=entries[0]['id'], revision=1, state='pending'))
        self.assertEqual(self.store.daily()['editions'], [])

    def test_pagination_and_malformed_source(self):
        with patch('editorial.fetch', return_value=feed(*['https://css-tricks.com/post/%s' % index for index in range(34)])):
            self.store.update(self.check)
        self.assertEqual(len(self.store.listing({})['items']), 30)
        self.assertEqual(len(self.store.listing(dict(offset='30'))['items']), 4)
        with self.assertRaises(Problem):
            self.store.listing(dict(offset='-1'))
        with self.assertRaises(Problem):
            parse_feed(feed('https://www.nngroup.com/article')[0], SOURCES['css'][2])

    def test_existing_preferences_and_new_sources(self):
        with sqlite3.connect(self.store.path) as connection:
            connection.execute('''CREATE TABLE feeds(source TEXT PRIMARY KEY,enabled INTEGER DEFAULT 1,
                etag TEXT,modified TEXT,checked TEXT,error TEXT,added INTEGER,duplicates INTEGER,skipped INTEGER)''')
            connection.execute("INSERT INTO feeds(source,enabled,checked) VALUES('css',0,'previous')")
        with patch('editorial.fetch') as remote:
            feeds = {row['source']: row for row in self.store.listing({})['feeds']}
            self.assertEqual(feeds['css']['checked'], 'previous')
            self.assertEqual({key for key, row in feeds.items() if row['enabled']},
                             {'codrops', 'webdev', 'smashing', 'nng'})
            self.assertEqual(len({row['group'] for row in feeds.values()}), 5)
            with self.assertRaises(Problem):
                self.store.update(dict(action='check', source='figma'))
            remote.assert_not_called()
        self.store.update(dict(action='toggle', source='figma', enabled=True))
        self.assertTrue(next(row for row in Editorial(self.path).listing({})['feeds'] if row['source']=='figma')['enabled'])

    def test_atom_limits_order_and_alternate_links(self):
        entries = ''.join(f'''<entry><title>Update {day}</title>
                    <link rel="self" href="https://www.figma.com/internal"/>
                    <link href="https://www.figma.com/release-notes/?title={day}"/>
                    <updated>2026-12-{day:02d}T08:00:00+08:00</updated></entry>''' for day in range(1, 15))
        raw = ('<feed xmlns="http://www.w3.org/2005/Atom">' + entries +
               '<entry><title>Skip</title><link href="https://external.example/"/></entry></feed>').encode()
        self.store.update(dict(action='toggle', source='figma', enabled=True))
        with patch('editorial.fetch', return_value=(raw, 'tag', '')):
            preview = self.store.update(dict(action='preview', source='figma'))
            self.assertEqual(len(preview['items']), 10)
            self.assertEqual(preview['items'][0]['published'], '2026-12-14T00:00:00+00:00')
            self.assertEqual(preview['items'][0]['title'], 'Update 14')
            result = self.store.update(dict(action='check', source='figma'))
            self.assertEqual((result['added'], result['skipped']), (10, 1))
        self.assertEqual({row['title'] for row in self.store.listing({})['items']},
                         {'Update %s' % day for day in range(5, 15)})

    def test_preview_is_read_only_and_keep_only_uses_preview(self):
        spec = dict(source='fontsinuse', action='preview')
        url = 'https://fontsinuse.com/uses/1'
        with patch('editorial.fetch', return_value=feed(url, url + '/', url + '2')) as remote:
            preview = self.store.update(spec)
            remote.assert_called_once_with('fontsinuse', None, None)
        self.assertEqual(len(preview['items']), 2)
        self.assertFalse(self.store.path.exists())
        keep = dict(spec, action='keep', url=url, title='arbitrary', state='selected')
        for invalid in (dict(source='css'), dict(url='https://fontsinuse.com/new'), dict(url=[])):
            with self.assertRaises(Problem):
                self.store.update(dict(keep, **invalid))
        self.assertEqual(self.store.update(keep), dict(added=1, state='pending'))
        item = self.store.listing({})['items'][0]
        self.assertEqual(item['title'], 'Example & Design')
        self.store.review(dict(id=item['id'], revision=0, state='selected', topic='品牌视觉', note='字重对比'))
        self.assertEqual(self.store.update(keep), dict(added=0, state='selected'))
        with patch('editorial.fetch', return_value=feed(url)):
            self.assertEqual(self.store.update(spec)['items'][0]['state'], 'selected')
        with patch('editorial.monotonic', return_value=10**12), self.assertRaises(Problem):
            self.store.update(keep)
        self.assertEqual(self.store.listing({})['counts'], {'selected': 1})
        self.assertEqual(self.store.issue()['items'][0]['note'], '字重对比')
        self.assertFalse(self.store.has_daily())
        self.assertIsNone(next(row for row in self.store.listing({})['feeds'] if row['source']=='fontsinuse')['checked'])

    def test_community_links_and_repo_scope(self):
        discussion = 'https://news.ycombinator.com/item?id=23'
        raw = ('<rss><channel><item><title>Show HN</title><link>https://example.org/</link>'
               '<comments>' + discussion + '</comments></item></channel></rss>').encode()
        self.assertEqual(parse_feed(raw, SOURCES['showhn'].url)[0][0][1], discussion)
        with self.assertRaises(Problem):
            parse_feed(raw.replace(b'news.ycombinator.com', b'example.org'), SOURCES['showhn'].url)
        commit = 'https://github.com/emilkowalski/skills/commit/' + 'a' * 40
        atom = ('<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Change</title><link href="' +
                commit + '"/><updated>2026-12-04T12:00:00Z</updated></entry></feed>').encode()
        self.assertEqual(parse_feed(atom, SOURCES['emil'].url)[0][0][1], commit)
        with self.assertRaises(Problem):
            parse_feed(atom, SOURCES['kubai'].url)
