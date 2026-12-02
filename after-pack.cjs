// electron-builder silently drops every node_modules directory from extraResources, which left the
// installed app with a server folder that had no dependencies. Copy the staged server ourselves.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { validateServer } = require('./validate-server.cjs');

exports.default = async function afterPack(context) {
  const source = path.resolve(__dirname, '..', 'release-server');
  if (!fs.existsSync(source)) throw new Error('release-server is missing. Run npm run desktop:prepare first.');
  validateServer(source);
  const resources = context.electronPlatformName === 'darwin'
    ? path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`, 'Contents', 'Resources')
    : path.join(context.appOutDir, 'resources');
  const target = path.join(resources, 'server');
  fs.rmSync(target, { recursive: true, force: true });
  fs.cpSync(source, target, { recursive: true, dereference: true });
  validateServer(target);
  console.log(`  • NEXORA server bundle verified in ${target}`);
};
