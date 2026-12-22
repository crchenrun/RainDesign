import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Button } from '@/components/base/buttons/button';
import { Review, guideLabel, type Decision } from './review';
import { SearchField } from '@/components/base/search-field/search-field';
import { Select, SelectItem } from '@/components/base/select/select';
import { DirectionProvider } from '@/components/foundations/direction/direction';
import { RiRefreshLine, RiDownloadLine } from '@remixicon/react';
import { Issue } from './issue';

const sections = { pending: '待审核', selected: '已入选', skipped: '已跳过', issue: '本期编排', sources: '信息源' };
type View = keyof typeof sections | 'sample' | 'preview';
type Feed = {
  source: string; name: string; focus: string; url: string; enabled: number;
  group?: string; site?: string; limit?: number;
  checked: string; error: string; added: number; duplicates: number; skipped: number;
};
type PickRow = Decision & {
  id: number; revision: number; title: string; url: string; published: string; found: string;
  sources: string[]; state: 'pending' | 'selected' | 'skipped'; featured?: number;
};
type Shelf = { items: PickRow[]; feeds: Feed[]; counts: Record<string, number>; topics: string[]; purposes?: string[] };
type Draft = {
  format: 'raindesign-editorial-v1'; visibility: 'local-draft'; exported_at: string;
  items: Pick<PickRow, 'title' | 'url' | 'topic' | 'note' | 'published' | 'sources' | 'purpose' | 'suggested'>[];
};
type Result = { added: number; duplicates: number; skipped: number; unchanged: boolean };
type Candidate = { title: string; url: string; published: string; state: PickRow['state'] | null };
type Reading = { source: string; items: Candidate[] };
const prompts: Record<string, string> = {
  '视觉灵感': '找出一个值得借鉴的细节，试着把它用到自己的版面。',
  '产品与交互': '对比更新前后的操作，哪一步更省心了？',
  '设计 Skills': '这里跟踪 GitHub 提交。核对改动和 SKILL.md 后再决定是否推荐。',
  '独立产品': '先看发布页或讨论帖，再去产品官网核对实际体验。',
  '研究与开发': '找一条可以在项目里验证的设计原则。'
};

function sourceKind(source: string) {
  if (source === 'showhn') return '讨论帖';
  if (source === 'producthunt') return '发布页';
  if (['kubai', 'emil', 'frontend'].includes(source)) return '仓库提交';
  if (['figma', 'linear'].includes(source)) return '产品更新';
  return '文章';
}

function currentView(): View {
  const name = location.hash.slice(1);
  return Object.hasOwn(sections, name) || name === 'preview' || name === 'sample' ? name as View : 'pending';
}

