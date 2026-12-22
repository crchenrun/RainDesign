import json

from backups import strict_json
from library import MAX_BOOKMARKS, MAX_IMPORT_BYTES, Problem, string_list, text_field, validate_resource


def check_fields(value, allowed, label):
    if not isinstance(value, dict):
        raise Problem(label + ' 必须是对象。')
    if set(value) - allowed:
        raise Problem(label + ' 含当前不支持的字段；为避免丢失，请先核对导出格式。')


def parse_lists(raw_lists):
    if not isinstance(raw_lists, list) or len(raw_lists) > MAX_BOOKMARKS:
        raise Problem('列表定义必须是数组且最多 10000 项。', 413)
    definitions = {}
    for raw in raw_lists:
        check_fields(raw, {'id', 'name', 'parentId', 'type', 'query', 'description', 'icon'}, '列表定义')
        identity = text_field(raw.get('id'), '列表 ID', 300, True)
        if identity != raw['id'] or identity in definitions:
            raise Problem('列表 ID 重复或含首尾空白，无法可靠还原目录。')
        name = text_field(raw.get('name'), '列表名称', 300, True)
        parent = raw.get('parentId')
        if parent is not None and (not isinstance(parent, str) or not parent or len(parent) > 300):
            raise Problem('列表 parentId 无效。')
        kind = raw.get('type', 'manual')
        if kind not in ('manual', 'smart'):
            raise Problem('列表类型不支持。')
        for field in ('query', 'description', 'icon'):
            if raw.get(field) is not None:
                text_field(raw[field], '列表 ' + field, 20000 if field != 'icon' else 300)
        definitions[identity] = dict(raw, name=name, parentId=parent, type=kind)
    paths = {}
    for identity in definitions:
        chain = []
        seen = set()
        current = identity
        while current is not None:
            if current not in definitions:
                raise Problem('列表引用不存在的父目录；未猜测归属，也未导入。')
            if current in seen:
                raise Problem('列表目录出现循环；未导入。')
            seen.add(current)
            chain.append(current)
            if len(chain) > 64:
                raise Problem('书签目录超过 64 层，无法预览。', 413)
            current = definitions[current]['parentId']
        paths[identity] = list(reversed(chain))
    return definitions, paths


def parse_karakeep(content, source):
    document = strict_json(content)
    check_fields(document, {'bookmarks', 'lists'}, 'Karakeep 导出')
    bookmarks = document.get('bookmarks')
    if not isinstance(bookmarks, list):
        raise Problem('请选择 Karakeep 导出的 JSON：必须包含 bookmarks 数组，不接受 RainDesign 备份。')
    if len(bookmarks) > MAX_BOOKMARKS:
        raise Problem('每次最多预览 10000 条原始书签，请分批导出。', 413)
    definitions, paths = parse_lists(document.get('lists', []))
    rows = []
    expanded_bytes = 0
    used_lists = set()
    multiple = 0
    warnings = ['这是兼容导入，不是完整恢复。只接收网址；文字/附件列为不可选。上游导出未包含的星标、原始浏览器来源和资产无法补回。']
    if any(item['type'] == 'smart' for item in definitions.values()):
        warnings.append('智能列表只保留文件中明确给出的归属和查询文本，不执行查询或生成动态成员。')
    for index, raw in enumerate(bookmarks):
        try:
            check_fields(raw, {'id', 'title', 'content', 'tags', 'lists', 'createdAt', 'note', 'archived'}, '书签')
            entry = raw.get('content')
            if not isinstance(entry, dict) or entry.get('type') != 'link':
                raise Problem('当前仅导入网址；文字笔记、附件或空内容不支持，不会转换或丢弃后自动入库。')
            check_fields(entry, {'type', 'url'}, '网址内容')
            memberships = string_list(raw.get('lists', []), '列表归属', MAX_BOOKMARKS, 300)
            if memberships != raw.get('lists', []) or len(set(memberships)) != len(memberships):
                raise Problem('列表归属重复或含首尾空白，请核对源文件。')
            if any(identity not in definitions for identity in memberships):
                raise Problem('书签引用不存在的列表；未自动移入根目录。')
            added = raw.get('createdAt')
            if added is not None and (type(added) not in (int, float) or not 0 <= added <= 253402300799):
                raise Problem('createdAt 必须是有效的 Unix 秒数，不能是布尔值。')
            archived = raw.get('archived', False)
            if not isinstance(archived, bool):
                raise Problem('archived 必须是布尔值。')
            if raw.get('id') is not None:
                text_field(raw['id'], '原书签 ID', 300, True)
            base = dict(title=entry.get('url') if raw.get('title') in (None, '') else raw['title'],
                        url=entry.get('url'), description=raw.get('note') if raw.get('note') is not None else '',
                        tags=raw.get('tags', []), source=source, bookmark_added_at=added)
            validate_resource(base)
            expanded = []
            item_bytes = 0
            for identity in memberships or [None]:
                chain = paths[identity] if identity is not None else []
                external = dict(item_index=index, bookmark_id=raw.get('id'), archived=archived,
                                list_id=identity, list_path_ids=chain,
                                list=definitions[identity] if identity is not None else None)
                row = dict(base, folder_path=[definitions[part]['name'] for part in chain], external=external)
                validate_resource(row)
                row_bytes = len(json.dumps(row, ensure_ascii=False).encode('utf-8'))
                if row_bytes > 90000:
                    raise Problem('此条目的原始来源元数据过大，无法完整备份；未截断。')
                item_bytes += row_bytes
                if expanded_bytes + item_bytes > 2 * MAX_IMPORT_BYTES:
                    raise Problem('目录展开后的内容超过 16 MiB；未预览或导入，请减少单批条目。', 413)
                if len(rows) + len(expanded) >= MAX_BOOKMARKS:
                    raise Problem('按目录展开后超过 10000 条候选；没有截断或导入，请分批导出。', 413)
                expanded.append(row)
            rows.extend(expanded)
            expanded_bytes += item_bytes
            for identity in memberships:
                used_lists.update(paths[identity])
            multiple += len(memberships) > 1
        except (Problem, UnicodeError) as error:
            if isinstance(error, Problem) and error.status == 413:
                raise
            title = raw.get('title') if isinstance(raw, dict) else None
            try:
                title = text_field(title, '标题', 300, True)
                title.encode('utf-8')
            except (Problem, UnicodeError):
                title = '第 %s 条无效书签' % (index + 1)
            rows.append(dict(title=title,
                             url='', tags=[], folder_path=[], description='', bookmark_added_at=None,
                             error=str(error) if isinstance(error, Problem) else '条目含无效 Unicode 字符；未导入。',
                             external=dict(item_index=index)))
        if len(rows) > MAX_BOOKMARKS:
            raise Problem('按目录展开后超过 10000 条候选；没有截断或导入，请分批导出。', 413)
    if multiple:
        warnings.append('%s 条书签属于多个列表，已按每个目录展开为独立候选；同网址仍须逐项确认另存，不会自动合并。' % multiple)
    unused = len(set(definitions) - used_lists)
    if unused:
        warnings.append('%s 个列表没有可导入网址或仅包含不支持的内容；资源库不会创建空目录。原文件请自行保留。' % unused)
    if not bookmarks:
        warnings.append('文件有效，但 bookmarks 为空；没有可导入的条目。')
    return rows, warnings, len(bookmarks)
