'use strict';
const fs = require('node:fs');
const path = require('node:path');
const role = process.argv[2];
const entries = { web: 'apps/web/server.js', 'market-data': 'apps/market-data/dist/index.js' };
if (!Object.hasOwn(entries, role)) throw new Error(`Unknown NEXORA service: ${role}`);

// Load the telemetry bootstrap from an explicit, bundled path rather than resolving the workspace
// package by name. A missing bootstrap is a packaging error and must fail loudly, never silently.
const preload = path.join(__dirname, 'telemetry', 'preload.cjs');
if (!fs.existsSync(preload)) throw new Error(`NEXORA telemetry bootstrap is missing: ${preload}`);
require(preload);
require(path.join(__dirname, entries[role]));
