import json
import re
import sqlite3
import unicodedata
from collections import Counter
from contextlib import closing
from urllib.parse import quote

from covers import PUBLIC
from directions import DIRECTIONS
from library import Problem, text_field
from visuals import EXAMPLES, STUDIES


KINDS = {'builtin': '内置案例', 'personal': '个人专题', 'board': '项目灵感板'}
PATTERNS = {
    '筛选与查询': r'筛选|过滤|查询|搜索|检索|filter|search',
    '数据下钻': r'下钻|明细|查看趋势|查波动|drill.down',
    '输入与引导': r'输入框|提问|引导|填写|表单|prompt|onboarding',
    '确认操作': r'确认领取|确认提交|二次确认|确认前|确认操作|confirm',
    '进度反馈': r'进度|进行中|处理中|生成中|加载|loading|progress',
    '结果反馈': r'反馈|核对|结果|成功|已领取|result',
    '异常恢复': r'重试|超时|异常状态|中断|无结果|取消生成|失败|retry',
    '导航切换': r'导航|侧栏|切换|标签页|navigation',
    '批量操作': r'批量|多选|批选|全选|bulk',
}
BRANCHES = {
    'dashboard': (3, '筛选无结果', '清除筛选，保留日期范围'),
    'assistant': (2, '停止生成', '保留原问题，继续生成'),
    'membership': (2, '领取超时', '查询领取记录，避免重复领取'),
}
BUILTIN_FACETS = {
    'dashboard': ('经营分析', ['数据下钻', '筛选与查询', '批量操作', '异常恢复']),
    'assistant': ('AI 对话', ['输入与引导', '进度反馈', '结果反馈', '异常恢复']),
    'membership': ('会员权益', ['确认操作', '结果反馈', '异常恢复']),
}
DEMO_LABELS = {
    'dashboard': ('经营概览 订单数 退款笔数 退款率', '退款趋势 每日退款笔数', '退款明细 订单号 待审核 待退款 已退款 没有符合条件的订单'),
    'assistant': ('设计助手 会员领取页 领取限制', '正在检查领取条件 已停止生成 继续生成', '操作结果 有效期 处理中 查看记录'),
    'membership': ('我的会员 年度会员 设计课程体验券', '确认领取 领取结果待确认 查询领取结果', '已领取 我的权益 领取后 7 天内有效'),
}


def normalized(value):
    return unicodedata.normalize('NFKC', value).casefold()


def readonly(path):
    if path.is_symlink():
        raise Problem('不能通过符号链接读取案例来源。')
    return sqlite3.connect(path.absolute().as_uri() + '?mode=ro', uri=True)


def documents(path, query):
    if path.exists() or path.is_symlink():
        with closing(readonly(path)) as connection:
            for record, in connection.execute(query):
                yield json.loads(record)


class CaseImages:
    def __init__(self, covers):
        self.covers = covers
        self.checked = {}
        self.labels = {}
        self.manual = set()
        if covers.path.exists() or covers.path.is_symlink():
            with closing(readonly(covers.path)) as connection:
                self.manual = {row[0] for row in connection.execute('SELECT id FROM covers WHERE length(content)>0')}
                if connection.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='visual_labels'").fetchone():
                    self.labels = {key: json.loads(value) for key, value in connection.execute(
                        'SELECT image_key, labels FROM visual_labels WHERE labels IS NOT NULL')}

    def resolve(self, key):
        if key not in self.checked:
            identity = key.split(':', 1)[0]
            available = key in self.manual and bool(re.fullmatch('[0-9a-f]{32}', key))
            if identity in PUBLIC:
                try:
                    self.covers.read_checked(identity, key)
                    available = True
                except (Problem, OSError):
                    available = False
            self.checked[key] = dict(id=identity, key=key) if available else None
        return self.checked[key]

    def facets(self, image):
        example = EXAMPLES.get(image['id'], {})
        original = image['key'] == image['id'] + ':' + example.get('digest', '')
        return self.labels.get(image['key'], example if original else {})


def builtin_reference(item):
    identity, caption, note = item
    example = EXAMPLES[identity]
    return dict(key=identity + ':' + example['digest'], title=example['title'], caption=caption, note=note)


def study_content(doc, builtin):
    steps, refs = [], []
    branch = BRANCHES.get(doc['id'])
    for number, step in enumerate(doc['steps'], 1):
        exception, response = step.get('exception', ''), step.get('reason', '')
        if builtin and branch and number == branch[0]:
            exception, response = branch[1:]
        steps.append(dict(title=step['title'], question=step['question'], exception=exception,
                          text=[step['advice'], response, step.get('recovery', '')]))
        if builtin:
            steps[-1]['text'].append(DEMO_LABELS[doc['id']][number-1])
        for item in step['refs']:
            refs.append(builtin_reference(item) if builtin else item)
            ref = refs[-1]
            steps[-1]['text'].extend([ref['title'], ref['caption'], ref['note']])
    return steps, refs


