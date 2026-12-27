// src/ から dist/index.html の1枚を作る。Node.js の標準機能だけ。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, 'src', p), 'utf8').trim();

export function render() {
  const { CONFIG } = createRequire(import.meta.url)('../src/engine.js');
  const fill = {
    VERSION: CONFIG.version,
    STYLE: read('style.css'),
    SCRIPT: ['engine.js', 'samples.js', 'art.js', 'sound.js', 'app.js'].map(read).join('\n'),
  };
  return read('index.template.html').replace(/\{\{([A-Z]+)\}\}/g, (m, k) => {
    if (!(k in fill)) throw new Error(`差し込み口 ${m} の中身がない`);
    return fill[k];
  }) + '\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const html = render();
  mkdirSync(join(root, 'dist'), { recursive: true });
  writeFileSync(join(root, 'dist/index.html'), html);
  console.log(`dist/index.html を書いた（${Buffer.byteLength(html)} バイト）`);
}
