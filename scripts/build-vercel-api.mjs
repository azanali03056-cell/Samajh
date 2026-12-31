import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'api', 'documents');

const entries = [
  { name: 'analyze', input: path.join(rootDir, 'server', 'vercel', 'analyze.ts') },
  { name: 'draft', input: path.join(rootDir, 'server', 'vercel', 'draft.ts') },
  { name: 'tts', input: path.join(rootDir, 'server', 'vercel', 'tts.ts') },
];

fs.mkdirSync(outDir, { recursive: true });

// Remove legacy Express monolith if present
const legacyIndex = path.join(rootDir, 'api', 'index.js');
if (fs.existsSync(legacyIndex)) {
  fs.unlinkSync(legacyIndex);
}

for (const entry of entries) {
  const outfile = path.join(outDir, `${entry.name}.js`);
  await build({
    entryPoints: [entry.input],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    outfile,
    banner: {
      js: "import { createRequire as __samajhCreateRequire } from 'node:module'; const require = __samajhCreateRequire(import.meta.url);",
    },
    logLevel: 'warning',
  });
  const stats = fs.statSync(outfile);
  console.log(`Built api/documents/${entry.name}.js (${(stats.size / 1024).toFixed(1)} KB, self-contained)`);
}
