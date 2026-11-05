'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const HOST = '127.0.0.1';
let activePort = 8000;
const ROOT = __dirname;
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
};

const server = http.createServer((request, response) => {
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.setHeader('X-Content-Type-Options', 'nosniff');

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' });
    response.end('Method not allowed');
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, `http://${HOST}:${activePort}`).pathname);
  } catch {
    response.writeHead(400);
    response.end('Bad request');
    return;
  }

  let filePath = path.resolve(ROOT, `.${pathname}`);
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    response.writeHead(403);
    response.end('Forbidden');
    return;
  }
  if (filePath === ROOT || pathname.endsWith('/')) filePath = path.join(filePath, 'index.html');

  fs.stat(filePath, (statError, stats) => {
    if (statError || !stats.isFile()) {
      response.writeHead(404);
      response.end('Not found');
      return;
    }

    const headers = {
      'Content-Type': MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Accept-Ranges': 'bytes',
    };
    const range = request.headers.range;
    let start = 0;
    let end = stats.size - 1;

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match || (!match[1] && !match[2])) {
        response.writeHead(416, { 'Content-Range': `bytes */${stats.size}` });
        response.end();
        return;
      }
      if (!match[1]) {
        const suffixLength = Number(match[2]);
        start = Math.max(stats.size - suffixLength, 0);
      } else {
        start = Number(match[1]);
        if (match[2]) end = Number(match[2]);
      }
      if (start >= stats.size || end < start) {
        response.writeHead(416, { 'Content-Range': `bytes */${stats.size}` });
        response.end();
        return;
      }
      end = Math.min(end, stats.size - 1);
      headers['Content-Range'] = `bytes ${start}-${end}/${stats.size}`;
      headers['Content-Length'] = end - start + 1;
      response.writeHead(206, headers);
    } else {
      headers['Content-Length'] = stats.size;
      response.writeHead(200, headers);
    }

    if (request.method === 'HEAD') response.end();
    else fs.createReadStream(filePath, { start, end }).pipe(response);
  });
});

server.listen(activePort, HOST, () => {
  const url = `http://${HOST}:${activePort}/`;
  console.log(`Portfolio running at ${url}`);
  console.log('Keep this window open while viewing the site. Press Ctrl+C to stop.');
  const browser = spawn('cmd.exe', ['/c', 'start', '', url], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  browser.unref();
});

server.on('error', error => {
  if (error.code === 'EADDRINUSE' && activePort < 8010) {
    activePort += 1;
    server.listen(activePort, HOST);
    return;
  }
  console.error(`Could not start the local server: ${error.message}`);
  process.exitCode = 1;
});
