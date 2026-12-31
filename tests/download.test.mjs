import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { download } from '../desktop/make.mjs';

const DATA = Buffer.from(Array.from({ length: 5000 }, (_, i) => i % 251));

// Sends `pieces[n]` bytes of what is asked for on try n and then says nothing more. After the last one it sends everything.
async function withServer(pieces, run) {
  let tries = 0;
  const server = http.createServer((q, r) => {
    const from = Number(/bytes=(\d+)-/.exec(q.headers.range ?? '')?.[1] ?? 0);
    r.writeHead(from ? 206 : 200, { 'content-length': DATA.length - from });
    if (q.method === 'HEAD') { r.end(); return; }
    const piece = pieces[tries++];
    if (piece === undefined) r.end(DATA.subarray(from));
    else { r.flushHeaders(); if (piece) r.write(DATA.subarray(from, from + piece)); }
  }).listen(0, '127.0.0.1');
  await new Promise((done) => { server.on('listening', done); });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rack-'));
  try { await run(`http://127.0.0.1:${server.address().port}/x`, path.join(dir, 'x'), () => tries); }
  finally { server.closeAllConnections(); server.close(); fs.rmSync(dir, { recursive: true }); }
}

test('a download goes on when the server goes silent, before and after the first bytes', { timeout: 10000 }, () => withServer([0, 2000, 0], async (url, file, tries) => {
  await download(url, file, () => {}, 5, 150);
  assert.ok(fs.readFileSync(file).equals(DATA));
  assert.equal(tries(), 4);
}));

test('a download gives up when the server stays silent', { timeout: 10000 }, () => withServer([0, 0, 0, 0, 0, 0], async (url, file) => {
  await assert.rejects(download(url, file, () => {}, 5, 100), /breaks off the download \(it went silent\)/);
}));

test('a download gives up when every try brings only a few bytes', { timeout: 10000 }, () => withServer(Array(20).fill(10), async (url, file, tries) => {
  await assert.rejects(download(url, file, () => {}, 5, 100), /it went silent/);
  assert.equal(tries(), 5);
}));
