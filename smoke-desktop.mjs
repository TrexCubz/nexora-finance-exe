import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const executable = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
const wine = process.env.NEXORA_SMOKE_WINE;
const output = process.env.NEXORA_SMOKE_OUTPUT ? path.resolve(process.env.NEXORA_SMOKE_OUTPUT) : fs.mkdtempSync(path.join(os.tmpdir(), 'nexora-smoke-'));
fs.mkdirSync(output, { recursive: true });
const report = path.join(output, 'report.json');
fs.rmSync(report, { force: true });
const sockets = new Set();
const server = http.createServer((_req, res) => { res.writeHead(404).end(); });
server.on('upgrade', (req, socket) => {
  const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  sockets.add(socket);
  socket.on('data', () => {});
  socket.on('error', () => socket.destroy());
  socket.on('close', () => sockets.delete(socket));
});
await new Promise((resolve, reject) => { server.on('error', reject); server.listen(0, '127.0.0.1', resolve); });
const ticks = setInterval(() => {
  const quote = Buffer.from(JSON.stringify({ type: 'ticker', product_id: 'BTC-USD', price: '67844', best_bid: '67843', best_ask: '67845', time: new Date().toISOString() }));
  for (const socket of sockets) socket.write(Buffer.concat([Buffer.from([0x81, 126, quote.length >> 8, quote.length & 255]), quote]));
}, 250);
const args = process.argv[2] ? [] : [root];
if (wine || process.env.NEXORA_SMOKE_NO_SANDBOX === '1') args.push('--no-sandbox', '--disable-gpu');
const child = spawn(wine || executable, wine ? [executable, ...args] : args, {
  cwd: root, stdio: 'inherit', windowsHide: false,
  env: { ...process.env, SUPABASE_DB_URL: '', DASH0_AUTH_TOKEN: '', DASH0_OTEL_COLLECTOR_BASE_URL: '',
    NEXORA_DESKTOP_SMOKE_REPORT: wine ? `Z:${report.replaceAll('/', '\\')}` : report,
    NEXORA_DESKTOP_SMOKE_LIVE: '1', MARKET_DATA_FEEDS: 'coinbase:BTC-USD', MARKET_DATA_LIVE_MAX_AGE_MS: '5000',
    MARKET_DATA_COINBASE_WS_URL: `ws://127.0.0.1:${server.address().port}` },
});
try {
  const result = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { child.kill(); reject(new Error('Desktop smoke exceeded 100 seconds.')); }, 100_000);
    child.once('error', error => { clearTimeout(timeout); reject(error); });
    child.once('exit', (code, signal) => { clearTimeout(timeout); resolve({ code, signal }); });
  });
  const details = fs.existsSync(report) ? JSON.parse(fs.readFileSync(report, 'utf8')) : null;
  console.log(JSON.stringify({ result, details }, null, 2));
  assert.equal(result.code, 0, 'Electron did not exit successfully');
  assert.equal(details?.ok, true, 'Renderer and market data smoke failed');
  assert.equal(details?.isPackaged, Boolean(process.argv[2]), 'Expected the packaged app when given its executable');
  assert.equal(details?.platform, wine ? 'win32' : process.platform);
  console.log(`NEXORA desktop smoke passed; report: ${report}`);
} finally {
  clearInterval(ticks);
  for (const socket of sockets) socket.destroy();
  server.close();
  const startup = path.join(output, 'nexora-smoke-profile', 'startup.log');
  if (fs.existsSync(startup)) console.log(fs.readFileSync(startup, 'utf8').slice(-5500));
}
