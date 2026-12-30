#!/usr/bin/env node
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sendTextNotice } from '../src/lib/inbound-dispatch.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0;
let fail = 0;
function check(ok, message, detail = '') { console.log(`${ok ? '✓' : '✗'} ${message}${ok || !detail ? '' : ` (${detail})`}`); ok ? pass++ : fail++; }
function serverFor(responses) {
  const requests = [];
  const server = createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      requests.push({ url: req.url, body: Buffer.concat(chunks).toString() });
      if (req.url?.startsWith('/c2c/upload?')) {
        res.setHeader('x-encrypted-param', 'download-stub');
        res.end('');
        return;
      }
      const value = req.url === '/ilink/bot/getuploadurl'
        ? { ret: 0, upload_param: 'upload-stub' }
        : responses[Math.min(requests.filter((item) => item.url === '/ilink/bot/sendmessage').length - 1, responses.length - 1)];
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(value));
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, requests, port: server.address().port })));
}
async function runSend(responseList, text, { media = false } = {}) {
  const api = await serverFor(responseList);
  const data = mkdtempSync(join(tmpdir(), 'wechat-no-msgid-'));
  mkdirSync(join(data, 'accounts'), { recursive: true });
  writeFileSync(join(data, 'config.json'), JSON.stringify({ admin: { enabled: false, host: '127.0.0.1', port: api.port }, wechat: { apiBase: `http://127.0.0.1:${api.port}`, cdnBaseUrl: `http://127.0.0.1:${api.port}/c2c` } }));
  writeFileSync(join(data, '.admin-token'), 'admin-stub');
  const { AccountStore } = await import('../src/lib/account-store.js');
  const store = new AccountStore(data);
  await store.init();
  await store.saveCredentials({ normalizedId: 'acct-test', accountId: 'acct-test', token: 'token-secret', baseUrl: `http://127.0.0.1:${api.port}`, userId: 'bot@im.wechat', savedAt: 0 });
  let input = text;
  if (media) {
    const path = join(data, 'payload.bin');
    writeFileSync(path, Buffer.from('stub-payload'));
    input = `[MEDIA:${media}]${path}`;
  }
  const result = await new Promise((resolve) => {
    const child = spawn(process.execPath, [join(root, 'scripts/send.js'), '--to', 'recipient-secret', '--text', input, '--context-token', 'context-secret', '--account', 'acct-test'], { env: { ...process.env, ZYLOS_WECHAT_DATA_DIR: data }, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = ''; let stderr = '';
    child.stdout.on('data', (c) => { stdout += c; }); child.stderr.on('data', (c) => { stderr += c; });
    child.on('close', (status) => resolve({ status, stdout, stderr }));
  });
  await new Promise((resolve) => api.server.close(resolve));
  return { ...result, count: api.requests.filter((r) => r.url === '/ilink/bot/sendmessage').length, typingStops: api.requests.filter((r) => r.url === '/v1/typing/stop').length };
}

for (const media of [null, 'image', 'file', 'video']) {
  for (const response of [{ message_id: 123 }, { ret: 0, message_id: 123 }]) {
    const r = await runSend([response], media ? 'unused' : 'ordinary message', media ? { media } : {});
    check(r.status === 0 && r.stdout.includes('OK'), `${media || 'text'} success response exits 0 and prints OK`, `${r.status} ${r.stderr} ${r.stdout}`);
  }
}
for (const media of [null, 'image', 'file']) {
  for (const response of [{ ret: 0 }, {}]) {
    const secretBody = 'body-secret';
    const r = await runSend([response], media ? 'unused' : secretBody, media ? { media } : {});
    check(r.status === 1 && r.stderr.includes('ERR_WECHAT_NOT_DELIVERED:') && !r.stdout.includes('OK') && r.count === 1, `${media || 'text'} missing id stops after one request`, `${r.status} count=${r.count} ${r.stderr}`);
    check(r.typingStops === 1, `${media || 'text'} missing id still stops the typing indicator`, `stops=${r.typingStops}`);
    check(!/body-secret|token-secret|context-secret|recipient-secret/.test(r.stderr), 'not delivered error omits body and credentials/recipient');
  }
}
const split = await runSend([{ message_id: 1 }, { ret: 0 }], 'x'.repeat(4001));
check(split.status === 1 && split.count === 2 && split.stderr.includes('Segment 2 of 2'), 'second text segment without id stops after request two');
const apiError = await runSend([{ ret: -2, errcode: 403, errmsg: 'denied' }], 'ordinary message');
check(apiError.status === 1 && apiError.stderr.includes('WeChat API error: ret=-2'), 'nonzero ret preserves API error');

for (const response of [{ ret: 0 }, { message_id: 123 }]) {
  let calls = 0; const warnings = [];
  await sendTextNotice({ client: { sendMessage: async () => { calls++; return response; } }, toUserId: 'recipient-secret', text: 'notice', logger: { warn: (...args) => warnings.push(args.join(' ')) } });
  check(calls === 1 && (response.message_id ? warnings.length === 0 : warnings.length === 1), `sendTextNotice ${response.message_id ? 'with' : 'without'} id warns correctly and sends once`);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
