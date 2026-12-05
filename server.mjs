import http from 'http';
import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';
const PYTHON_BIN = process.env.PYTHON_BIN || (process.platform === 'win32' ? 'python' : 'python3');
const DIST_DIR = path.resolve(__dirname, 'dist');
const SCRIPT_PATH = path.resolve(__dirname, 'scripts', 'clip_engine.py');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Length');
}

function sendJson(res, statusCode, payload) {
  if (res.writableEnded) return;
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function handleMetadata(req, res, parsedUrl) {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  const targetUrl = parsedUrl.searchParams.get('url') || '';
  if (!targetUrl) {
    sendJson(res, 400, { error: 'Missing url parameter' });
    return;
  }

  const pyProc = spawn(PYTHON_BIN, [
    '-m', 'yt_dlp',
    '--dump-single-json',
    '--no-download',
    '--no-playlist',
    '--no-warnings',
    targetUrl,
  ]);

  let stdout = '';
  let stderr = '';
  pyProc.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
  pyProc.stderr.on('data', (chunk) => { stderr += chunk.toString(); });

  pyProc.on('error', (err) => {
    console.error('[metadata] spawn error:', err);
    sendJson(res, 500, { error: 'Failed to launch metadata extractor', details: err.message });
  });

  pyProc.on('close', (code) => {
    if (code !== 0 || !stdout.trim()) {
      sendJson(res, 500, { error: 'Failed to fetch video metadata', details: stderr.trim() });
      return;
    }
    try {
      const info = JSON.parse(stdout);
      sendJson(res, 200, {
        id: info.id,
        title: info.title || info.fulltitle,
        duration: typeof info.duration === 'number' ? info.duration : undefined,
        author: info.uploader || info.creator || info.channel,
        thumbnailUrl: info.thumbnail,
        webpageUrl: info.webpage_url,
      });
    } catch {
      sendJson(res, 500, { error: 'Invalid metadata JSON' });
    }
  });
}

function processClipRequest(req, res, { url, start, end, title, quality, full }) {
  if (!url || (!full && (start === undefined || end === undefined))) {
    sendJson(res, 400, { error: 'Missing required parameters: url (and start, end unless full=true)' });
    return;
  }

  const cleanTitle = String(title || (full ? 'video' : 'clip'))
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 48) || 'video';
  const targetQuality = String(quality || '4k');
  const tempFileName = `${cleanTitle}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.mp4`;
  const tempFilePath = path.join(os.tmpdir(), tempFileName);

  const pyArgs = [
    SCRIPT_PATH,
    '--url', String(url),
    '--output', tempFilePath,
    '--quality', targetQuality,
  ];

  if (full) {
    pyArgs.push('--full');
    console.log(`[clip-api] Full download (${targetQuality}): ${url}`);
  } else {
    pyArgs.push('--start', String(start), '--end', String(end));
    console.log(`[clip-api] Clip (${targetQuality}): ${url} (${start}s -> ${end}s)`);
  }

  const pyProc = spawn(PYTHON_BIN, pyArgs);
  let stderr = '';

  const cleanupTemp = (filePath) => {
    if (!filePath) return;
    setTimeout(() => {
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch {}
    }, 1000);
  };

  res.on('close', () => {
    if (!res.writableFinished && pyProc.exitCode === null) {
      try { pyProc.kill('SIGTERM'); } catch {}
      cleanupTemp(tempFilePath);
    }
  });

  pyProc.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
  pyProc.stdout.on('data', (chunk) => {
    const msg = chunk.toString().trim();
    if (msg) console.log(`[clip_engine] ${msg}`);
  });

  pyProc.on('error', (err) => {
    console.error('[clip-api] spawn error:', err);
    sendJson(res, 500, { error: 'Failed to start clipping engine', details: err.message });
  });

  pyProc.on('close', (code) => {
    if (res.writableEnded) {
      cleanupTemp(tempFilePath);
      return;
    }

    let finalFilePath = tempFilePath;
    if (!fs.existsSync(finalFilePath)) {
      const base = tempFilePath.replace(/\.mp4$/, '');
      const candidates = [
        `${tempFilePath}.mp4`,
        `${tempFilePath}.webm`,
        `${base}.mp4`,
        `${base}.webm`,
        `${base}.mkv`,
      ];
      const found = candidates.find((p) => fs.existsSync(p));
      if (found) finalFilePath = found;
    }

    if (code !== 0 || !fs.existsSync(finalFilePath)) {
      console.error('[clip-api] Failed with code', code, stderr.slice(-500));
      sendJson(res, 500, {
        error: full ? 'Failed to download full video from URL' : 'Failed to clip video from URL',
        details: stderr.slice(-1000),
      });
      return;
    }

    const stat = fs.statSync(finalFilePath);
    const ext = path.extname(finalFilePath) || '.mp4';
    const downloadName = `${cleanTitle}${ext}`;

    res.writeHead(200, {
      'Content-Type': ext === '.webm' ? 'video/webm' : 'video/mp4',
      'Content-Length': stat.size,
      'Content-Disposition': `attachment; filename="${downloadName}"`,
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Expose-Headers': 'Content-Disposition, Content-Length',
    });

    const readStream = fs.createReadStream(finalFilePath);
    readStream.pipe(res);
    readStream.on('end', () => cleanupTemp(finalFilePath));
    readStream.on('error', () => {
      cleanupTemp(finalFilePath);
      if (!res.writableEnded) res.end();
    });
  });
}

