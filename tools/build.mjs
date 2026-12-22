import { build } from 'esbuild-wasm';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
const result = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  platform: 'browser',
  write: false,
  target: 'es2022',
  legalComments: 'inline',
});
const js = result.outputFiles[0].text.replaceAll('</script', '<\\/script');
let css = await readFile('src/ui/style.css', 'utf8');
for (const w of [400, 500, 600, 700]) {
  const font = await readFile('node_modules/@fontsource/inter/files/inter-latin-' + w + '-normal.woff2');
  css =
    '@font-face{font-family:Inter;src:url(data:font/woff2;base64,' +
    font.toString('base64') +
    ") format('woff2');font-weight:" +
    w +
    '}\n' +
    css;
}
const licenses = await Promise.all(
  ['three', 'lucide', 'inter'].map((name) => readFile('licenses/' + name + '.txt', 'utf8')),
);
const html =
  (await readFile('src/ui/index.html', 'utf8'))
    .replace('/*STYLE*/', () => css)
    .replace('/*APP*/', () => js) +
  '\n<!-- Third-party licenses\n' +
  licenses.join('\n').replaceAll('--', '- -') +
  '\n-->\n';
await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', html);
await writeFile('index.html', html);
console.log('Built dist/index.html · ' + Math.round(html.length / 1024) + ' KiB');
