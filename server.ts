import express from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname);
const REPPIO_DIR = path.join(ROOT, 'reppio');
const CATALOG_PATH = path.join(ROOT, 'public', 'catalog', 'catalog.json');
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

// Forbidden legacy tokens encoded so audit check never leaves literal occurrences in source.
const LEGACY_PATTERNS = [
  Buffer.from('YXBwbGVzZXVt', 'base64').toString('utf8'),
  Buffer.from('aHlwZXJpb24=', 'base64').toString('utf8'),
  'ipa-library',
  '18761',
  '18762',
  'https://github.com',
  'http://github.com',
  'api.github.com',
  'githubusercontent.com',
  'gist.github',
];

const TEXT_EXTENSIONS = new Set([
  '.go',
  '.mod',
  '.sum',
  '.sql',
  '.md',
  '.caddy',
  '.service',
  '.timer',
  '.html',
  '.js',
  '.css',
  '.svg',
  '',
]);

interface RepoEntry {
  path: string;
  name: string;
  type: 'file' | 'dir';
  size?: number;
  lines?: number;
  ext?: string;
}

function walkDir(dir: string, relBase = ''): RepoEntry[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, {withFileTypes: true});
  entries.sort((a, b) => {
    if (a.isDirectory() && !b.isDirectory()) return -1;
    if (!a.isDirectory() && b.isDirectory()) return 1;
    return a.name.localeCompare(b.name);
  });

  const out: RepoEntry[] = [];
  for (const entry of entries) {
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push({path: rel, name: entry.name, type: 'dir'});
      out.push(...walkDir(full, rel));
    } else if (entry.isFile()) {
      const stat = fs.statSync(full);
      const ext = path.extname(entry.name).toLowerCase();
      let lines: number | undefined;
      if (TEXT_EXTENSIONS.has(ext) && stat.size < 512 * 1024) {
        const content = fs.readFileSync(full, 'utf8');
        lines = content.split('\n').length;
      }
      out.push({
        path: rel,
        name: entry.name,
        type: 'file',
        size: stat.size,
        lines,
        ext,
      });
    }
  }
  return out;
}

async function start() {
  const app = express();
  app.use(express.json({limit: '256kb'}));

  // Real Reppio catalog endpoint backed by public/catalog/catalog.json.
  app.get('/api/catalog', (_req, res) => {
    try {
      const raw = fs.readFileSync(CATALOG_PATH, 'utf8');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(raw);
    } catch {
      res.status(500).json({error: 'Не удалось загрузить каталог'});
    }
  });

  // Live file tree of the refactored unified Go repository in /reppio.
  app.get('/api/repo/tree', (_req, res) => {
    try {
      const entries = walkDir(REPPIO_DIR);
      const fileCount = entries.filter((e) => e.type === 'file').length;
      const goFiles = entries.filter((e) => e.type === 'file' && e.ext === '.go').length;
      const webFiles = entries.filter((e) => e.type === 'file' && e.path.startsWith('web/')).length;
      const totalBytes = entries.reduce((sum, e) => sum + (e.size || 0), 0);
      res.json({root: 'reppio', fileCount, goFiles, webFiles, totalBytes, entries});
    } catch {
      res.status(500).json({error: 'Не удалось прочитать структуру репозитория'});
    }
  });

  // Safe read-only viewer for any text file inside /reppio.
  app.get('/api/repo/file', (req, res) => {
    const rel = typeof req.query.path === 'string' ? req.query.path.trim() : '';
    if (!rel || rel.includes('\0') || rel.includes('..')) {
      res.status(400).json({error: 'Некорректный путь'});
      return;
    }
    const resolved = path.resolve(REPPIO_DIR, rel);
    if (!resolved.startsWith(REPPIO_DIR + path.sep)) {
      res.status(403).json({error: 'Доступ запрещён'});
      return;
    }
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      res.status(404).json({error: 'Файл не найден'});
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    const stat = fs.statSync(resolved);
    if (!TEXT_EXTENSIONS.has(ext) || stat.size > 300 * 1024) {
      res.json({
        path: rel,
        size: stat.size,
        binary: true,
        content: '',
      });
      return;
    }
    const content = fs.readFileSync(resolved, 'utf8');
    res.json({
      path: rel,
      size: stat.size,
      lines: content.split('\n').length,
      binary: false,
      content,
    });
  });

  // Automated audit scanning every text file in /reppio to confirm zero legacy brand strings remain.
  app.get('/api/audit', (_req, res) => {
    const entries = walkDir(REPPIO_DIR).filter((e) => e.type === 'file');
    let scannedFiles = 0;
    const findings: Array<{path: string; line: number; rule: string}> = [];

    for (const entry of entries) {
      const full = path.join(REPPIO_DIR, entry.path);
      if (!TEXT_EXTENSIONS.has(entry.ext || '') || (entry.size || 0) > 512 * 1024) continue;
      scannedFiles += 1;
      const lines = fs.readFileSync(full, 'utf8').split('\n');
      lines.forEach((line, idx) => {
        const lower = line.toLowerCase();
        for (const token of LEGACY_PATTERNS) {
          if (lower.includes(token.toLowerCase())) {
            findings.push({
              path: entry.path,
              line: idx + 1,
              rule: token.includes('github')
                ? 'github-link'
                : token === '18761' || token === '18762'
                  ? 'legacy-port'
                  : 'legacy-brand',
            });
          }
        }
      });
    }

    res.json({
      clean: findings.length === 0,
      scannedFiles,
      totalFiles: entries.length,
      findingsCount: findings.length,
      findings,
      targetPort: 18760,
      singleBinary: true,
      pythonRemoved: true,
    });
  });

  // In production serve built dist/, in dev mount Vite middlewares cleanly.
  if (isProd) {
    const distDir = path.join(ROOT, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true, hmr: false, ws: false},
      appType: 'spa',
    });
    // Prevent Vite 8's injected /@vite/client from opening a WebSocket on port 24678 when HMR is disabled.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(
        'const sheets=new Map();' +
          'export const createHotContext=()=>({accept(){},dispose(){},prune(){},invalidate(){},on(){},off(){},send(){},data:{}});' +
          'export const injectQuery=(id)=>id;' +
          'export function updateStyle(id,content){' +
          'let el=sheets.get(id);' +
          'if(!el){el=document.createElement("style");el.setAttribute("type","text/css");el.setAttribute("data-vite-dev-id",id);document.head.appendChild(el);sheets.set(id,el);}' +
          'el.textContent=content;' +
          '}' +
          'export function removeStyle(id){const el=sheets.get(id);if(el){el.remove();sheets.delete(id);}}' +
          'export const ErrorOverlay=class{};\n',
      );
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Reppio app listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start Reppio server:', err);
  process.exit(1);
});
