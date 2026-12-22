import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/base/buttons/button';
import { Input } from '@/components/base/input/input';
import { Select, SelectItem } from '@/components/base/select/select';
import { RiImageAddLine } from '@remixicon/react';

type Skill = { name: string; title: string; href: string; source: string; author: string };
declare const designGuide: { skills: Skill[] };
declare const examples: { art: string; note: string }[];
declare const boardExamples: unknown[];
declare function gardenArt(step: number, second: boolean): string;
declare function drawBoard(root: HTMLElement, data: unknown, cover: boolean): void;

export type Track = {
  id: string; title: string; skill: string; observation: string; task: string;
  detail: string; practice: string; resource?: string; prompt: string; outcome: string; result?: string; image?: string;
};
declare function dailyTracks(): Track[];
export const tracks = dailyTracks();

export type Guide = { purpose?: string | null; suggested?: string | null };
export type Decision = Guide & { topic: string; note: string };

export function guideLabel(row: Guide) {
  const track = tracks.find(item => item.id === row.suggested);
  return [row.purpose, track?.title].filter(Boolean).join(' · ');
}

export function skillFor(track?: Track) {
  return designGuide.skills.find(item => item.name === track?.skill);
}

export function Artwork({ track, compare = false }: { track: Track; compare?: boolean }) {
  const board = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (board.current) drawBoard(board.current, boardExamples[0], true);
  }, [track]);
  if (track.image) return <div className="art"><img src={track.image} alt=""/></div>;
  if (track.id === 'dashboard') return <div className="art board-cover" ref={board} inert/>;
  if (track.id === 'garden') return <div className="art garden" dangerouslySetInnerHTML={{ __html: gardenArt(compare ? 4 : 0, true) + gardenArt(5, true) }}/>;
  return <div className="art stage"><svg viewBox="0 0 400 276" dangerouslySetInnerHTML={{ __html: examples[1].art }}/></div>;
}

function LocalImage({ demo }: { demo: boolean }) {
  const picker = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sequence = useRef(0);
  const [shown, show] = useState(false);
  const [warning, warn] = useState('');
  async function preview(file?: File) {
    const version = ++sequence.current;
    const target = canvas.current!;
    target.width = 0;
    show(false);
    warn('');
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
      warn('请选择 8 MB 以内的 PNG、JPEG 或 WebP 图片。');
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      try {
        if (version !== sequence.current || !canvas.current) return;
        const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
        target.width = Math.max(1, Math.round(bitmap.width * scale));
        target.height = Math.max(1, Math.round(bitmap.height * scale));
        target.getContext('2d')!.drawImage(bitmap, 0, 0, target.width, target.height);
        show(true);
      } finally {
        bitmap.close();
      }
    } catch {
      if (version === sequence.current) warn('图片无法预览，请换一张。');
    }
  }
  return <div className="grid gap-2 content-start">
    <div className="proof">
      <div className="proof-image rounded-xl bg-background-primary-default">
        {!shown && demo && <div className="art garden single" dangerouslySetInnerHTML={{ __html: gardenArt(0, true) }}/>}
        <canvas ref={canvas} hidden={!shown} aria-label="当前设备选择的临时对照图"/>
      </div>
      <div className="proof-actions flex gap-2 items-center flex-wrap">
        {!shown && demo && <span className="text-caption-1-medium text-text-secondary">站内原稿 · 课程海报</span>}
        <Button variant="secondary" size="small" leadingIcon={RiImageAddLine} onClick={() => picker.current?.click()}>
          {shown ? '换图' : demo ? '换成本机截图' : '选本机截图对照'}
        </Button>
        {shown && <Button variant="secondary" size="small" onClick={() => preview()}>清除图片</Button>}
      </div>
      <input hidden type="file" ref={picker} accept="image/png,image/jpeg,image/webp" onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) preview(file);
      }}/>
    </div>
    {warning && <p role="alert" className="text-body-2-medium text-text-error-primary">{warning}</p>}
    {(!demo || shown) && <p className="text-caption-1-medium text-text-secondary">本机临时对照 · 不上传、不保存。素材授权需另行核实。</p>}
  </div>;
}

const instructions: Record<string, string> = {
  '收藏参考': '记下一个值得回看的细节，以及何时会用到它。仅保留原文和推荐语。',
  '设计拆解': '说明一个设计决定解决了什么问题，再选一个能对照观察的案例。',
  '动手实践': '让读者改一个条件，写清楚如何判断改动是否有效。'
};

