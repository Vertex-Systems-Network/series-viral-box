import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const file = resolve(process.argv[2] ?? 'docs/design/aud-07-v0.1.json');
const allowedTypes = new Set(['frame', 'rectangle', 'text']);
const errors = [];
const ids = new Set();
const frames = [];
// AUD-07 v0.1 contains seven screens and five named hit-area frames.
const expectedScreenCount = 7;
const expectedHitAreaCount = 5;
const expectedPageCount = 1;

function issue(path, message) {
  errors.push({ path, message });
}

function hasText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isColor(value) {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
}

function walk(node, path, parent = null) {
  if (!node || typeof node !== 'object' || Array.isArray(node)) {
    issue(path, 'node must be an object');
    return;
  }

  if (!hasText(node.id)) issue(path, 'id is required');
  else if (ids.has(node.id)) issue(path, `duplicate id: ${node.id}`);
  else ids.add(node.id);
  if (!hasText(node.name)) issue(path, 'name is required');

  if (path.startsWith('pages[') && parent === null) {
    if (!Array.isArray(node.children)) issue(path, 'page children must be an array');
    else node.children.forEach((child, index) => walk(child, `${path}.children[${index}]`, node));
    return;
  }

  if (!allowedTypes.has(node.type)) {
    issue(path, `unsupported node type: ${String(node.type)}`);
    return;
  }

  const geometryKeys = ['x', 'y', 'width', 'height'];
  for (const key of geometryKeys) {
    if (!Number.isFinite(node[key])) issue(path, `${key} must be finite`);
  }
  if ((Number.isFinite(node.x) && node.x < 0) || (Number.isFinite(node.y) && node.y < 0)) {
    issue(path, 'x and y coordinates must be nonnegative');
  }
  if (Number.isFinite(node.width) && node.width <= 0) issue(path, 'width must be positive');
  if (Number.isFinite(node.height) && node.height <= 0) issue(path, 'height must be positive');

  if (parent?.type === 'frame' && geometryKeys.every(key => Number.isFinite(node[key]))) {
    if (node.x < 0 || node.y < 0 || node.x + node.width > parent.width || node.y + node.height > parent.height) {
      issue(path, `node exceeds parent frame bounds (${parent.name})`);
    }
  }

  if (node.type === 'frame') {
    if (!isColor(node.fill)) issue(path, 'frame fill must be a six-digit hex color');
    if (!Array.isArray(node.children)) issue(path, 'frame children must be an array');
    frames.push(node);
    if (node.name.toLowerCase().includes('hit area') &&
        (node.width < 44 || node.height < 44)) issue(path, 'hit-area frame must be at least 44 × 44 px');
  } else if (node.type === 'rectangle') {
    if (!isColor(node.fill)) issue(path, 'rectangle fill must be a six-digit hex color');
  } else if (node.type === 'text') {
    if (!hasText(node.text)) issue(path, 'text content is required');
    if (!Number.isFinite(node.fontSize) || node.fontSize <= 0) issue(path, 'fontSize must be positive');
    if (!Number.isFinite(node.fontWeight) || node.fontWeight < 100 || node.fontWeight > 900) {
      issue(path, 'fontWeight must be between 100 and 900');
    }
    if (!isColor(node.color)) issue(path, 'text color must be a six-digit hex color');
  }

  if (Array.isArray(node.children)) {
    node.children.forEach((child, index) => walk(child, `${path}.children[${index}]`, node));
  }
}

let document;
try {
  document = JSON.parse(await readFile(file, 'utf8'));
} catch (error) {
  console.error(`Cannot read design schema ${file}: ${error.message}`);
  process.exit(2);
}

if (document?.schemaVersion !== '1.0') issue('$', 'schemaVersion must be "1.0"');
if (!hasText(document?.name)) issue('$', 'document name is required');
if (!Array.isArray(document?.pages) || document.pages.length === 0) issue('$', 'pages must be a nonempty array');
else if (document.pages.length !== expectedPageCount) issue('$', `expected ${expectedPageCount} page, found ${document.pages.length}`);
else document.pages.forEach((page, index) => walk(page, `pages[${index}]`));

const screens = frames.filter(frame => !frame.name.toLowerCase().includes('hit area'));
const hitAreas = frames.filter(frame => frame.name.toLowerCase().includes('hit area'));
if (screens.length !== expectedScreenCount) issue('pages', `expected ${expectedScreenCount} main screens, found ${screens.length}`);
if (hitAreas.length !== expectedHitAreaCount) issue('pages', `expected ${expectedHitAreaCount} hit-area frames, found ${hitAreas.length}`);

const result = {
  file,
  schemaVersion: document?.schemaVersion ?? null,
  canvasNodeCount: ids.size - (document?.pages?.length ?? 0),
  mainScreens: screens.length,
  hitAreaFrames: hitAreas.length,
  errors,
  visualAcceptance: 'not evaluated by this structural audit',
};
console.log(JSON.stringify(result, null, 2));
if (errors.length) process.exitCode = 1;
