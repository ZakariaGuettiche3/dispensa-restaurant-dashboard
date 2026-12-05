import { build, context } from 'esbuild';
import { mkdir, copyFile, readFile, readdir, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const development = process.argv.includes('--dev');

const PORT = 5173;
const API_BACKEND = 'http://localhost:5001';
const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'content-length',
  'host',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

function connectionHeaders(value) {
  return new Set(
    String(value || '')
      .split(',')
      .map((header) => header.trim().toLowerCase())
      .filter(Boolean),
  );
}

const options = {
  entryPoints: { app: 'src/main.jsx', style: 'src/styles/index.css' },
  outdir: 'dist',
  bundle: true,
  minify: !development,
  loader: { '.jpg': 'dataurl' },
  define: { 'process.env.NODE_ENV': JSON.stringify(development ? 'development' : 'production') },
};

async function copyPublicDir() {
  const publicDir = 'public';
  const distDir = 'dist';
  try {
    const entries = await readdir(publicDir, { withFileTypes: true });
    for (const entry of entries) {
      const srcPath = join(publicDir, entry.name);
      const destPath = join(distDir, entry.name);
      if (entry.isDirectory()) {
        await mkdir(destPath, { recursive: true });
        await copyPublicDirRecursive(srcPath, destPath);
      } else {
        await copyFile(srcPath, destPath);
      }
    }
  } catch {
    // public directory doesn't exist, skip
  }
}

async function copyPublicDirRecursive(srcDir, destDir) {
  const entries = await readdir(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = join(srcDir, entry.name);
    const destPath = join(destDir, entry.name);
    if (entry.isDirectory()) {
      await mkdir(destPath, { recursive: true });
      await copyPublicDirRecursive(srcPath, destPath);
    } else {
      await copyFile(srcPath, destPath);
    }
  }
}

async function buildOnce() {
  await mkdir('dist', { recursive: true });
  await copyFile('index.html', 'dist/index.html');
  await copyPublicDir();
  await build(options);
  console.log('Build complete');
}

async function serve() {
  await buildOnce();

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost`);
    const pathname = url.pathname;

    // Proxy API and uploads requests to backend
    if (pathname.startsWith('/api') || pathname.startsWith('/uploads')) {
      try {
        let body = null;
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          body = await new Promise((resolve, reject) => {
            const chunks = [];
            req.on('data', (chunk) => chunks.push(chunk));
            req.on('end', () => resolve(Buffer.concat(chunks)));
            req.on('error', reject);
          });
        }
        const requestHeaders = new Headers();
        const skippedRequestHeaders = new Set([
          ...HOP_BY_HOP_HEADERS,
          ...connectionHeaders(req.headers.connection),
        ]);
        for (const [name, value] of Object.entries(req.headers)) {
          if (value !== undefined && !skippedRequestHeaders.has(name.toLowerCase())) {
            requestHeaders.set(name, Array.isArray(value) ? value.join(', ') : value);
          }
        }

        const backendRes = await fetch(`${API_BACKEND}${url.pathname}${url.search}`, {
          method: req.method,
          headers: requestHeaders,
          body,
        });
        const bodyBuf = await backendRes.arrayBuffer();
        const headers = Object.fromEntries(backendRes.headers);
        for (const name of [
          ...HOP_BY_HOP_HEADERS,
          ...connectionHeaders(backendRes.headers.get('connection')),
        ]) {
          delete headers[name];
        }
        const setCookies = backendRes.headers.getSetCookie?.();
        if (setCookies?.length) headers['set-cookie'] = setCookies;
        headers['content-length'] = String(bodyBuf.byteLength);
        res.writeHead(backendRes.status, headers);
        res.end(Buffer.from(bodyBuf));
      } catch (err) {
        const cause = err?.cause;
        console.error('[api-proxy] request failed', {
          name: err?.name ?? typeof err,
          message: err?.message ?? String(err),
          ...(err?.code ? { code: err.code } : {}),
          ...(cause
            ? {
                cause: {
                  name: cause.name ?? typeof cause,
                  message: cause.message ?? String(cause),
                  ...(cause.code ? { code: cause.code } : {}),
                },
              }
            : {}),
        });
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Backend unavailable' }));
      }
      return;
    }

    // Serve static files from dist
    const filePath = join('dist', pathname === '/' ? 'index.html' : pathname.slice(1));
    try {
      const stats = await stat(filePath);
      if (stats.isFile()) {
        const ext = filePath.split('.').pop();
        const contentTypes = {
          html: 'text/html',
          js: 'application/javascript',
          css: 'text/css',
          json: 'application/json',
          png: 'image/png',
          jpg: 'image/jpeg',
          ico: 'image/x-icon',
          svg: 'image/svg+xml',
        };
        res.writeHead(200, { 'Content-Type': contentTypes[ext] || 'application/octet-stream' });
        const content = await readFile(filePath);
        res.end(content);
      } else {
        throw new Error('Not a file');
      }
    } catch {
      // SPA fallback: serve index.html for all other routes
      try {
        const html = await readFile('dist/index.html', 'utf8');
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(html);
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end('Server error');
      }
    }
  });

  server.listen(PORT, 'localhost', () => {
    console.log(`Dispensa is running at http://localhost:${PORT}`);
  });
}

if (development) {
  // Watch mode: rebuild on changes
  const compiler = await context(options);
  await compiler.watch();
  serve();
} else {
  await buildOnce();
}
