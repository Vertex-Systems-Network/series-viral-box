import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { isProviderSource, validate } from './source-registry.mjs';

const identity = row => `${row.source}/${row.key}`;
const normalizeLabel = label => label.normalize('NFKC').toLocaleLowerCase('en').replace(/[^a-z0-9]+/g, '');

export function auditRegistry(registry, requiredIds) {
  validate(registry);
  if (!Array.isArray(requiredIds) || requiredIds.some(id => typeof id !== 'string')) {
    throw new Error('Expected required source identities as a string array');
  }

  const byId = new Map(registry.records.map(row => [identity(row), row]));
  const required = new Set(requiredIds);
  const missing = requiredIds.filter(id => !byId.has(id));
  const unexpected = [...byId.keys()].filter(id => !required.has(id));
  const statusCounts = {};
  const originCounts = {};
  const labelGroups = new Map();

  for (const row of registry.records) {
    statusCounts[row.status] = (statusCounts[row.status] ?? 0) + 1;
    const origin = row.source === 'directory' ? 'discovery-root' : row.source;
    originCounts[origin] = (originCounts[origin] ?? 0) + 1;
    const normalized = normalizeLabel(row.label);
    const group = labelGroups.get(normalized) ?? [];
    group.push(identity(row));
    labelGroups.set(normalized, group);
  }

  const repeatedLabels = [...labelGroups]
    .filter(([, ids]) => ids.length > 1)
    .map(([label, identities]) => ({ normalizedLabel: label, identities }));

  return {
    registered: registry.records.length,
    required: requiredIds.length,
    missing,
    unexpected,
    statuses: statusCounts,
    origins: originCounts,
    discoveryRoots: registry.records.filter(row => !isProviderSource(row)).map(identity),
    repeatedLabels,
    interpretation: 'Repeated labels retain source-specific identities; registry presence does not establish provider identity, inventory completeness, feed qualification, media approval, or distribution rights.',
  };
}

async function main() {
  const [registryPath, requiredPath] = process.argv.slice(2);
  if (!registryPath || !requiredPath) {
    throw new Error('Usage: node scripts/source-registry-audit.mjs REGISTRY REQUIRED_SOURCES');
  }
  const registry = JSON.parse(await readFile(registryPath, 'utf8'));
  const required = JSON.parse(await readFile(requiredPath, 'utf8'));
  if (!Array.isArray(required?.required)) throw new Error('Expected required-sources.json with a required array');
  const report = auditRegistry(registry, required.required);
  console.log(JSON.stringify(report, null, 2));
  if (report.missing.length || report.unexpected.length) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
