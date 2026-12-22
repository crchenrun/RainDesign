import hashlib
import json
import secrets
import sqlite3
from contextlib import closing
from pathlib import Path
from urllib.parse import quote

from case_library import BUILTIN_FACETS, CaseImages, builtin_reference, documents, normalized
from covers import PUBLIC
from library import Problem, now, text_field
from visuals import EXAMPLES, STUDIES, image_key


FIELDS = {
    'title': ('知识标题', 100), 'scene': ('适用场景', 80), 'principle': ('设计原则', 1200),
    'interaction': ('交互细节', 1200), 'mistakes': ('常见错误', 1200), 'verification': ('验证方法', 1200),
}
STATES = ('candidate', 'confirmed', 'review')


def content(body):
    fields = {key: text_field(body.get(key), name, limit, key in ('title', 'scene', 'principle'))
              for key, (name, limit) in FIELDS.items()}
    tags = body.get('tags')
    if not isinstance(tags, list) or len(tags) > 10:
        raise Problem('每张知识卡最多 10 个标签。')
    fields['tags'] = list(dict.fromkeys(text_field(tag, '标签', 32, True) for tag in tags))
    return fields


def fingerprint(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True).encode()).hexdigest()


class Sources:
    def __init__(self, server):
        self.images = CaseImages(server.covers)
        self.docs = {'builtin:' + doc['id']: doc for doc in STUDIES}
        for kind, store, table in [('personal', server.my_studies, 'studies'), ('board', server.boards, 'boards')]:
            for doc in documents(store.path, 'SELECT document FROM ' + table + ' ORDER BY id'):
                self.docs[kind + ':' + doc['id']] = doc
        self.cache = {}

    def list(self, selected):
        choices = {key: doc.get('name') or doc.get('title') for key, doc in self.docs.items()}
        choices['gallery'] = '灵感画廊 · 全部原图'
        if selected == 'gallery':
            options = []
            for identity in [*sorted(self.images.manual), *PUBLIC]:
                try:
                    key = image_key(self.images.covers, identity)
                except (Problem, OSError):
                    continue
                options.extend(self.options('gallery:' + key).values())
            return dict(choices=choices, options=options)
        if selected.startswith('gallery:') and self.options(selected):
            choices[selected] = '灵感画廊 · 当前图片'
        return dict(choices=choices, options=list(self.options(selected).values()))

    def options(self, source):
        if source not in self.cache:
            self.cache[source] = {}
            for option in self.references(source):
                stamp = option['stamp'] = fingerprint(option)
                self.cache[source][stamp] = option
        return self.cache[source]

    def references(self, source):
        if source.startswith('gallery:'):
            key = source[len('gallery:'):]
            image = self.images.resolve(key)
            if image:
                labels = self.images.facets(image)
                fallback = image['id'] if image['id'] in PUBLIC else '画廊参考图 · ' + key[:6]
                title = EXAMPLES.get(image['id'], {}).get('title', fallback)
                yield dict(source=source, title=title, href='/gallery?image=' + quote(key, safe=''), step=0, step_title='',
                           key=key, image_title=title, caption='', note=labels.get('note', ''),
                           scene=labels.get('scene', ''), advice='', check='')
            return
        doc = self.docs.get(source)
        if not doc:
            return
        kind = source.split(':')[0]
        board, builtin = kind == 'board', kind == 'builtin'
        href = ('/boards?id=' if board else '/studies?id=') + quote(doc['id'], safe='')
        groups = [dict(refs=doc['items'])] if board else doc['steps']
        for number, step in enumerate(groups, 1):
            for item in step['refs']:
                ref = builtin_reference(item) if builtin else item
                image = self.images.resolve(ref['key'])
                if not image:
                    continue
                scene = BUILTIN_FACETS[doc['id']][0] if builtin else self.images.facets(image).get('scene', '')
                yield dict(source=source, title=doc['name'] if board else doc['title'],
                           version=doc.get('revision', ''), step=0 if board else number,
                           step_title=step.get('title', ''), href=href if board else href + '&step=' + str(number),
                           key=ref['key'], image_title=ref['title'], caption=ref.get('caption', ''),
                           note=ref.get('note', ''), scene=scene, advice=step.get('advice', ''),
                           check=doc.get('check', ''), context=fingerprint(step) if builtin else '')

    def current(self, evidence):
        return self.options(evidence['source']).get(evidence['stamp'])

    def status(self, card):
        evidence = card['evidence']
        if not self.images.resolve(evidence['key']):
            return '原图已移除或替换'
        if self.current(evidence) != evidence:
            return '来源已修改或删除'
        return ''


