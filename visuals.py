import json
import secrets
from contextlib import closing
from urllib.parse import urlsplit

from covers import DEMOS, PUBLIC, ROOT, content_key
from directions import DIRECTIONS
from library import Problem, now, text_field
from inspiration import rank_images


EXAMPLES = json.loads((ROOT / 'visual_examples.json').read_text(encoding='utf-8'))
STUDIES = json.loads((ROOT / 'studies.json').read_text(encoding='utf-8'))
FACETS = ('style', 'color', 'page_type', 'scene')
COLORS = ['黑白', '暖色', '红色', '粉色', '黄色', '绿色', '青色', '蓝色', '紫色', '多彩']


def image_key(covers, identity):
    if identity in PUBLIC:
        return content_key(identity, covers.read(identity))
    return identity


def studies(covers):
    references = {}
    for study in STUDIES:
        for step in study['steps']:
            for identity, title, note in step['refs']:
                if identity in references:
                    continue
                example = EXAMPLES[identity]
                key = identity + ':' + example['digest']
                try:
                    covers.read_checked(identity, key)
                    available = True
                except (OSError, Problem):
                    available = False
                references[identity] = dict(title=example['title'], kind='demo' if identity in DEMOS else 'site',
                                            key=key if available else None, observation=example['note'])
    return dict(studies=STUDIES, references=references)


def labels_for(data):
    if not isinstance(data, dict):
        raise Problem('请提供视觉标注。')
    labels = {field: text_field(data.get(field), '视觉分类', 32, True) for field in FACETS}
    if labels['color'] not in COLORS or any(not value.isprintable() for value in labels.values()):
        raise Problem('请选择配色，分类只允许单行文字。')
    labels['note'] = text_field(data.get('note', ''), '设计观察', 500)
    if 'directions' in data:
        choices = data['directions']
        if (not isinstance(choices, list) or len(choices) > len(DIRECTIONS)
                or any(name not in DIRECTIONS.values() for name in choices) or len(set(choices)) != len(choices)):
            raise Problem('请选择有效且不重复的参考方向。')
        labels['directions'] = choices
    return labels


def update_labels(covers, data):
    identity = text_field(data.get('id'), '图片 ID', 253, True)
    previous = text_field(data.get('revision'), '标注版本', 64)
    reset = data.get('reset', False)
    if not isinstance(reset, bool):
        raise Problem('恢复选项无效。')
    labels = None if reset else labels_for(data.get('labels'))
    if identity not in PUBLIC and (not covers.path.exists() or not identity):
        raise Problem('原图已变化，请刷新。', 409)
    with closing(covers.connect()) as connection, connection:
        connection.execute('BEGIN IMMEDIATE')
        if identity not in PUBLIC and not connection.execute('SELECT 1 FROM covers WHERE id=?', (identity,)).fetchone():
            raise Problem('原图已变化，请刷新。', 409)
        key = image_key(covers, identity)
        if key != data.get('image_key'):
            raise Problem('图片已更换，请刷新后再标注。', 409)
        connection.execute('CREATE TABLE IF NOT EXISTS visual_labels (image_key TEXT PRIMARY KEY, '
                           'revision TEXT NOT NULL, labels TEXT, updated_at TEXT NOT NULL)')
        current = connection.execute('SELECT revision FROM visual_labels WHERE image_key=?', (key,)).fetchone()
        if (current[0] if current else '') != previous:
            raise Problem('另一窗口已修改标注。请先复制要保留的内容，再刷新核对。', 409)
        revision, timestamp = secrets.token_hex(16), now()
        connection.execute('INSERT OR REPLACE INTO visual_labels VALUES (?,?,?,?)',
                           (key, revision, json.dumps(labels, ensure_ascii=False), timestamp))
        return dict(revision=revision, labels=labels, updated_at=timestamp)


def saved_labels(covers):
    if not covers.path.exists():
        return {}
    with closing(covers.connect()) as connection:
        if not connection.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='visual_labels'").fetchone():
            return {}
        return {key: (revision, json.loads(labels), timestamp) for key, revision, labels, timestamp in
                connection.execute('SELECT image_key, revision, labels, updated_at FROM visual_labels')}


def gallery(covers, library, filters, private=False):
    direction = filters.get('direction')
    if direction and direction not in DIRECTIONS:
        raise Problem('参考方向无效。')
    index = covers.index()
    annotations = saved_labels(covers)
    resources = {}
    for row in library.all():
        url = row['url']
        resources.setdefault(url, []).append(dict(id=row['id'], title=row['title']))
    results = []
    terms = filters.get('q', '').lower().split()

    def append(identity, url, kind, saved_at=None):
        links = resources.get(url, [])
        if kind == 'site':
            links = links + resources.get(url.rstrip('/'), [])
        if not private and not links:
            return
        try:
            key = image_key(covers, identity)
        except Problem:
            return
        example = EXAMPLES.get(identity)
        suggestion = None
        if example and key == identity + ':' + example['digest']:
            suggestion = {name: example[name] for name in (*FACETS, 'note', 'directions') if name in example}
        revision, confirmed, updated_at = annotations.get(key, ('', None, None))
        status = 'confirmed' if confirmed else 'suggested' if suggestion else 'unlabeled'
        labels = confirmed or suggestion or {}
        directions = labels.get('directions', [])
        if direction and DIRECTIONS[direction] not in directions:
            return
        if any(filters.get(field) and filters[field] != value for field, value in
               [('kind', kind), ('status', status)] + [(name, labels.get(name)) for name in FACETS]):
            return
        title = example['title'] if example else links[0]['title'] if links else urlsplit(url).hostname
        search = ' '.join([title, url, *(link['title'] for link in links),
                           *(labels.get(field, '') for field in (*FACETS, 'note')), *directions]).lower()
        if any(term not in search for term in terms):
            return
        item = dict(id=identity, url=url, title=title, kind=kind, saved_at=saved_at, status=status,
                    labels=labels, updated_at=updated_at, resources=links)
        if private:
            item.update(revision=revision, image_key=key, suggestion=suggestion)
        results.append(item)

    for url, identity in sorted(index['manual'].items(),
                                key=lambda pair: index['details'].get(pair[1], {}).get('saved_at', ''), reverse=True):
        details = index['details'].get(identity, {})
        append(identity, url, details.get('kind', 'manual'), details.get('saved_at'))
    sites = set(index['sites'].values())
    demos = set(index['demos'].values())
    for host in dict.fromkeys([*EXAMPLES, *PUBLIC]):
        if host in demos:
            append(host, DEMOS[host], 'demo')
        elif host in sites:
            append(host, 'https://' + host + '/', 'site')
    response = dict(schema_version=1, visibility='local-private', colors=COLORS, directions=DIRECTIONS)
    if filters.get('intent'):
        results, response['search'] = rank_images(results, filters['intent'], filters.get('strict') == '1')
    return dict(response, total=len(results), images=results)
