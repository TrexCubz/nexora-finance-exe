const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { validateServer } = require('./validate-server.cjs');

const root = path.resolve(__dirname, '..');
const standalone = path.join(root, 'apps', 'web', '.next', 'standalone');
const destination = path.join(root, 'release-server');
const web = path.join(root, 'apps', 'web');
const nextRequire = createRequire(path.join(web, 'package.json'));
const privateFile = /^(?:\.env(?:\..*)?|\.npmrc|.*\.(?:pem|key|pfx|p12))$/i;

function copyFile(source, target) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
}

async function prepare() {
  if (!fs.existsSync(path.join(standalone, 'apps', 'web', 'server.js'))) {
    throw new Error('Next.js standalone server not found. Run npm run build first.');
  }
  fs.rmSync(destination, { recursive: true, force: true });
  fs.cpSync(standalone, destination, { recursive: true, dereference: true, filter: source => !privateFile.test(path.basename(source)) });
  const destWeb = path.join(destination, 'apps', 'web');
  fs.cpSync(path.join(web, '.next', 'static'), path.join(destWeb, '.next', 'static'), { recursive: true });
  fs.cpSync(path.join(web, 'public'), path.join(destWeb, 'public'), { recursive: true });
  copyFile(path.join(__dirname, 'desktop-service.cjs'), path.join(destination, 'desktop-service.cjs'));

  // Next traces only its own entry points. Include the independent feed worker and
  // telemetry preloader too, preserving npm's dependency layout without symlinks.
  const { nodeFileTrace } = nextRequire('next/dist/compiled/@vercel/nft');
  const entries = ['apps/market-data/dist/index.js', 'packages/telemetry/preload.cjs', 'packages/telemetry/dist/index.js'].map(file => path.join(root, file));
  const { fileList } = await nodeFileTrace(entries, { base: root, processCwd: root, mixedModules: true });
  for (const file of fileList) {
    const source = path.resolve(root, file);
    if (!source.startsWith(root + path.sep) || privateFile.test(path.basename(source))) continue;
    if (!fs.existsSync(source) || !fs.statSync(source).isFile()) continue;
    copyFile(source, path.join(destination, file));
  }
  const telemetrySource = path.join(root, 'packages', 'telemetry');
  if (!fs.existsSync(path.join(telemetrySource, 'dist', 'index.js'))) throw new Error('Telemetry is not built. Run npm run build first.');
  // 1) Explicit bootstrap location used by desktop-service.cjs.
  // 2) node_modules/@nexora/telemetry, because application code imports the package by name.
  for (const telemetryPackage of [path.join(destination, 'telemetry'), path.join(destination, 'node_modules', '@nexora', 'telemetry')]) {
    for (const file of ['package.json', 'preload.cjs', 'instrumentation-config.cjs']) copyFile(path.join(telemetrySource, file), path.join(telemetryPackage, file));
    fs.cpSync(path.join(telemetrySource, 'dist'), path.join(telemetryPackage, 'dist'), { recursive: true });
  }
  validateServer(destination);
  console.log(`Packaged Next.js standalone, public assets, and market data worker (${fileList.size} traced files).`);
}

prepare().catch(error => { console.error(error); process.exitCode = 1; });
