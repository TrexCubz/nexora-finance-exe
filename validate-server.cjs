// Verifies a staged or packaged NEXORA server directory contains everything the two services need.
// Usage: node scripts/validate-server.cjs <server-dir>   (also required() by prepare-desktop and after-pack)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

const REQUIRED_FILES = [
  'desktop-service.cjs',
  'apps/web/server.js',
  'apps/web/.next/static',
  'apps/market-data/dist/index.js',
  'telemetry/preload.cjs',
  'telemetry/instrumentation-config.cjs',
  'telemetry/package.json',
  'telemetry/dist/index.js',
  'node_modules/@nexora/telemetry/package.json',
  'node_modules/@nexora/telemetry/dist/index.js',
  'node_modules/next/package.json',
  'node_modules/pg/package.json',
  'node_modules/pino/package.json',
  'node_modules/@dash0/opentelemetry/package.json',
];
const RESOLVABLE = ['@nexora/telemetry', '@nexora/telemetry/preload.cjs', '@dash0/opentelemetry', '@opentelemetry/api', 'pino', 'pg', 'next'];

function validateServer(dir) {
  const root = path.resolve(dir);
  const problems = [];
  for (const file of REQUIRED_FILES) {
    if (!fs.existsSync(path.join(root, file))) problems.push(`missing file: ${file}`);
  }
  if (!problems.length) {
    const staged = createRequire(path.join(root, 'desktop-service.cjs'));
    for (const request of RESOLVABLE) {
      try {
        if (!staged.resolve(request).startsWith(root + path.sep)) problems.push(`resolves outside the bundle: ${request}`);
      } catch (error) { problems.push(`cannot resolve ${request}: ${error.code || error.message}`); }
    }
    // The telemetry bootstrap must load from the explicit bundled path, with every dependency available.
    try {
      const probe = require('node:child_process').spawnSync(process.execPath, ['-e',
        `process.env.DASH0_DISABLE='true';require(${JSON.stringify(path.join(root, 'telemetry', 'preload.cjs'))});`],
        { cwd: root, encoding: 'utf8', env: { ...process.env, NODE_OPTIONS: '', DASH0_AUTH_TOKEN: '', OTEL_EXPORTER_OTLP_HEADERS: '' } });
      if (probe.status !== 0) problems.push(`telemetry/preload.cjs failed to load: ${(probe.stderr || '').trim().split('\n').slice(0, 4).join(' | ')}`);
    } catch (error) { problems.push(`telemetry probe failed: ${error.message}`); }
  }
  for (const entry of fs.existsSync(root) ? fs.readdirSync(root, { recursive: true }) : []) {
    if (/(^|[\\/])(?:\.env(?:\..*)?|\.npmrc|[^\\/]*\.(?:pem|key|pfx|p12))$/i.test(String(entry))) problems.push(`private file bundled: ${entry}`);
  }
  if (problems.length) throw new Error(`NEXORA server bundle is invalid (${root}):\n - ${problems.join('\n - ')}`);
  return true;
}

module.exports = { validateServer };
if (require.main === module) {
  try { validateServer(process.argv[2] || path.resolve(__dirname, '..', 'release-server')); console.log('NEXORA server bundle OK.'); }
  catch (error) { console.error(error.message); process.exit(1); }
}