def project_case(doc, kind, images, terms):
    board = kind == 'board'
    title = doc['name'] if board else doc['title']
    steps, refs = ([], doc['items']) if board else study_content(doc, kind == 'builtin')
    direction = DIRECTIONS.get(doc.get('direction'))
    scenes, inferred = Counter(), Counter()
    available = {}
    keys = dict.fromkeys(item['key'] for item in refs)
    for key in keys:
        image = images.resolve(key)
        if image:
            available[key] = image
            labels = images.facets(image)
            if labels.get('scene'):
                scenes[labels['scene']] += 1
            inferred.update(labels.get('directions', []))
    directions = [direction] if direction else list(dict(inferred.most_common()))
    summary = doc.get('subtitle') or doc['goal']
    content = [title, doc.get('subtitle', ''), doc['goal'], doc.get('check', ''), doc.get('notes', '')]
    matched_steps = []
    for index, step in enumerate(steps, 1):
        parts = [step['title'], step['question'], step['exception'], *step.pop('text')]
        content.extend(parts)
        if terms:
            step_text = normalized('\n'.join(parts))
            if any(term in step_text for term in terms):
                matched_steps.append(index)
    if board:
        for ref in refs:
            content.extend([ref['title'], ref['note']])
    prose = normalized('\n'.join(content))
    patterns = [label for label, expression in PATTERNS.items() if re.search(expression, prose)]
    if any(step['exception'] for step in steps) and '异常恢复' not in patterns:
        patterns.append('异常恢复')
    scene_names = list(dict(scenes.most_common()))
    if kind == 'builtin':
        scene, patterns = BUILTIN_FACETS[doc['id']]
        scene_names = [scene] + [name for name in scene_names if name != scene]
    identity = quote(doc['id'], safe='')
    link = ('/boards?id=' if board else '/studies?id=') + identity
    detail = {'board': '/api/boards?id='+identity, 'personal': '/api/my-studies?id='+identity,
              'builtin': '/api/studies'}[kind]
    card = dict(id=kind+':'+doc['id'], kind=kind, title=title, summary=summary[:300],
                href=link, detail_api=detail, source_id=doc['id'], matched_steps=matched_steps,
                updated=doc.get('updated_at') if board else doc.get('updated'),
                steps=steps, covers=list(available.values())[:3], images=len(available),
                missing=len(keys)-len(available), scenes=scene_names, directions=directions,
                patterns=patterns, inferred_direction=not direction and bool(directions))
    searchable = prose + '\n' + normalized(' '.join([KINDS[kind], *directions, *scene_names, *patterns]))
    return card, searchable, set(available)


def relevance(source, candidate):
    original, _, first = source
    card, _, second = candidate
    shared = len(first & second)
    score = 6 * shared
    reasons = ['共用 %d 张参考图' % shared] if shared else []
    for key, label, weight in [('scenes', '场景', 4), ('directions', '方向', 3), ('patterns', '交互', 1)]:
        overlap = [name for name in original[key] if name in card[key]]
        if overlap:
            score += weight * len(overlap)
            reasons.append(label + ' · ' + '、'.join(overlap[:2]))
    return score, reasons


def cases(server, filters):
    kind = filters.get('kind', '')
    if kind and kind not in KINDS:
        raise Problem('案例来源无效。')
    try:
        limit = int(filters.get('limit', '24'))
        offset = int(filters.get('offset', '0'))
    except ValueError:
        raise Problem('分页参数必须为整数。')
    if not 1 <= limit <= 100 or offset < 0:
        raise Problem('每页 1 至 100 条，起点不能为负数。')
    terms = normalized(text_field(filters.get('q', ''), '检索词', 160)).split()
    fields = {'direction': 'directions', 'scene': 'scenes', 'pattern': 'patterns'}
    images = CaseImages(server.covers)
    rows = [project_case(doc, 'builtin', images, terms) for doc in STUDIES]
    for doc in documents(server.my_studies.path, 'SELECT document FROM studies ORDER BY id'):
        rows.append(project_case(doc, 'personal', images, terms))
    for doc in documents(server.boards.path, 'SELECT document FROM boards ORDER BY id'):
        rows.append(project_case(doc, 'board', images, terms))
    rows.sort(key=lambda row: row[0]['updated'] or '', reverse=True)
    related = filters.get('related')
    source = next((row for row in rows if row[0]['id'] == related), None)
    if related and not source:
        raise Problem('案例不存在或已移除。', 404)
    facets = {field: sorted({name for card, _, _ in rows for name in card[field]}) for field in fields.values()}
    counts = dict.fromkeys(KINDS, 0)
    matches = []
    for row in rows:
        card, searchable, _ = row
        if row is source or not all(term in searchable for term in terms):
            continue
        if any(filters.get(key) and filters[key] not in card[field] for key, field in fields.items()):
            continue
        if source:
            score, reasons = relevance(source, row)
            if not score:
                continue
            card.update(reasons=reasons, score=score)
        counts[card['kind']] += 1
        if not kind or card['kind'] == kind:
            matches.append(card)
    if source:
        matches.sort(key=lambda card: card['score'], reverse=True)
    return dict(schema_version=1, visibility='local-private', kinds=KINDS, counts=counts, facets=facets,
                total=len(matches), offset=offset, has_more=offset+limit < len(matches), cases=matches[offset:offset+limit])
