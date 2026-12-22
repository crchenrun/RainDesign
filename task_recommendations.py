from urllib.parse import urlsplit

from library import string_list


MAX_PICKS = 5
QUOTAS = {'cases': 1, 'images': 3, 'principles': 2, 'sites': 2}
ROLES = {'cases': '梳理流程', 'images': '对照画面', 'principles': '核对原则', 'sites': '查找实例'}
SITE_CHECKS = {
    '退款': '核对退款入口、处理进度和失败后的下一步是否容易找到。',
    '订单': '从订单列表进入详情后返回，检查筛选条件和滚动位置是否保留。',
    '筛选': '尝试组合筛选，检查条件回显、清空入口和无结果反馈。',
    '中断': '中断后检查已输入内容能否保留，以及从哪里继续。',
    '对话': '对照首次输入、等待和连续追问时的界面变化。',
    '领取': '对照领取前后的按钮状态、使用条件和结果反馈。',
    '会员': '核对可用权益、有效期和已过期状态是否容易区分。',
    '定价': '比较套餐差异、计费周期和升级入口的相对位置。',
    '产品官网': '看首屏如何解释产品价值、展示产品画面并引导下一步。',
    '设计系统': '对照组件的适用场景、变体和异常状态说明。',
    '表单': '检查必填提示、错误定位与提交失败后的输入保留。',
    '后台': '比较高频操作、筛选区和数据主体的层级。',
    '移动端': '检查单手操作下主按钮的触达和返回路径。',
}


def reading_guide(group, row):
    hits = row['match']
    direct = [hit['term'] for hit in hits['direct']]
    related = [hit['term'] for hit in hits['related']]
    topic = '、'.join((direct or related)[:3])
    role = ROLES[group]
    if group == 'cases':
        step = next((item for item in row['steps'] if item['number'] == row['focus_step']), None)
        if step:
            role = '第 %d 步 · %s' % (step['number'], step['title'])
            question = step.get('question') or '对照这一步，检查「%s」的入口、操作和反馈。' % topic
        else:
            question = '比较「%s」的页面安排，找出从入口到结果的关键变化。' % topic
    elif group == 'images':
        question = row['observation'] or '对照原图，检查「%s」相关的信息层级和主要操作位置。' % topic
    elif group == 'principles':
        question = row['knowledge']['verification'] or '用「%s」的实际场景验证这条原则是否适用。' % topic
    else:
        question = next((check for term, check in SITE_CHECKS.items() if term in direct),
                        '核对原站中「%s」的入口、操作路径和结果反馈。' % topic)
    return dict(role=role, inspect=question, direct=direct, related=related, missing=hits['missing'])


def shortlist(result, omitted, general):
    skipped = set(string_list(omitted, '任务已有参考', 24, 350))
    task = result['task']
    specific = set(task['terms']) - general
    candidates = []
    for group in QUOTAS:
        for rank, row in enumerate(result['groups'][group]['items']):
            if row['id'] in skipped:
                continue
            guide = reading_guide(group, row)
            direct = set(guide['direct'])
            related = set(guide['related'])
            matched = direct | related
            if specific and not specific.intersection(matched):
                continue
            if not specific and len(task['terms']) > 1 and len(matched) == 1:
                continue
            if not direct and not any(hit['field'].startswith(('案例 · ', '关联收藏')) for hit in row['match']['related']):
                continue
            if len(matched) * 2 < len(task['terms']) and len(direct) < 2:
                continue
            if group == 'sites':
                subject = urlsplit(row['url']).hostname.removeprefix('www.')
            elif group == 'images':
                subject = row['summary'].split(' · ')[0] or row['id']
            else:
                subject = row['title'].casefold()
            candidates.append(dict(id=row['id'], group=group, subject=subject, rank=rank,
                                   direct=direct, related=related, guide=guide))

    selected = []
    covered = set()
    counts = dict.fromkeys(QUOTAS, 0)
    seen = set()
    group_terms = {group: set() for group in QUOTAS}

    def priority(item):
        direct, related = item['direct'], item['related']
        group = item['group']
        return (len(direct - covered) * 4 + len(direct - group_terms[group]) * 2 + len(direct) * 3 + len(related)
                + 3 * (counts[group] == 0) + 2 * len(specific & direct)
                - 3 * counts[group] - 2 * ((group, item['subject']) in seen), -item['rank'])

    def eligible(item):
        group = item['group']
        if counts[group] >= QUOTAS[group]:
            return False
        return group == 'images' or (group, item['subject']) not in seen

    def option(item):
        return dict(id=item['id'], group=item['group'], **item['guide'])

    while len(selected) < MAX_PICKS:
        pick = max(filter(eligible, candidates), key=priority, default=None)
        if not pick:
            break
        selected.append(option(pick))
        counts[pick['group']] += 1
        covered.update(pick['direct'])
        group_terms[pick['group']].update(pick['direct'])
        seen.add((pick['group'], pick['subject']))
        candidates.remove(pick)

    alternatives = []
    for item in sorted(candidates, key=priority, reverse=True):
        group = item['group']
        if not counts[group] or (group != 'images' and (group, item['subject']) in seen):
            continue
        alternatives.append(option(item))
        seen.add((group, item['subject']))
    return dict(items=selected, alternatives=alternatives,
                uncovered=[term for term in task['terms'] if term not in covered])
