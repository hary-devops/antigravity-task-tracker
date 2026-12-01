import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const result = await esbuild.build({
  entryPoints: [path.join(root, 'src', 'ui', 'app.ts')],
  bundle: true,
  minify: true,
  format: 'esm',
  target: ['es2022'],
  write: false,
});

const js = result.outputFiles[0].text;
const template = fs.readFileSync(path.join(root, 'src', 'ui', 'index.html'), 'utf8');
const html = template.replace('<!-- APP_SCRIPT -->', () => `<script type="module">${js}</script>`);

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'app.html'), html, 'utf8');
console.log(`Built dist/app.html (${Buffer.byteLength(html, 'utf8')} bytes)`);
