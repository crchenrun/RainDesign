import { useEffect, useRef, useState } from 'react';
import { Button, ButtonLink } from '@/components/base/buttons/button';
import { Input } from '@/components/base/input/input';
import { Select, SelectItem } from '@/components/base/select/select';
import { RiArrowUpLine, RiArrowDownLine, RiDownloadLine } from '@remixicon/react';
import { Artwork, Review, guideLabel, skillFor, tracks, type Decision, type Track } from './review';

type Article = Decision & {
  id: number; revision: number; title: string; sources: string[]; url: string; published: string;
};
type Entry = { id: number; revision: number; track: string };
type Featured = { number: number; revision: number; date: string; headline: string };
type Edition = {
  date: string; headline: string; summary: string; revision: number; omitted: number;
  items: Article[]; entries: Entry[];
  editions?: Featured[];
};
type Props = {
  mode: 'issue' | 'preview' | 'sample';
  request: <Type>(path: string, body?: object) => Promise<Type>;
  dirty: { current: boolean };
};

declare function sampleIssue(): Edition;

function StudyCard({ article, track }: { article: Article; track: Track }) {
  const skill = skillFor(track);
  const breakdown = article.purpose === '设计拆解';
  const [copyLabel, setCopyLabel] = useState('复制提示词');
  const prompt = useRef<HTMLParagraphElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(track.prompt);
      setCopyLabel('已复制');
    } catch {
      if (prompt.current) window.getSelection()?.selectAllChildren(prompt.current);
      setCopyLabel('请手动复制');
    }
  }
  return <article className="issue-card">
    <a href={track.detail} target="_blank" rel="noreferrer" aria-label={'拆解站内案例 · ' + track.title}>
      <Artwork track={track}/>
    </a>
    <div className="issue-copy grid gap-2">
      <small className="text-caption-1-medium text-text-tertiary">{[article.purpose, article.topic, article.sources.join(' / ')].filter(Boolean).join(' · ')}</small>
      <h2 className="text-title-3-semibold" dir="auto">{article.url ?
        <a href={article.url} rel="noreferrer" target="_blank">{article.title} ↗</a> : article.title}</h2>
      <p className="text-body-regular text-text-secondary" dir="auto">{article.note}</p>
      <div className="issue-method grid gap-1 pt-3 mt-1 text-body-2-regular">
        {breakdown ? <span className="text-body-2-medium">站内案例 · {track.title}</span> :
          <a className="text-body-2-medium" href={track.detail} target="_blank" rel="noreferrer">站内拆解 · {track.title} →</a>}
        <p className="text-text-secondary">{track.observation}</p>
        {!breakdown && <p>{track.task} {track.outcome}</p>}
      </div>
      <div className="flex items-center flex-wrap gap-3 mt-1 text-body-2-medium">
        {breakdown && <ButtonLink size="small" href={track.detail} target="_blank" rel="noreferrer">看设计拆解</ButtonLink>}
        <ButtonLink size="small" variant={breakdown ? 'secondary' : 'primary'} href={track.practice} target="_blank" rel="noreferrer">{track.id === 'motion-1' ? '逐帧练习' : '动手试做'}</ButtonLink>
        {track.resource && <a href={track.resource} target="_blank" rel="noreferrer">{track.id === 'motion-1' ? '原型课' : '复用模板'}</a>}
        {skill && <a href={skill.href} target="_blank" rel="noreferrer">Skill · {skill.title}</a>}
        {track.result && <a href={track.result} target="_blank" rel="noreferrer">查看示例成果</a>}
      </div>
      <details className="text-body-2-regular text-text-secondary mt-1">
        <summary>查看练习提示词</summary>
        <p className="py-3" ref={prompt}>{track.prompt}</p>
        <div className="flex gap-3 flex-wrap items-center">
          <Button size="small" variant="secondary" onClick={copy}>{copyLabel}</Button>
          {skill && <a href={skill.source} target="_blank" rel="noreferrer">{skill.author} · GitHub 原文 ↗</a>}
        </div>
      </details>
    </div>
  </article>;
}

