import { useRef, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { SearchField } from '@/components/base/search-field/search-field';
import { Select, SelectItem } from '@/components/base/select/select';
import { DirectionProvider } from '@/components/foundations/direction/direction';
import { ScrollFade, SCROLL_FADE_DISTANCE } from '@/components/foundations/scroll-fade/scroll-fade';

type Field = HTMLInputElement | HTMLSelectElement;

function useValue(field: Field) {
  return useSyncExternalStore(notify => {
    field.addEventListener('input', notify);
    field.addEventListener('change', notify);
    field.addEventListener('rd:sync', notify);
    return () => {
      field.removeEventListener('input', notify);
      field.removeEventListener('change', notify);
      field.removeEventListener('rd:sync', notify);
    };
  }, () => field.value);
}

function Search({ field }: { field: HTMLInputElement }) {
  const value = useValue(field);
  const composing = useRef(false);
  return <SearchField
    autoFocus={document.activeElement === field}
    aria-label={field.ariaLabel || field.labels?.[0]?.textContent?.trim() || field.placeholder}
    placeholder={field.placeholder}
    clearLabel="清除搜索"
    size="small"
    shape="rounded"
    isDisabled={field.disabled}
    maxLength={field.maxLength > 0 ? field.maxLength : undefined}
    fieldClassName="border border-border-button-default bg-background-primary-default shadow-xs"
    value={value}
    onCompositionStart={() => { composing.current = true; }}
    onCompositionEnd={() => {
      composing.current = false;
      field.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    }}
    onChange={next => {
      if (field.value === next) return;
      field.value = next;
      field.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: composing.current }));
    }}
  />;
}

function Filter({ field }: { field: HTMLSelectElement }) {
  const value = useValue(field);
  const options = Array.from(field.options).filter(option => !option.hidden);
  return <Select
    aria-label={field.ariaLabel || field.title}
    size="sm"
    isDisabled={field.disabled}
    popoverClassName="rd-board-menu"
    selectedKey={value}
    onSelectionChange={key => {
      if (key === null || field.value === key) return;
      field.value = String(key);
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }}
  >
    {options.map(option => (
      <SelectItem key={option.value} id={option.value} isDisabled={option.disabled}>{option.text}</SelectItem>
    ))}
  </Select>;
}

function mount(field: Field) {
  const search = field instanceof HTMLInputElement;
  const fallback = search ? field.closest('label,.search-box') || field : field;
  const host = document.createElement('div');
  host.id = field.id === 'skill-source' ? 'board-author' : field.id === 'query' ? 'board-search' : 'board-' + field.id;
  host.className = search ? 'rd-board rd-search' : 'rd-board rd-select';
  fallback.setAttribute('data-board-fallback', '');
  fallback.before(host);
  const root = createRoot(host);
  function render() {
    host.hidden = field.hidden;
    const component = field instanceof HTMLInputElement ? <Search field={field} /> : <Filter field={field} />;
    root.render(<DirectionProvider locale="zh-CN">{component}</DirectionProvider>);
  }
  if (search) {
    host.title = fallback.getAttribute('title') || '';
    host.addEventListener('click', () => host.querySelector('input')?.focus());
  }
  new MutationObserver(render).observe(field, {
    attributeFilter: ['hidden', 'disabled', 'placeholder', 'aria-label', 'value'],
    childList: !search, subtree: !search, characterData: !search
  });
  render();
}

if (getComputedStyle(document.body).getPropertyValue('--rd-board-ready').trim() === '1') {
  const sidebar = document.getElementById('side-content');
  if (sidebar) {
    const overlay = document.createElement('div');
    overlay.className = 'rd-board rd-rail-fade';
    overlay.setAttribute('aria-hidden', 'true');
    sidebar.after(overlay);
    const root = createRoot(overlay);
    const update = () => {
      const progress = Math.min(1, Math.max(0, sidebar.scrollTop / SCROLL_FADE_DISTANCE));
      root.render(<DirectionProvider locale="zh-CN"><ScrollFade progress={progress} /></DirectionProvider>);
    };
    sidebar.addEventListener('scroll', update);
    update();
  }
  for (const field of document.querySelectorAll<Field>('input[data-boardui="search"], select[data-boardui="select"]')) {
    if (!field.hidden) {
      mount(field);
    } else {
      const observer = new MutationObserver(() => {
        if (field.hidden) return;
        observer.disconnect();
        mount(field);
      });
      observer.observe(field, { attributeFilter: ['hidden'] });
    }
  }
}