export function Review({ row, topics, purposes, busy, submit, cancel, dirty }: {
  row: Decision & { state?: string }; topics: string[]; purposes?: string[]; busy: boolean;
  submit?: (decision: Decision) => void; cancel: () => void;
  dirty?: { current: boolean };
}) {
  const [topic, setTopic] = useState(row.topic);
  const [note, setNote] = useState(row.note);
  const [purpose, setPurpose] = useState(row.purpose || '');
  const [suggested, setSuggested] = useState(row.suggested || '');
  const reference = purpose === '收藏参考';
  const track = !reference ? tracks.find(item => item.id === suggested) : undefined;
  const skill = skillFor(track);
  const valid = topic && note.trim() && (!purposes || reference || (purpose && track));
  useEffect(() => {
    if (!dirty) return;
    dirty.current = topic !== row.topic || note !== row.note || purpose !== (row.purpose || '') || suggested !== (row.suggested || '');
    function warn(event: BeforeUnloadEvent) {
      if (dirty?.current) event.preventDefault();
    }
    window.addEventListener('beforeunload', warn);
    return () => {
      dirty.current = false;
      window.removeEventListener('beforeunload', warn);
    };
  }, [dirty, topic, note, purpose, suggested, row]);
  return <form className="review grid gap-3 mt-3 p-4 rounded-xl bg-background-secondary-default" onSubmit={event => {
    event.preventDefault();
    if (valid && !busy) submit?.({ topic, note: note.trim(), ...(purposes && { purpose, suggested: track?.id || '' }) });
  }}>
    <div className="flex flex-wrap gap-2 items-center">
      <Select aria-label="设计类型" placeholder="选择类型" size="sm" popoverClassName="rd-board-menu"
        isDisabled={busy} selectedKey={topic || null} onSelectionChange={key => setTopic(String(key || ''))}>
        {topics.map(name => <SelectItem key={name} id={name}>{name}</SelectItem>)}
      </Select>
      {purposes && <Select aria-label="推荐用途" placeholder="推荐用途" size="sm" popoverClassName="rd-board-menu"
        isDisabled={busy} selectedKey={purpose || null} onSelectionChange={key => setPurpose(String(key))}>
        {purposes.map(name => <SelectItem key={name} id={name}>{name}</SelectItem>)}
      </Select>}
      {purpose && !reference && <Select aria-label="关联站内案例" placeholder="选择站内案例" size="sm" popoverClassName="rd-board-menu"
        isDisabled={busy} selectedKey={track?.id || null} onSelectionChange={key => setSuggested(String(key))}>
        {tracks.map(item => <SelectItem key={item.id} id={item.id}>{item.title}</SelectItem>)}
      </Select>}
      {!submit && <span className="ms-auto text-caption-1-medium text-text-secondary">选稿演示 · 仅在此处试填</span>}
    </div>
    <div className="comparison">
      <LocalImage demo={!submit}/>
      {track && <div className="grid gap-2 content-start">
        <a href={track.detail} target="_blank" rel="noreferrer" aria-label={'查看拆解 · ' + track.title}><Artwork track={track} compare/></a>
        <p className="text-caption-1-medium text-text-secondary">站内案例示意 · {track.title}</p>
      </div>}
      <div className="grid gap-2 content-start text-body-2-regular">
        <p className="text-body-medium">{instructions[purpose] || '这条内容值得收藏、拆解，还是动手试一次？'}</p>
        {track && <>
          <p className="text-text-secondary">{track.observation}</p>
          {purpose === '动手实践' && <p>{track.task} {track.outcome}</p>}
          <div className="flex flex-wrap gap-3 text-body-2-medium">
            <a href={track.detail} target="_blank" rel="noreferrer">看拆解 ↗</a>
            {purpose === '动手实践' && <a href={track.practice} target="_blank" rel="noreferrer">试做 ↗</a>}
            {skill && <a href={skill.source} target="_blank" rel="noreferrer">GitHub · {skill.title} ↗</a>}
          </div>
        </>}
      </div>
    </div>
    <div className="review-actions flex gap-3 items-center">
      <div className="flex-1 min-w-0">
        <Input size="small" aria-label="推荐语" placeholder="写下值得借鉴的具体细节" maxLength={200}
          inputDir="auto" isDisabled={busy} value={note} onChange={setNote}/>
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" size="small" disabled={busy} onClick={cancel}>{submit ? '取消' : '结束演示'}</Button>
        {submit && <Button type="submit" size="small" disabled={busy || !valid}>
          {row.state === 'selected' ? '保存修改' : '确认入选'}
        </Button>}
      </div>
    </div>
  </form>;
}
