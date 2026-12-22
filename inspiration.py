import re
import unicodedata
from functools import lru_cache
from urllib.parse import urlsplit

from library import Problem, text_field


VOCABULARY = {
    'SaaS': 'saas|软件即服务',
    'AI': 'ai|人工智能|智能体|aigc|生成式|大模型|llm|智能助手|ai agent|ai agents',
    '产品官网': '产品官网|产品落地页|官网首页|官网|落地页|着陆页|产品主页|landing page|landing pages',
    '后台': 'b端后台|b端|后台管理系统|管理后台|后台|仪表盘|控制台|工作台|企业端|dashboard|admin|b2b',
    '简洁': '简洁|简约|极简|简练|干净|清爽|minimal|minimalist|clean',
    '高级感': '高级感|高级|精致|质感|高端|premium',
    '深色': '深色系|深色|暗黑|暗色|暗底|黑底|深底|黑色背景|暗夜|dark',
    '浅色': '浅色系|浅色|浅底|白底|亮色|白色背景|light',
    '科技': '科技感|科技风|科技|未来感|未来风|tech|futuristic',
    '渐变': '渐变色|渐变|gradient|gradients',
    '留白': '留白|负空间|whitespace|white space',
    '插画': '插画|插图|手绘|illustration|illustrations',
    '三维': '三维|3d|立体',
    '动效': '动效|动画|动画效果|motion|animation',
    '摄影': '摄影|照片|写真|photo|photography',
    '图标': '图标|icon|icons',
    '字体': '字体|字库|font|fonts',
    '大字': '大字|大标题|超大标题|粗体标题',
    '排版': '排版|版式|typography',
    '配色': '配色|色彩搭配|色卡|色板|palette',
    '卡片': '卡片|卡片式|卡片化|卡片布局|cards',
    '输入框': '输入框|输入面板|input',
    '对话': '聊天|对话|chat',
    '搜索框': '搜索框|搜索栏|搜索条|search bar',
    '侧栏': '侧栏|侧边栏|侧边导航|sidebar',
    '双栏': '双栏|两栏|分栏|两列|左右布局',
    '按钮': '按钮|行动入口|cta|button',
    '居中': '居中|中央|中间|centered',
    '编辑器': '编辑器|编辑界面|editor',
    '网格': '网格|栅格|格子|grid',
    '数据可视化': '数据可视化|数据看板|数据大屏|可视化|图表|图形报表|charts',
    '设计系统': '设计系统|组件库|设计规范|design system',
    '品牌': '品牌|branding|brand',
    '作品集': '作品集|作品列表|作品展示|portfolio',
    '工具页': '工具页|工具入口',
    '工具': '工具|tool|tools',
    '导航': '资源导航|导航站|导航页|导航',
    '文档': '文档门户|文档页|文档|docs',
    '黑白': '黑白|单色|monochrome',
    '多彩': '多彩|彩色|缤纷|colorful',
    '暖色': '暖色调|暖色|暖调|warm',
    '蓝色': '蓝色系|蓝色|蓝|blue',
    '紫色': '紫色系|紫色|紫|purple|violet',
    '黄色': '黄色|黄|yellow',
    '红色': '红色|红|red',
    '绿色': '绿色|绿|green',
    '青色': '青色|青|cyan',
    '粉色': '粉色|粉红色|粉|pink',
    '移动端': '手机|移动端界面|移动端|移动应用|app|mobile',
    '标志': '标志|商标|logo|logos',
    '搜索首页': '搜索首页|搜索页',
}
RELATED = {
    '后台': '表格|表单|统计组件|侧栏|侧边栏|数据可视化|仪表板|折线图|组件库|任务分配',
    '高级感': '极简留白|衬线|黑白|留白|低饱和',
    '简洁': '留白|短标题|细线|分区',
    '科技': '发光|粒子|三维|光晕',
    '数据可视化': '统计组件|折线图|扇形图|图形报表',
    '设计系统': '组件|表单',
    '卡片': '色卡|模块|分区',
}
FILLERS = ('我想找|帮我找|请帮我|想找|找一些|找一组|找些|找|适合做|适合|用于|参考图|设计灵感|设计参考|'
           '灵感|参考|案例|风格|界面设计|网页设计|设计|一些|网站|网页|产品|的|有|带有|和|与|并且|偏|比较|以|为主|'
           '具有|想要|我想要|想看|一种|一款|几个|帮我|推荐|给我|看看|一张|几张|类似|带点|偏向|为主色')
NEGATIVE = '不要|排除|去掉|不含|不想要|避免|不带|不要有|不需要|不包括'
FIELDS = {'style':'风格', 'color':'配色', 'page_type':'页面', 'scene':'场景', 'note':'观察'}


