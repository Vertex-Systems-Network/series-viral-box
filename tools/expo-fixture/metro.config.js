const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const repoRoot = path.resolve(projectRoot, '../..');
const config = getDefaultConfig(projectRoot);
config.watchFolders = [
  path.resolve(repoRoot, 'apps/mobile'),
  path.resolve(repoRoot, 'apps/catalog-client'),
];

module.exports = config;