def project(card):
    evidence = card['evidence']
    result = {key: card[key] for key in (*FIELDS, 'tags', 'id', 'revision', 'updated', 'confirmed_at')}
    result['reference'] = {key: evidence[key] for key in ('source', 'step', 'key', 'stamp')}
    result['href'] = '/knowledge?id=' + card['id']
    return result


class Knowledge:
    def __init__(self, database):
        path = Path(database)
        self.path = path.with_name(path.stem + '-knowledge.sqlite3')

    def search(self, server, filters, private=False):
        state = filters.get('state', '') if private else 'confirmed'
        if state and state not in STATES:
            raise Problem('知识卡状态无效。')
        terms = normalized(text_field(filters.get('q', ''), '检索词', 160)).split()
        counts = dict.fromkeys(STATES, 0)
        scenes, tags, cards = set(), set(), []
        sources = None
        for card in documents(self.path, 'SELECT document FROM cards ORDER BY updated DESC, id'):
            if not private and not card['confirmed_at']:
                continue
            if sources is None:
                sources = Sources(server)
            reason = sources.status(card)
            status = 'review' if reason else 'confirmed' if card['confirmed_at'] else 'candidate'
            if not private and status != 'confirmed':
                continue
            scenes.add(card['scene'])
            tags.update(card['tags'])
            if filters.get('scene') and filters['scene'] != card['scene']:
                continue
            if filters.get('tag') and filters['tag'] not in card['tags']:
                continue
            if filters.get('id') and filters['id'] != card['id']:
                continue
            parts = [card[key] for key in FIELDS] + card['tags']
            if private:
                parts.extend(card['evidence'][key] for key in ('title', 'step_title', 'image_title', 'caption'))
            text = normalized('\n'.join(parts))
            if not all(term in text for term in terms):
                continue
            counts[status] += 1
            if state and status != state:
                continue
            if private:
                cards.append(dict(card, state=status, reason=reason, available=bool(sources.images.resolve(card['evidence']['key']))))
            else:
                cards.append(project(card))
        result = dict(schema_version=1, visibility='local-private', total=len(cards), cards=cards)
        if private:
            result.update(counts=counts, scenes=sorted(scenes), tags=sorted(tags))
        else:
            result.update(scope='confirmed-current')
        return result

    def save(self, server, body):
        action = body.get('action')
        if action not in ('create', 'edit', 'confirm', 'withdraw', 'delete'):
            raise Problem('请选择知识卡操作。')
        if self.path.is_symlink():
            raise Problem('不能通过符号链接访问知识卡。')
        identity = secrets.token_hex(16) if action == 'create' else text_field(body.get('id'), '卡片编号', 32, True)
        fields = content(body) if action in ('create', 'edit') else {}
        if action != 'create' and not self.path.exists():
            raise Problem('这张知识卡已不存在。', 404)
        if fields:
            source = text_field(body.get('source'), '来源', 340, True)
            stamp = text_field(body.get('stamp'), '依据版本', 64, True)
            evidence = Sources(server).options(source).get(stamp)
            if not evidence:
                raise Problem('所选依据已变化，请重新选择参考图。', 409)
        with closing(sqlite3.connect(str(self.path))) as connection, connection:
            connection.execute('CREATE TABLE IF NOT EXISTS cards (id TEXT PRIMARY KEY, updated TEXT, document TEXT NOT NULL)')
            connection.execute('BEGIN IMMEDIATE')
            card = dict(id=identity)
            if action != 'create':
                row = connection.execute('SELECT document FROM cards WHERE id=?', (identity,)).fetchone()
                if not row:
                    raise Problem('这张知识卡已不存在。', 404)
                card = json.loads(row[0])
                if body.get('revision') != card['revision']:
                    raise Problem('其他窗口已更新这张卡。请复制需要保留的内容，再刷新核对。', 409)
            if action == 'delete':
                if body.get('remove') is not True:
                    raise Problem('请先确认删除知识卡。')
                connection.execute('DELETE FROM cards WHERE id=?', (identity,))
                return dict(deleted=True)
            if fields:
                card.update(fields, evidence=evidence)
            if action == 'confirm':
                if body.get('reviewed') is not True:
                    raise Problem('请先核对来源和知识卡内容。')
                if Sources(server).status(card):
                    raise Problem('原始依据已变化，请重新选择并保存候选。', 409)
            card.update(revision=secrets.token_hex(16), updated=now(),
                        confirmed_at=now() if action == 'confirm' else None)
            try:
                document = json.dumps(card, ensure_ascii=False)
                document.encode('utf-8')
            except UnicodeError:
                raise Problem('知识卡包含无效字符，请检查文字。')
            connection.execute('INSERT OR REPLACE INTO cards VALUES (?,?,?)', (identity, card['updated'], document))
            return dict(id=identity, revision=card['revision'])
