import { readFile, writeFile } from 'node:fs/promises';
import tailwind from '@tailwindcss/postcss';
import { build } from 'esbuild';
import postcss from 'postcss';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RiCompass3Line, RiBookOpenLine, RiGraduationCapLine, RiFolderUserLine } from '@remixicon/react';

const navigationIcons = {
  inspiration: RiCompass3Line, resources: RiBookOpenLine, ai: RiGraduationCapLine, space: RiFolderUserLine
};
const icons = Object.fromEntries(Object.entries(navigationIcons).map(([key, Icon]) => [
  key, renderToStaticMarkup(createElement(Icon, { size: 18, 'aria-hidden': true }))
]));

const stylesheet = 'site.css';
const css = await postcss([tailwind({ optimize: true })]).process(
  await readFile(stylesheet, 'utf8'), { from: stylesheet }
);
await build({
  entryPoints: { boardui: 'site.ts', 'boardui-skills': 'controls.tsx', editorial: 'editorial.tsx' },
  outdir: '../static',
  target: 'es2022',
  define: { RAIN_NAVIGATION_ICONS: JSON.stringify(icons) },
  format: 'esm',
  bundle: true,
  minify: true,
  legalComments: 'inline'
});
await writeFile('../static/boardui-skills.css', css.css);
