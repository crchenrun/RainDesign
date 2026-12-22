import re
from urllib.parse import urlsplit


RULES = [
    ('AI 创作', r'生图|文生图|图生图|生成式设计|智能设计|AI\s*(?:绘画|画图|作图|绘图|设计|视频)|绘画提示词|aigc|midjourney|stable diffusion|comfyui|ai design|image generator|text.to.image|flux\.1'),
    ('模板与样机', r'样机|样板文件|设计模板|简历模板|海报模板|网页模板|ui kits?|mock[\s-]?ups?|(?:website|page|design|figma|sketch|webflow|framer|ppt|presentation) templates?'),
    ('图标插画', r'图标|插画|插图|矢量|表情包|iconfont|icons?|illustrations?|pictograms?|svg'),
    ('设计系统', r'设计系统|设计规范|组件库|设计令牌|design systems?|material design|ant design|tailwind|component librar(?:y|ies)|style guides?|design tokens?'),
    ('字体排版', r'字体|字库|字形|字效|排版|书法|typography|typefaces?|fonts?|lettering'),
    ('体验研究', r'用户研究|用研|体验研究|用户体验|用户访谈|可用性|信息架构|无障碍|用户调研|用户旅程|ux (?:research|writing|testing)|usability|accessibility|user (?:research|experience|interviews?|journey)|ux'),
    ('动效交互', r'动效|动画|交互|微动效|motion|animat(?:e|ions?|ed)|micro[\s-]?interactions?|interaction design|lottie|rive|gsap|after effects'),
    ('色彩搭配', r'配色|色卡|色板|色彩|渐变|颜色|palettes?|colors?|colours?|gradients?'),
    ('三维与渲染', r'渲染|建模|三维|材质|贴图|blender|cinema 4d|c4d|3d|three\.js|webgl|spline'),
    ('品牌平面', r'海报|平面设计|品牌|包装设计|标志设计|商标|画册|印刷|logos?|brand(?:ing)?|posters?|graphic design|packaging'),
    ('摄影图库', r'图库|摄影|照片|图片素材|壁纸|photos?|photography|stock images?|wallpapers?'),
    ('界面与网页', r'界面|网页|网站设计|移动端设计|落地页|后台设计|小程序设计|web design|landing pages?|dashboards?|app design|wireframes?|ui'),
    ('设计工具', r'设计工具|设计软件|设计插件|原型|抠图|修图|figma|sketch|photoshop|adobe illustrator|canva|framer|webflow|prototyp(?:es?|ing)'),
    ('灵感与作品', r'灵感|作品集|作品展示|创意|portfolios?|inspiration|inspo|dribbble|behance|awwwards|花瓣|站酷'),
]
PATTERNS = [(topic, re.compile(r'(?<![a-z0-9])(?:' + pattern + r')(?![a-z0-9])', re.I))
            for topic, pattern in RULES]
DOMAINS = {
    '设计系统': 'material.io m3.material.io ant.design element-plus.org tailwindcss.com designsystems.com mui.com getbootstrap.com',
    '字体排版': 'fonts.google.com fonts.adobe.com dafont.com myfonts.com ziti163.com fontke.com qiuziti.com fontspace.com',
    '图标插画': 'iconfont.cn flaticon.com iconfinder.com icons8.com iconpark.oceanengine.com undraw.co svgrepo.com',
    '动效交互': 'motion.dev lottiefiles.com rive.app gsap.com uimovement.com lookae.com',
    '色彩搭配': 'coolors.co colorhunt.co color.adobe.com uigradients.com materialpalette.com pantone.com webgradients.com colordrop.io',
    '三维与渲染': 'blender.org spline.design threejs.org sketchfab.com',
    '体验研究': 'nngroup.com baymard.com uxdesign.cc uxplanet.org uxmovement.com uxmatters.com uxbooth.com interaction-design.org',
    '品牌平面': 'logopond.com logomoose.com',
    '摄影图库': 'pexels.com unsplash.com shutterstock.com pixabay.com flickr.com 500px.com gratisography.com istockphoto.com',
    'AI 创作': 'midjourney.com ideogram.ai leonardo.ai liblib.art',
    '界面与网页': 'mobbin.com land-book.com lapa.ninja godly.website pttrns.com siteinspire.com csswinner.com collectui.com calltoidea.com pageflows.com',
    '设计工具': 'figma.com sketch.com canva.com framer.com webflow.com modao.cc lanhuapp.com photopea.com tinypng.com remove.bg mockplus.cn axure.com gaoding.com chuangkit.com mastergo.com js.design uxpin.com',
    '灵感与作品': 'awwwards.com dribbble.com behance.net huaban.com pinterest.com zcool.com.cn ui.cn artstation.com abduzeedo.com itsnicethat.com topys.cn seeseed.com',
    '模板与样机': 'pixeden.com mockupworld.co ui8.net sketchappsources.com sketchrepo.com sketchsheets.com',
}
SITES = {domain: topic for topic, domains in DOMAINS.items() for domain in domains.split()}
GENERAL = re.compile(r'设计|灵感|素材|视觉|(?<![a-z0-9])(?:design(?:ers?)?|inspo|ui|ux)(?![a-z0-9])', re.I)
UNRELATED = re.compile(r'数据库设计|系统架构设计|程序设计|算法设计|网页爬虫|移动端开发|\b(?:database design|3d print(?:ing|er)?|(?:stock|investment|financial) portfolio)\b', re.I)
BROAD = {'ui', 'ux', '灵感', '创意', 'inspiration', 'inspo', 'figma', 'sketch', 'dribbble', 'behance', '站酷', '花瓣'}


def matches(value):
    return [(topic, match.group()) for topic, pattern in PATTERNS if (match := pattern.search(value))]


def classify(row):
    domain = (urlsplit(row['url']).hostname or '').lower().removeprefix('www.')
    title = UNRELATED.sub(' ', row['title'])
    fields = [('标题', title), ('标签', ' '.join(row['tags']))]
    hint = None
    ambiguous = ''
    for field, value in fields:
        found = matches(value)
        specific = [pair for pair in found if pair[1].lower() not in BROAD]
        if specific:
            topic, term = specific[0]
            return topic, field + ' · ' + term, '', 'direct'
        if len(found) == 1:
            topic, term = found[0]
            if not hint:
                hint = (topic, field + ' · ' + term)
        elif found:
            ambiguous = field + '含多个方向'
    if hint:
        return hint[0], hint[1], '', 'direct'
    if domain in SITES:
        return SITES[domain], '域名 · ' + domain, '', 'direct'
    if ambiguous:
        return '', '', ambiguous, 'mixed'
    for folder in reversed(row['folder_path']):
        found = matches(UNRELATED.sub(' ', folder))
        if len(found) > 1:
            return '', '', '目录含多个方向', 'mixed'
        if found:
            topic, term = found[0]
            return topic, '目录 · ' + term + '（推测）', '', 'folder'
    for field, value in fields + [('域名', domain), ('目录', ' '.join(reversed(row['folder_path'])))]:
        match = GENERAL.search(UNRELATED.sub(' ', value))
        if match:
            return '', '', field + ' · ' + match.group(), 'general'
    return '', '', '', 'none'


def suggest(row):
    return classify(row)[:2]