function stamp(value: string) {
  return new Date(value).toLocaleString('zh-CN', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function message(error: unknown) {
  return error instanceof Error ? error.message : '本机请求失败，请刷新后重试。';
}

let token = '';
async function request<Type>(path: string, body?: object): Promise<Type> {
  if (!token) {
    const session = await fetch('/api/session');
    if (!session.ok) throw Error('无法读取本机会话。');
    token = (await session.json()).token;
  }
  const response = await fetch('/api/editorial' + path, {
    headers: { 'X-RainDesign-Token': token, 'Content-Type': 'application/json' },
    method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || '请检查本机服务。');
  return data;
}


function Editorial() {
  const [view, setView] = useState(currentView);
  const [shelf, setShelf] = useState<Shelf>({ feeds: [], items: [], topics: [], counts: {} });
  const [source, filter] = useState('');
  const [query, search] = useState('');
  const [offset, page] = useState(0);
  const [reload, refresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editing, edit] = useState<number | null>(null);
  const [notice, notify] = useState('');
  const [error, fail] = useState('');
  const [draft, preview] = useState<Draft | null>(null);
  const [group, setGroup] = useState('');
  const [reading, setReading] = useState<Reading | null>(null);
  const [sampling, setSampling] = useState('');
  const pendingSource = useRef('');
  const dirty = useRef(false);
  const toolbar = useRef<HTMLDivElement>(null);
  const sources = view === 'sources';
  const composing = view === 'issue' || view === 'preview' || view === 'sample';
  const total = shelf.counts[view] || 0;
  const enabled = shelf.feeds.filter(feed => feed.enabled);
  const groups = [...new Set(shelf.feeds.map(feed => feed.group || '订阅来源'))];
  const selectedFeeds = sources && group ? enabled.filter(feed => feed.group === group) :
    view === 'pending' && source ? enabled.filter(feed => feed.source === source) : enabled;
  const locked = busy || loading || !!sampling;

  useEffect(() => {
    function navigate() {
      if (currentView() === view) return;
      if (dirty.current && !window.confirm('还有未保存的修改。要放弃修改并离开吗？')) {
        history.replaceState(null, '', '#' + view);
        return;
      }
      setView(currentView());
      edit(null);
      preview(null);
      page(0);
      search('');
      filter(currentView() === 'pending' ? pendingSource.current : '');
      pendingSource.current = '';
      setGroup('');
      setReading(null);
      notify('');
      fail('');
    }
    function focus(event: KeyboardEvent) {
      if (event.key === '/' && !event.metaKey && !event.ctrlKey && !(event.target instanceof HTMLInputElement)) {
        const input = toolbar.current?.querySelector('input');
        if (input) {
          event.preventDefault();
          input.focus();
        }
      }
    }
    window.addEventListener('hashchange', navigate);
    window.addEventListener('keydown', focus);
    return () => {
      window.removeEventListener('hashchange', navigate);
      window.removeEventListener('keydown', focus);
    };
  }, [view]);

  useEffect(() => {
    if (composing) return;
    let current = true;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ source, state: view === 'sources' ? 'pending' : view, offset: String(offset), q: query });
        const result = await request<Shelf>('?' + params);
        if (!current) return;
        if (offset && !result.items.length) page(Math.max(0, offset - 30));
        setShelf(result);
      } catch (reason) {
        if (current) {
          setShelf(previous => ({ ...previous, items: [], counts: {} }));
          fail(message(reason));
        }
      } finally {
        if (current) setLoading(false);
      }
    }, query ? 180 : 0);
    return () => { current = false; clearTimeout(timer); };
  }, [view, offset, query, source, reload, composing]);

  async function change(work: () => Promise<string>) {
    if (locked) return;
    setBusy(true);
    fail('');
    notify('');
    try {
      notify(await work());
      edit(null);
      preview(null);
      refresh(count => count + 1);
    } catch (reason) {
      fail(message(reason));
      if (editing === null) refresh(count => count + 1);
    } finally {
      setBusy(false);
    }
  }

  function check(feeds: Feed[]) {
    if (feeds.length > 1 && !window.confirm('检查 ' + feeds.length + ' 个来源并将新内容批量加入待审核？\n' +
      feeds.map(feed => feed.name).join('、') + '\n仅想浏览时，请取消并点单个来源的「试读」。')) return;
    setReading(null);
    change(async () => {
      let added = 0, duplicates = 0, skipped = 0;
      const failures: string[] = [];
      for (const feed of feeds) {
        notify('正在检查 ' + feed.name + '…');
        try {
          const result = await request<Result>('', { action: 'check', source: feed.source });
          added += result.added;
          duplicates += result.duplicates;
          skipped += result.skipped;
        } catch (reason) {
          failures.push(feed.name + ' · ' + message(reason));
        }
      }
      if (failures.length) fail(failures.join(' / '));
      return '检查完成，新增 ' + added + ' 条，重复 ' + duplicates + ' 条，忽略无效项 ' + skipped + ' 条。';
    });
  }

  async function readSource(feed: Feed) {
    fail('');
    notify('');
    setReading(null);
    if (reading?.source === feed.source) return;
    setSampling(feed.source);
    try {
      const result = await request<{items: Candidate[]}>('', { action: 'preview', source: feed.source });
      if (currentView() === 'sources') setReading({ source: feed.source, items: result.items });
    } catch (reason) {
      if (currentView() === 'sources') fail(feed.name + ' · ' + message(reason));
    } finally {
      setSampling('');
    }
  }

  function keep(source: string, item: Candidate) {
    change(async () => {
      const result = await request<{added: number; state: PickRow['state']}>('', { action: 'keep', source, url: item.url });
      setReading(previous => previous && { ...previous, items: previous.items.map(row =>
        row.url === item.url ? { ...row, state: result.state } : row) });
      return result.added ? '已加入待审核，尚未入选。' : '已在「' + sections[result.state] + '」，保留原审核状态。';
    });
  }

  function review(row: PickRow, state: PickRow['state'], decision: Decision = { topic: row.topic, note: row.note }) {
    if (row.featured && !window.confirm('这次修改会从首页和往期撤回关联的 ' + row.featured + ' 期本机精选。继续吗？')) return;
    change(async () => {
      const result = await request<{ withdrawn?: number }>('', { action: 'review', id: row.id, revision: row.revision, state, ...decision });
      return '已保存至「' + sections[state] + '」。' + (result.withdrawn ? '关联的 ' + result.withdrawn + ' 期本机精选已撤回，请重新核对。' : '');
    });
  }

  async function openDraft() {
    setBusy(true);
    fail('');
    try {
      const result = await request<Draft>('/draft');
      if (currentView() === 'selected') preview(result);
    } catch (reason) {
      fail(message(reason));
    } finally {
      setBusy(false);
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' }));
    const file = document.createElement('a');
    file.href = url;
    file.download = 'RainDesign-日刊草稿.json';
    file.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  const tabs = <nav className="tabs text-body-2-medium" aria-label="日刊选稿">
      {Object.entries(sections).map(([key, label]) =>
        <a key={key} href={'#' + key} aria-current={key === (composing ? 'issue' : view) ? 'page' : undefined}
          onClick={() => { if (key === view) preview(null); }}>
          {label}{!composing && shelf.counts[key] ? <span> {shelf.counts[key]}</span> : null}
        </a>)}
    </nav>;
  if (composing) return <>{tabs}<Issue key={view} mode={view} request={request} dirty={dirty}/></>;
  return <>
    {tabs}
    <div className="intro py-6">
      <div className="grid gap-1">
        <h1 className="text-title-1-semibold">{draft ? '日刊草稿' : sources ? '设计信息源' : '日刊选稿'}</h1>
        <p className="text-body-2-regular text-text-secondary">
          {draft ? '包含全部入选内容，与筛选无关。导出前请复核原文与推荐语。' :
            sources ? (shelf.feeds[0]?.group ? '试读只看最近 10 条。挑一条加入待审核，或启用来源后批量检查。' :
              '手动检查已启用的订阅，暂停来源会保留已有候选。') :
            '选好文章，写下值得借鉴的设计。编排并预览后，可单独确认加入本机精选。'}
        </p>
      </div>
      {draft ? <div className="flex gap-2">
        <Button size="small" variant="secondary" onClick={() => preview(null)}>返回选稿</Button>
        <Button size="small" disabled={!draft.items.length} leadingIcon={RiDownloadLine} onClick={download}>导出 JSON</Button>
      </div> : view === 'selected' ?
        <div className="flex gap-2 items-center">
          <Button size="small" variant="secondary" disabled={locked || editing !== null} onClick={openDraft}>预览全部入选</Button>
          <Button size="small" disabled={locked || editing !== null} onClick={() => { location.hash = 'issue'; }}>编排本期</Button>
        </div> :
        (sources || view === 'pending') &&
        <Button id="check-all" size="small" disabled={locked || !selectedFeeds.length || editing !== null} leadingIcon={RiRefreshLine}
          onClick={() => check(selectedFeeds)}>{sources && group ? '检查本组' : '检查更新'} · {selectedFeeds.length} 个源</Button>}
    </div>
    <div className="message text-body-2-regular text-text-secondary pb-3" role="status">{notice}</div>
    {error && <div className="message text-body-2-medium text-text-error-primary pb-3" role="alert">{error}
      {editing !== null ? ' 当前输入已保留。请先复制推荐语，再点「取消」读取最新内容。' :
        <Button size="small" variant="ghost" disabled={locked} onClick={() => { fail(''); refresh(count => count + 1); }}>刷新列表</Button>}
    </div>}
    {draft ? <section id="draft">
      {!draft.items.length && <p>还没有入选内容。</p>}
      {draft.items.map(row => <article key={row.url} className="row grid gap-2">
        <small className="text-caption-1-medium text-text-tertiary">{[row.sources.join(' / '), row.topic, guideLabel(row)].filter(Boolean).join(' · ')}</small>
        <a className="text-headline-medium" href={row.url} rel="noreferrer" target="_blank" dir="auto">{row.title} ↗</a>
        <p className="text-body-regular" dir="auto">{row.note}</p>
      </article>)}
    </section> : sources ? <section id="feeds">
      {groups.length > 1 && <div role="group" aria-label="选择信息源类型" className="flex flex-wrap gap-1 pb-4">
        {['', ...groups].map(name => <Button key={name} size="small" aria-pressed={name === group}
          variant={name === group ? 'primary' : 'secondary'} disabled={locked}
          onClick={() => { setGroup(name); setReading(null); notify(''); fail(''); }}>
          {name || '全部来源'} · {name ? shelf.feeds.filter(feed => feed.group === name).length : shelf.feeds.length}
        </Button>)}
      </div>}
      {groups.filter(name => !group || name === group).map(name => <section key={name} className="pb-5">
        <div className="feed-heading flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3">
          <h2 className="text-title-3-semibold">{name}</h2>
          <p className="text-body-2-regular text-text-secondary">{prompts[name]}</p>
        </div>
        {shelf.feeds.filter(feed => (feed.group || '订阅来源') === name).map(feed => (
          <article className="row" key={feed.source} data-feed={feed.source}>
            <div className="feed-row">
              <div className="grid gap-1">
                <a href={feed.site || feed.url} target="_blank" rel="noreferrer" className="text-headline-medium">{feed.name} ↗</a>
                <p className="text-body-2-regular text-text-secondary">{feed.focus}</p>
              </div>
              <div className="outcome grid gap-1 text-caption-1-medium text-text-secondary">
                <span>{feed.enabled ? '已启用' : '已暂停'}{feed.limit ? ' · 每次最多 ' + feed.limit + ' 条' : ''}
                  {feed.site && <> · <a href={feed.url} target="_blank" rel="noreferrer">订阅地址 ↗</a></>}</span>
                {feed.checked && <span>上次成功 {stamp(feed.checked)}</span>}
                {feed.error ? <span className="text-text-error-primary">{feed.error}</span> :
                  feed.checked && <span>新增 {feed.added} · 重复 {feed.duplicates} · 无效 {feed.skipped}</span>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="small" variant="ghost" disabled={locked} onClick={() => change(async () => {
                  await request('', { action: 'toggle', source: feed.source, enabled: !feed.enabled });
                  return feed.name + (feed.enabled ? ' 已暂停。' : ' 已启用。');
                })}>{feed.enabled ? '暂停' : '启用'}</Button>
                {feed.group && <Button size="small" variant="secondary" disabled={locked}
                  aria-expanded={reading?.source === feed.source} aria-label={(reading?.source === feed.source ? '收起 ' : '试读 ') + feed.name}
                  onClick={() => readSource(feed)}>
                  {sampling === feed.source ? '读取中…' : reading?.source === feed.source ? '收起' : '试读'}
                </Button>}
                {(!feed.limit || !!feed.enabled) && <Button size="small" variant="secondary" disabled={locked || !feed.enabled}
                  onClick={() => check([feed])}>检查此源</Button>}
              </div>
            </div>
            {reading?.source === feed.source && <section className="feed-preview mt-3 px-4 py-2 rounded-xl bg-background-secondary-default"
              aria-label={feed.name + ' 试读'}>
              <p className="py-2 text-caption-1-medium text-text-secondary">最近 {reading.items.length} 条{sourceKind(feed.source)} · 试读不入库</p>
              {reading.items.map(item => <div key={item.url} className="entry py-3">
                <div className="grid gap-1 min-w-0">
                  <a href={item.url} target="_blank" rel="noreferrer" className="text-body-2-medium" dir="auto">{item.title} ↗</a>
                  <small className="text-caption-1-medium text-text-secondary"><bdi>{new URL(item.url).hostname}</bdi>
                    {item.published && ' · ' + stamp(item.published)}</small>
                </div>
                {item.state ? <span className="shrink-0 text-body-2-medium text-text-secondary">{sections[item.state]}</span> :
                  <Button size="small" variant="secondary" disabled={locked} onClick={() => keep(feed.source, item)}>加入待审</Button>}
              </div>)}
              <a className="inline-block py-2 text-body-2-medium underline" href="#pending" onClick={event => {
                if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                pendingSource.current = feed.source;
              }}>查看该来源待审核 →</a>
            </section>}
          </article>
        ))}
      </section>)}
    </section> : <>
      <div className="filters pb-4" ref={toolbar}>
        <SearchField aria-label="搜索候选" clearLabel="清除搜索" size="small" shape="rounded"
          placeholder="搜索标题、域名、类型、用途或推荐语" value={query} maxLength={100}
          isDisabled={editing !== null || busy} onChange={value => { search(value); page(0); }}/>
        <Select aria-label="筛选来源" size="sm" selectedKey={source || 'all'} popoverClassName="rd-board-menu"
          isDisabled={editing !== null || busy} onSelectionChange={key => { filter(key === 'all' ? '' : String(key)); page(0); }}>
          <SelectItem id="all">全部来源</SelectItem>
          {shelf.feeds.map(feed => <SelectItem key={feed.source} id={feed.source}>{feed.name}</SelectItem>)}
        </Select>
        <span className="text-caption-1-medium text-text-tertiary">{loading ? '正在读取…' : total + ' 条'}</span>
      </div>
      <section aria-busy={loading} id="picks">
        {!total && !loading && !error && <div className="row text-body-regular text-text-secondary">
          {source || query ? '没有匹配的内容。' : view === 'pending' ? '没有待审核内容。检查更新，或先选择要看的来源。' : '这里还没有内容。'}
          {source || query ? <Button size="small" variant="ghost" onClick={() => { search(''); filter(''); page(0); }}>清空筛选</Button> :
            <a className="ms-2 underline" href={view === 'pending' ? '#sources' : '#pending'}>{view === 'pending' ? '管理信息源' : '去选稿'}</a>}
          {!source && !query && <a className="ms-3 underline" href="#sample">看日刊样例</a>}
        </div>}
        {shelf.items.map(row => <article key={row.id} className="row">
          <div className="entry">
            <div className="grid gap-1 min-w-0">
              <small className="text-caption-1-medium text-text-tertiary">
                {row.sources.map(key => shelf.feeds.find(feed => feed.source === key)?.name).join(' / ')}
                {' · '}{sourceKind(row.sources[0])}{' · '}{row.published ? stamp(row.published) : stamp(row.found) + ' 收录'}{row.topic && ' · ' + row.topic}
                {row.purpose && ' · ' + guideLabel(row)}
              </small>
              <a href={row.url} rel="noreferrer" target="_blank" dir="auto" className="text-headline-medium">{row.title} ↗</a>
              {row.note && <p className="text-body-2-regular text-text-secondary" dir="auto">{row.note}</p>}
              {!!row.featured && <small className="text-caption-1-medium">已用于 {row.featured} 期本机精选，改稿或退回会撤回整期。</small>}
            </div>
            {editing !== row.id && <div className="flex gap-2 shrink-0">
              {row.state !== 'pending' && <Button size="small" variant="ghost" disabled={locked || editing !== null}
                onClick={() => review(row, 'pending')}>退回待审</Button>}
              {row.state === 'pending' && <Button size="small" variant="ghost" disabled={locked || editing !== null}
                onClick={() => review(row, 'skipped')}>跳过</Button>}
              <Button size="small" variant="secondary" disabled={locked || editing !== null}
                onClick={() => { notify(''); fail(''); edit(row.id); }}>{row.state === 'selected' ? '编辑' : '对照选稿'}</Button>
            </div>}
          </div>
          {editing === row.id && <Review row={row} topics={shelf.topics} purposes={shelf.purposes} busy={locked} dirty={dirty}
            submit={decision => review(row, 'selected', decision)} cancel={() => {
              edit(null);
              if (error) { fail(''); refresh(count => count + 1); }
            }}/>}
        </article>)}
      </section>
      {total > 30 && <div className="flex gap-3 items-center mt-4">
        <Button size="small" variant="secondary" disabled={locked || !offset || editing !== null} onClick={() => page(offset - 30)}>上一页</Button>
        <span>{offset + 1}–{Math.min(total, offset + 30)} / {total}</span>
        <Button size="small" variant="secondary" disabled={locked || offset + 30 >= total || editing !== null} onClick={() => page(offset + 30)}>下一页</Button>
      </div>}
    </>}
  </>;
}

createRoot(document.getElementById('editorial')!).render(<DirectionProvider locale="zh-CN"><Editorial /></DirectionProvider>);