def normalize(value):
    return re.sub(r'([bB])\s+端', r'\1端', unicodedata.normalize('NFKC', value)).casefold()


def expression(term):
    before = r'(?<![a-z0-9])' if term[0].isascii() and term[0].isalnum() else ''
    after = r'(?![a-z0-9])' if term[-1].isascii() and term[-1].isalnum() else ''
    return before + re.escape(term) + after


ALIASES = {alias: name for name, terms in VOCABULARY.items() for alias in terms.split('|')}
SKIP = set(FILLERS.split('|'))
EXCLUDE = set(NEGATIVE.split('|'))
WORDS = sorted(set(ALIASES) | SKIP | EXCLUDE, key=len, reverse=True)
TOKEN = re.compile('|'.join(map(expression, WORDS)) + r'|[\s,。；;、!?！？“”「」]+|(?<!\S)-(?=\S)')


def parse_intent(query, maximum=160):
    query = normalize(text_field(query, '灵感描述', maximum, True))
    query = re.sub(r'(蓝色|紫色|绿色|青色|粉色|黄色|红色|暖色|黑白|多彩)\s*配色', r'\1', query)
    positive, negative = [], []
    excluding = False
    previous_excluded = False
    cursor = 0

    def collect(word):
        nonlocal excluding, previous_excluded
        word = word.strip()
        if not word or word in SKIP:
            return
        if word in EXCLUDE or word == '-':
            excluding = True
            return
        term = ALIASES.get(word, word)
        target = negative if excluding else positive
        if term not in target:
            target.append(term)
        previous_excluded = excluding
        excluding = False

    for match in TOKEN.finditer(query):
        collect(query[cursor:match.start()])
        token = match.group()
        if previous_excluded and token.strip() in ('和', '与', '、'):
            excluding = True
        elif token in ALIASES or token in EXCLUDE or token == '-':
            collect(token)
        elif token.strip():
            previous_excluded = False
        cursor = match.end()
    collect(query[cursor:])
    if excluding:
        raise Problem('请在排除词后写出要避开的内容。')
    if not positive and not negative:
        positive.append(query)
    if len(positive) + len(negative) > 12:
        raise Problem('一次最多检索 12 个条件，请简化描述。')
    if set(positive) & set(negative):
        raise Problem('同一条件不能同时要求和排除。')
    return positive, negative


@lru_cache(maxsize=256)
def pattern(term, related=False):
    aliases = RELATED if related else VOCABULARY
    words = aliases[term].split('|') if term in aliases else [term]
    return re.compile('|'.join(r'手机(?!号)' if word == '手机' and term == '移动端' else expression(word)
                               for word in words))


def evidence(term, fields, related=False):
    matcher = pattern(term, related)
    for field, value in fields:
        hit = matcher.search(value)
        if hit:
            return dict(term=term, field=field, value=hit.group(), related=related)


def rank_images(images, query, strict=False):
    positive, negative = parse_intent(query)
    results = []
    for image in images:
        fields = [(label, normalize(image['labels'].get(key, ''))) for key, label in FIELDS.items()]
        fields.extend(('方向', normalize(name)) for name in image['labels'].get('directions', [])
                      if name != 'B 端后台' or image['status'] == 'confirmed')
        fields.append(('标题', normalize(image['title'])))
        fields.extend(('资源名', normalize(row['title'])) for row in image['resources'])
        host = normalize(urlsplit(image['url']).hostname or '')
        fields.append(('域名', host.removesuffix('.ai')))
        if any(evidence(term, fields) for term in negative):
            continue
        hits, missing = [], []
        for term in positive:
            found = evidence(term, fields)
            if not found and term in RELATED and not strict:
                found = evidence(term, fields, True)
            if found:
                hits.append(found)
            else:
                missing.append(term)
        direct = sum(not hit['related'] for hit in hits)
        full = direct == len(positive)
        component = any(hit['term'] == '后台' and (not hit['related'] or hit['value'] in ('表单', '表格', '统计组件', '折线图', '任务分配'))
                        for hit in hits) and set(missing) <= {'简洁', '高级感'}
        if not full and (strict or (len(hits)*3 < len(positive)*2 and not component)):
            continue
        if '后台' in missing or any(term not in VOCABULARY for term in missing):
            continue
        match = dict(full=full, hits=hits, missing=missing)
        priority = (full, direct*3 + len(hits), image['status']=='confirmed',
                    sum(hit['field'] in ('风格', '配色', '页面', '场景') for hit in hits))
        results.append((priority, dict(image, match=match)))
    results.sort(key=lambda pair: pair[0], reverse=True)
    return [image for _, image in results], dict(terms=positive, excluded=negative, strict=strict)
