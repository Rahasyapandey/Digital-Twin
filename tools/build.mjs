import { build } from 'esbuild-wasm';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const read = (file) => readFile(new URL(file, root), 'utf8');
const { outputFiles } = await build({
  absWorkingDir: fileURLToPath(root),
  entryPoints: ['src/main.js'],
  bundle: true,
  write: false,
  target: 'es2022',
  platform: 'browser',
  format: 'iife',
  charset: 'utf8',
  minify: false,
});
const script = outputFiles[0].text;
const template = await read('src/frontend/page.template.html');
const css = await read('src/frontend/styles.css');
const page = template
  .replace('/* MINESHIFT_CSS */', () => css)
  .replace('/* MINESHIFT_JS */', () => script);
if (!page.includes(script) || !page.includes(css)) throw Error('Check template placeholders');
await mkdir(new URL('dist/', root), { recursive: true });
await writeFile(new URL('dist/index.html', root), page);
console.log('Open dist/index.html to run MineShift 3D offline.');
