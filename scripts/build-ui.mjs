import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

async function buildBundle(entryTs, templateHtml, outHtml) {
  const result = await esbuild.build({
    entryPoints: [path.join(root, 'src', 'ui', entryTs)],
    bundle: true,
    minify: true,
    format: 'esm',
    target: ['es2022'],
    write: false,
  });

  const js = result.outputFiles[0].text;
  const template = fs.readFileSync(path.join(root, 'src', 'ui', templateHtml), 'utf8');
  const html = template.replace('<!-- APP_SCRIPT -->', () => `<script type="module">${js}</script>`);

  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(root, 'dist', outHtml), html, 'utf8');
  console.log(`Built dist/${outHtml} (${Buffer.byteLength(html, 'utf8')} bytes)`);
}

await buildBundle('app.ts', 'index.html', 'app.html');
await buildBundle('inline.ts', 'inline.html', 'inline.html');