function exportIssue(issue: Edition) {
  const items = issue.entries.map(entry => {
    const article = issue.items.find(item => item.id === entry.id)!;
    const base = {
      title: article.title, sources: article.sources, url: article.url, published: article.published,
      topic: article.topic, note: article.note, purpose: article.purpose
    };
    if (article.purpose === '收藏参考') return base;
    const track = tracks.find(item => item.id === entry.track)!;
    const skill = skillFor(track);
    if (!skill) throw Error('关联的 Skill 暂时不可用，请重新选择案例。');
    return {
      ...base,
      study: { ...track, skill: { name: skill.name, title: skill.title, href: skill.href, source: skill.source } }
    };
  });
  const documentData = {
    format: 'raindesign-issue-v1', visibility: 'local-draft', exported_at: new Date().toISOString(),
    date: issue.date, headline: issue.headline, summary: issue.summary, items
  };
  const file = document.createElement('a');
  file.href = URL.createObjectURL(new Blob([JSON.stringify(documentData, null, 2)], { type: 'application/json' }));
  file.download = 'RainDesign-日刊-' + issue.date + '.json';
  file.click();
  setTimeout(() => URL.revokeObjectURL(file.href), 30000);
}

export function Issue({ mode, request, dirty }: Props) {
  const sample = mode === 'sample';
  const reading = mode !== 'issue';
  const [issue, setIssue] = useState<Edition | null>(sample ? sampleIssue : null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [trying, setTrying] = useState(() => sample && new URLSearchParams(location.search).get('review') === '1');
  useEffect(() => {
    window.scrollTo(0, 0);
    if (sample) return;
    let active = true;
    request<Edition>('/issue').then(result => {
      if (!result.date) result.date = new Date().toLocaleDateString('sv-SE');
      if (active) setIssue(result);
    }).catch(reason => { if (active) setError(reason.message); });
    function warn(event: BeforeUnloadEvent) {
      if (dirty.current) event.preventDefault();
    }
    window.addEventListener('beforeunload', warn);
    return () => {
      active = false;
      dirty.current = false;
      window.removeEventListener('beforeunload', warn);
    };
  }, [sample, request, dirty]);

  function change(patch: Partial<Edition>) {
    dirty.current = true;
    setIssue(previous => previous && { ...previous, ...patch });
  }
  async function feature(current: Edition, existing?: Featured) {
    const question = existing ? '从本机首页和往期撤回「' + existing.headline + '」？编排和入选记录会保留。' :
      '将 ' + current.date + '「' + current.headline + '」的 ' + current.entries.length + ' 篇文章、原链和推荐语放入本机精选与往期目录？仅本机可见。';
    if (!window.confirm(question)) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { editions } = await request<{ editions: Featured[] }>('/feature', existing ?
        { action: 'withdraw', number: existing.number } : { action: 'feature', revision: current.revision });
      setIssue(previous => previous && { ...previous, editions });
      setNotice(existing ? '已从本机精选撤回。' : '已加入本机精选。');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '请检查本机服务。');
    } finally {
      setBusy(false);
    }
  }
  async function submit(current: Edition) {
    setBusy(true);
    setError('');
    try {
      if (reading) {
        const fresh = await request<Edition>('/issue');
        if (fresh.revision !== current.revision || fresh.omitted || !fresh.entries.length) {
          throw Error('本期或入选内容已变化，请重新核对后再导出。');
        }
        exportIssue(fresh);
      } else {
        const { revision, date, headline, summary, entries } = current;
        await request('/issue', { revision, date, headline, summary, entries });
        if (location.hash === '#issue') {
          dirty.current = false;
          location.hash = 'preview';
        }
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '请检查本机服务。');
    } finally {
      setBusy(false);
    }
  }
  const alert = error && <div role="alert" className="py-3 text-body-2-medium text-text-error-primary">
    {error} <Button size="small" variant="secondary" onClick={() => location.reload()}>重新读取</Button>
  </div>;
  if (!issue) return alert || <p className="py-6" role="status">正在读取本期内容…</p>;
  const articles = new Map(issue.items.map(item => [item.id, item]));
  const included = new Set(issue.entries.map(entry => entry.id));
  const remaining = issue.items.filter(item => !included.has(item.id));
  const missing = issue.entries.some(entry => articles.get(entry.id)?.purpose === '收藏参考' ?
    entry.track !== '' : !tracks.some(track => track.id === entry.track));
  const existing = issue.editions?.find(item => item.date === issue.date);
  const current = existing?.revision === issue.revision;
  const management = issue.editions && issue.editions.length > 0 && <section id="featured-list" className="mt-6">
    <h2 className="text-headline-medium pb-3">已加入本机精选 · {issue.editions.length}</h2>
    {issue.editions.map(item => <div key={item.number} className="row flex items-center gap-3 justify-between">
      <a className="text-body-2-medium" href={'/discover?issue=local-' + item.date} target="_blank" rel="noreferrer">
        {item.date}　{item.headline} ↗
      </a>
      <Button variant="secondary" size="small" disabled={busy} onClick={() => feature(issue, item)}>撤回</Button>
    </div>)}
  </section>;
  function move(index: number, delta: number) {
    const entries = [...issue!.entries];
    const [entry] = entries.splice(index, 1);
    entries.splice(index + delta, 0, entry);
    change({ entries });
  }
  const warning = issue.omitted > 0 && <p className="py-3 text-body-2-medium" role="status">
    {issue.omitted} 条内容已退回或修改，已从预览排除。请重新核对编排并保存。
  </p>;
  if (reading) return <section id="issue-preview">
    <div className="intro py-6">
      <span className="text-body-2-medium text-text-secondary">
        {sample ? '站内样刊' : current ? '本机精选' : '本地草稿'}　{issue.date}　/　{issue.entries.length} 篇
      </span>
      <div className="flex flex-wrap gap-2">
        <ButtonLink size="small" variant="secondary" href="#issue">{sample ? '开始编排' : '返回编排'}</ButtonLink>
        {sample && <Button size="small" variant="secondary" aria-expanded={trying}
          onClick={() => setTrying(!trying)}>试试选稿</Button>}
        {sample && <ButtonLink size="small" href="/discover?issue=sample">预览首页效果</ButtonLink>}
        {!sample && <Button size="small" variant="secondary" leadingIcon={RiDownloadLine} disabled={busy || !issue.entries.length || !!issue.omitted || missing}
          onClick={() => submit(issue)}>导出本期 JSON</Button>}
        {issue.editions && !existing && <Button id="feature-issue" size="small"
          disabled={busy || !issue.entries.length || !!issue.omitted || missing}
          onClick={() => feature(issue)}>加入本机精选</Button>}
        {current && <ButtonLink size="small" href={'/discover?issue=local-' + issue.date}>查看本期</ButtonLink>}
      </div>
    </div>
    {alert}{warning}
    {notice && <p className="pb-3 text-body-2-medium" role="status">{notice}</p>}
    {existing && !current && <p className="pb-3 text-body-2-medium">同日已有另一版精选。可在下方撤回旧版，或返回编排更换日期。</p>}
    <header className="grid gap-2 pb-6">
      <h1 className="text-title-1-semibold md:text-display-3-semibold">{issue.headline || '还没有保存本期内容'}</h1>
      {issue.summary && <p className="text-body-regular">{issue.summary}</p>}
      {!sample && <p className="text-caption-1-medium text-text-tertiary">配图为站内练习示意。点标题查看原始来源，素材授权需另行核实。</p>}
      {sample && trying && <section id="review-demo" className="mt-3">
        <h2 className="text-headline-medium">{issue.items[0].title}</h2>
        <Review row={{ ...issue.items[0], suggested: issue.entries[0].track }} busy={false}
          topics={[...new Set(issue.items.map(item => item.topic))]} purposes={['收藏参考', '设计拆解', '动手实践']}
          cancel={() => setTrying(false)}/>
      </section>}
    </header>
    <div className="issue-grid">
      {issue.entries.map(entry => {
        const article = articles.get(entry.id)!;
        if (article.purpose === '收藏参考') return <article key={entry.id} className="issue-card reference">
          <div className="issue-copy grid gap-2">
            <small className="text-caption-1-medium text-text-tertiary">收藏参考 · {article.topic} · {article.sources.join(' / ')}</small>
            <h2 className="text-title-3-semibold" dir="auto"><a href={article.url} rel="noreferrer" target="_blank">{article.title} ↗</a></h2>
            <p className="text-body-regular text-text-secondary" dir="auto">{article.note}</p>
          </div>
        </article>;
        const track = tracks.find(item => item.id === entry.track);
        return track ? <StudyCard key={entry.id} article={article} track={track}/> :
          <p key={entry.id}>站内案例已变动，请返回编排重新选择。</p>;
      })}
    </div>
    {management}
  </section>;

  return <section id="issue-editor">
    <div className="intro py-6">
      <div className="grid gap-1">
        <h1 className="text-title-1-semibold">编排本期</h1>
        <p className="text-body-2-regular text-text-secondary">首篇作为主推。沿用选稿时的案例，本期可以改选。收藏参考只展示原文和推荐语。</p>
      </div>
      <div className="flex items-center gap-3 flex-wrap">
        <a href="#sample" className="text-body-2-medium">看日刊样例</a>
        <Button size="small" disabled={busy || missing || !issue.headline.trim() || !issue.entries.length || !issue.date}
          onClick={() => submit(issue)}>保存并预览</Button>
      </div>
    </div>
    {alert}{warning}
    {notice && <p className="pb-3 text-body-2-medium" role="status">{notice}</p>}
    {!issue.items.length ? <div className="row flex flex-wrap items-center gap-3">
      <p>还没有入选文章。先在待审核里写推荐语并确认入选。</p>
      <ButtonLink href="#pending" size="small">去选稿</ButtonLink>
    </div> : <>
      <div className="issue-fields pb-6">
        <Input size="small" label="本期标题" maxLength={60} value={issue.headline} placeholder="例如，让下一步看得见"
          isDisabled={busy} onChange={headline => change({ headline })}/>
        <Input size="small" label="编排日期" maxLength={10} placeholder="YYYY-MM-DD" value={issue.date}
          isDisabled={busy} onChange={date => change({ date })}/>
        <Input size="small" label="导语（选填）" maxLength={180} value={issue.summary} placeholder="这一期可以学到什么？"
          isDisabled={busy} onChange={summary => change({ summary })}/>
      </div>
      <h2 className="text-headline-medium pb-3">本期内容 · {issue.entries.length}</h2>
      <div id="lineup">
        {issue.entries.map((entry, index) => {
          const article = articles.get(entry.id)!;
          const track = tracks.find(item => item.id === entry.track);
          const skill = skillFor(track);
          return <article className="row grid gap-3" key={entry.id}>
            <div className="entry">
              <div className="grid gap-1">
                <small className="text-caption-1-medium text-text-secondary">{index ? '第 ' + (index + 1) + ' 篇' : '主推'} · {article.sources.join(' / ')}{article.purpose && ' · ' + article.purpose}</small>
                <a href={article.url} target="_blank" rel="noreferrer" className="text-headline-medium" dir="auto">{article.title} ↗</a>
                <p className="text-body-2-regular text-text-secondary">{article.note}</p>
              </div>
              <div className="flex gap-2 shrink-0 items-center">
                <Button size="small" variant="secondary" aria-label="上移" iconOnly leadingIcon={RiArrowUpLine}
                  disabled={busy || !index} onClick={() => move(index, -1)}/>
                <Button size="small" variant="secondary" aria-label="下移" iconOnly leadingIcon={RiArrowDownLine}
                  disabled={busy || index === issue.entries.length - 1} onClick={() => move(index, 1)}/>
                <Button size="small" variant="ghost" disabled={busy}
                  onClick={() => change({ entries: issue.entries.filter(item => item.id !== entry.id) })}>移出本期</Button>
              </div>
            </div>
            {article.purpose !== '收藏参考' && <div className="flex gap-3 flex-wrap items-center text-body-2-regular">
              <Select aria-label="关联站内案例" size="sm" placeholder="选择站内案例" popoverClassName="rd-board-menu"
                isDisabled={busy} selectedKey={track?.id || null} onSelectionChange={key =>
                  change({ entries: issue.entries.map(item => item.id === entry.id ? { ...item, track: String(key) } : item) })}>
                {tracks.map(option => <SelectItem key={option.id} id={option.id}>{option.title}</SelectItem>)}
              </Select>
              {track && <a href={track.detail} target="_blank" rel="noreferrer">查看拆解 ↗</a>}
              {skill && <a href={skill.href} target="_blank" rel="noreferrer">Skill · {skill.title} ↗</a>}
              {track && <a href={track.practice} target="_blank" rel="noreferrer">试做练习 ↗</a>}
            </div>}
          </article>;
        })}
      </div>
      <h2 className="text-headline-medium pt-6 pb-3">可加入 · {remaining.length}</h2>
      <div id="available">
        {remaining.map(item => <article className="row entry" key={item.id}>
          <div className="grid gap-1">
            <small className="text-caption-1-medium text-text-tertiary">{[item.sources.join(' / '), item.topic, guideLabel(item)].filter(Boolean).join(' · ')}</small>
            <a href={item.url} rel="noreferrer" target="_blank" className="text-headline-medium" dir="auto">{item.title} ↗</a>
            <p className="text-body-2-regular text-text-secondary">{item.note}</p>
          </div>
          <Button variant="secondary" size="small" disabled={busy}
            onClick={() => change({ entries: [...issue.entries, { id: item.id, revision: item.revision, track: item.suggested || '' }] })}>加入本期</Button>
        </article>)}
      </div>
      <p className="pt-4 text-caption-1-medium text-text-secondary">仅保存一份本地编排。再次保存会更新它，移出本期仍保留入选记录。需要留底请先导出。</p>
    </>}
    {management}
  </section>;
}
