import base64
import tempfile
import unittest
from pathlib import Path

from covers import Covers
from inspiration import parse_intent, rank_images
from library import Library, Problem
from visuals import gallery


def sample(title, style='', color='', page='', note='', confirmed=False):
    labels = dict(style=style, color=color, page_type=page, note=note)
    return dict(title=title, url='https://example.org/ai?private=hidden', resources=[], labels=labels,
                status='confirmed' if confirmed else 'suggested')


class InspirationTests(unittest.TestCase):
    def test_chinese_phrases_and_english_boundaries(self):
        self.assertEqual(parse_intent('适合 AI 产品官网的深色科技感设计'), (['AI', '产品官网', '深色', '科技'], []))
        self.assertEqual(parse_intent('简洁、有高级感的 Ｂ 端后台'), (['简洁', '高级感', '后台'], []))
        self.assertEqual(parse_intent('AI Dark Tech Landing Page'), (['AI', '深色', '科技', '产品官网'], []))
        self.assertEqual(parse_intent('找一些具有科技感的AI官网'), (['科技', 'AI', '产品官网'], []))
        self.assertEqual(parse_intent('黑白配色的极简官网'), (['黑白', '简洁', '产品官网'], []))

    def test_direct_before_partial_and_stable_order(self):
        partial = sample('局部', '深色科技', page='产品落地页', confirmed=True)
        exact = sample('智能体', '深色科技', page='产品落地页')
        other = sample('AI', '深色科技', page='产品落地页')
        query = '适合 AI 产品官网的深色科技感设计'
        results, _ = rank_images([partial, exact, other], query)
        self.assertEqual([row['title'] for row in results], ['智能体', 'AI', '局部'])
        self.assertEqual(results[-1]['match']['missing'], ['AI'])
        self.assertNotIn('match', exact)
        strict, _ = rank_images([partial, exact, other], query, True)
        self.assertEqual(strict, results[:2])

    def test_partial_is_not_fact(self):
        samples = [sample('图表', note='折线图和留白'), sample('图标', style='极简留白', color='黑白')]
        results, _ = rank_images(samples, '简洁高级的B端后台')
        self.assertEqual(len(results), 1)
        self.assertTrue(all(hit['related'] for hit in results[0]['match']['hits']))
        self.assertFalse(results[0]['match']['full'])
        self.assertEqual(rank_images(samples, '简洁高级的B端后台', True)[0], [])
        self.assertEqual(rank_images(samples, '紫色 B端后台')[0], [])

    def test_tool_page_differs_from_landing_page(self):
        samples = [sample('工具', '渐变', '紫色', '产品落地页'), sample('入口', '渐变', '紫色', '工具入口')]
        results, _ = rank_images(samples, '紫色渐变工具页', True)
        self.assertEqual([item['title'] for item in results], ['入口'])

    def test_mobile_not_phone_number(self):
        samples = [sample('登录', note='手机号输入框'), sample('搜索', note='手机界面')]
        self.assertEqual([row['title'] for row in rank_images(samples, '移动端界面')[0]], ['搜索'])

    def test_exclusions_and_conflict(self):
        samples = [sample('保留', '极简'), sample('插图', '扁平插画'), sample('热烈', color='红色')]
        for query in ('不要插画和红色', '排除插画、红色', '-插图 -红色', '不要插画 不要红色'):
            result, conditions = rank_images(samples, query)
            self.assertEqual(conditions['excluded'], ['插画', '红色'])
            self.assertEqual([row['title'] for row in result], ['保留'])
        for query in ('深色不要暗底', '不要', '   ', '字'*161, ' '.join(str(value) for value in range(13))):
            with self.assertRaises(Problem):
                parse_intent(query)

    def test_unfamiliar_terms_literal_and_private_url_ignored(self):
        images = [sample('Tailwind CSS'), sample('电子商务', style='深色科技')]
        images[0]['url'] = 'https://example.ai/ai?private=hidden'
        for query in ('AI', 'hidden', '博物馆 深色科技', '.*', '[abc]', '<img onerror=bad>'):
            self.assertEqual(rank_images(images, query)[0], [])
        self.assertEqual(len(rank_images(images, '电子商务 深色科技')[0]), 1)

    def test_confirmed_tie_and_same_url_titles(self):
        first = sample('first', '柔和渐变')
        second = sample('second', '柔和渐变', confirmed=True)
        first['resources'] = [dict(title='另一个名字'), dict(title='作品集')]
        self.assertEqual(rank_images([first, second], '渐变')[0][0]['title'], 'second')
        self.assertEqual(rank_images([first], '作品集')[0][0]['match']['hits'][0]['field'], '资源名')

    def test_gallery_scope_and_standard_query(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'sample.sqlite3'
            library = Library(path)
            covers = Covers(path, Path(folder))
            jpeg = base64.b64encode(bytes.fromhex('ffd8ffc0000b0801b802d001011100ffda00ffd9')).decode()
            for domain in ['example.net', 'example.org']:
                covers.update(dict(url='https://'+domain+'/', kind='manual', jpeg=jpeg, previous=None))
            library.save(dict(title='深色科技', url='https://example.net/'))
            self.assertEqual(gallery(covers, library, {'intent':'example'}, True)['total'], 2)
            exported = gallery(covers, library, dict(intent='example', kind='manual', strict='1'))
            self.assertEqual(exported['total'], 1)
            self.assertNotIn('image_key', exported['images'][0])
            self.assertNotIn('example.org', str(exported))
            self.assertEqual(gallery(covers, library, dict(intent='example', kind='site'))['total'], 0)
            self.assertNotIn('search', gallery(covers, library, dict(q='深色')))
            self.assertFalse((Path(folder) / 'sample-boards.sqlite3').exists())
