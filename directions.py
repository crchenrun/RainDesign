import re
from urllib.parse import urlsplit


DIRECTIONS = {'dashboard': 'B 端后台', 'ai': 'AI 产品', 'saas': 'SaaS 官网', 'mobile': '移动端界面', 'system': '设计系统'}
TERMS = {
    'dashboard': r'b\s*端|后台|管理系统|控制台|仪表盘|数据看板|dashboard[s]?|admin panel|admin template',
    'ai': r'ai|aigc|人工智能|智能体|大模型|智能助手|生成式|文生图|生图|chatgpt|midjourney|llm|comfyui|stable diffusion',
    'saas': r'saas|软件即服务|企业服务官网|云服务官网',
    'mobile': r'移动端|移动应用|手机界面|手机应用|小程序|app\s*(?:界面|设计|ui|design)|ios|android|mobile (?:ui|app|design)',
    'system': r'设计系统|设计规范|组件库|设计令牌|design systems?|design tokens?|component library|ant design|material design',
}
PATTERNS = {key: re.compile(r'(?<![a-z0-9])(?:' + terms + r')(?![a-z0-9])', re.I) for key, terms in TERMS.items()}
DOMAINS = {
    'dashboard': 'pro.ant.design tableau.com fanruan.com adminlte.io',
    'ai': 'midjourney.com chatgpt.com claude.ai deepseek.com doubao.com pixso.cn',
    'saas': 'slack.com dropbox.com trello.com airtable.com feishu.cn teambition.com atlassian.com salesforce.com '
            'framer.com webflow.com notion.so notion.com processon.com pixso.cn jianguoyun.com',
    'mobile': 'pttrns.com weui.io mobile.ant.design pageflows.com mobbin.com',
    'system': 'ant.design element-plus.org m3.material.io material.io mui.com ui.shadcn.com atlassian.design '
              'arco.design semi.design weui.io mobile.ant.design designsystems.com polaris.shopify.com',
}


def candidate_directions(card):
    host = urlsplit(card['url']).hostname.removeprefix('www.')
    fields = [('标题', card['title']), ('标签', ' '.join(card['tags'])), ('目录', ' '.join(card['folder_path']))]
    reasons = {}
    for key, pattern in PATTERNS.items():
        for field, value in fields:
            if field == '目录' and host in DOMAINS[key].split():
                reasons[key] = '域名 · ' + host
                break
            match = pattern.search(value)
            if match:
                reasons[key] = field + ' · ' + match.group()
                break
    return reasons
