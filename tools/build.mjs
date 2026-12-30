import { build } from 'esbuild-wasm';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
const inspected = [
  'simulation/workflow',
  'control/guidance',
  'control/docking',
  'sensors/range',
  'sensors/chassis',
  'sensors/gps',
  'perception/detection',
  'perception/perceive',
  'planning/junction',
  'planning/detours',
  'planning/shortest-path',
  'control/drive',
  'control/actuators',
  'control/mechanisms',
  'control/stations',
  'engine/signals',
  'sensors/motion',
  'engine/frames',
  'engine/schedule',
];
const readable = Object.fromEntries(
  await Promise.all(inspected.map(async (id) => [id, await readFile('src/' + id + '.js', 'utf8')])),
);
const result = await build({
  define: { __CONTROL_SOURCES__: JSON.stringify(readable) },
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
let css =
  (await readFile('src/ui/style.css', 'utf8')) +
  '\n' +
  (await readFile('src/ui/signal.css', 'utf8')) +
  (await readFile('src/ui/prism.css', 'utf8'));
for (const w of [400, 500, 600, 700]) {
  const font = await readFile(
    'node_modules/@fontsource/inter/files/inter-latin-' + w + '-normal.woff2',
  );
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