function handleClip(req, res, parsedUrl) {
  if (req.method === 'GET') {
    const url = parsedUrl.searchParams.get('url') || '';
    const full = parsedUrl.searchParams.get('full') === 'true' || parsedUrl.searchParams.get('full') === '1';
    const start = parsedUrl.searchParams.get('start') ?? (full ? undefined : '0');
    const end = parsedUrl.searchParams.get('end') ?? (full ? undefined : '10');
    const title = parsedUrl.searchParams.get('title') || (full ? 'video' : 'clip');
    const quality = parsedUrl.searchParams.get('quality') || '4k';
    processClipRequest(req, res, { url, start, end, title, quality, full });
    return;
  }

  if (req.method === 'POST') {
    let body = '';
    let size = 0;
    const MAX_BODY_BYTES = 1024 * 64;

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        sendJson(res, 413, { error: 'Request body too large' });
        req.destroy();
        return;
      }
      body += chunk.toString();
    });

    req.on('end', () => {
      if (res.writableEnded) return;
      try {
        const parsed = JSON.parse(body || '{}');
        processClipRequest(req, res, {
          url: parsed.url,
          start: parsed.start,
          end: parsed.end,
          title: parsed.title,
          quality: parsed.quality || '4k',
          full: Boolean(parsed.full),
        });
      } catch {
        sendJson(res, 400, { error: 'Invalid JSON request body' });
      }
    });
    return;
  }

  sendJson(res, 405, { error: 'Method Not Allowed' });
}

function serveStatic(req, res, parsedUrl) {
  if (!fs.existsSync(DIST_DIR)) {
    sendJson(res, 200, {
      ok: true,
      service: 'clipforge-api',
      endpoints: ['/api/health', '/api/metadata', '/api/clip'],
    });
    return;
  }

  const rawPath = decodeURIComponent(parsedUrl.pathname);
  const safePath = path.normalize(rawPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);

  if (!filePath.startsWith(DIST_DIR)) {
    sendJson(res, 403, { error: 'Forbidden' });
    return;
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    sendJson(res, 404, { error: 'Not Found' });
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer((req, res) => {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (parsedUrl.pathname === '/api/health') {
    sendJson(res, 200, { ok: true, service: 'clipforge-api', python: PYTHON_BIN });
    return;
  }

  if (parsedUrl.pathname === '/api/metadata') {
    handleMetadata(req, res, parsedUrl);
    return;
  }

  if (parsedUrl.pathname === '/api/clip') {
    handleClip(req, res, parsedUrl);
    return;
  }

  serveStatic(req, res, parsedUrl);
});

server.listen(PORT, HOST, () => {
  console.log(`[clipforge-server] Listening on http://${HOST}:${PORT} (python: ${PYTHON_BIN})`);
});
