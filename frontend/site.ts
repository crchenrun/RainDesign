import { buttonStyles } from '@/components/base/buttons/button';
import { cx } from '@/utils/cx';

declare const RAIN_NAVIGATION_ICONS: Record<string, string>;

if (getComputedStyle(document.body).getPropertyValue('--rd-board-ready').trim() === '1') {
  const navigation = document.querySelector('.site-primary');
  navigation?.classList.add('rd-navigation');
  function styleButton(item: HTMLElement) {
    const variant = item.dataset.variant;
    const icon = item.dataset.section && RAIN_NAVIGATION_ICONS[item.dataset.section];
    if (icon) item.insertAdjacentHTML('afterbegin', icon);
    const style = variant === 'primary' || variant === 'danger' || variant === 'secondary' ? variant : 'ghost';
    if (item.dataset.boardui === 'button') item.parentElement?.classList.add('rd-actions');
    item.className = cx(buttonStyles.base, buttonStyles.size.small, buttonStyles.variant[style], item.className);
  }
  document.querySelectorAll<HTMLElement>('.site-primary [data-section], [data-boardui="button"]').forEach(styleButton);
  document.querySelectorAll('#feed, #preview').forEach(region => {
    region.addEventListener('rd:entries', () => {
      region.querySelectorAll<HTMLElement>('[data-boardui="button"]').forEach(styleButton);
    });
  });
  function loadControls() {
    const controls = '/boardui-controls.js';
    import(controls).catch(() => console.warn('BoardUI 控件加载失败，保留原生控件。'));
  }
  if (document.querySelector('[data-boardui="search"], [data-boardui="select"]')) loadControls();
  else document.getElementById('side-content')?.addEventListener('scroll', loadControls, { once: true });
}
