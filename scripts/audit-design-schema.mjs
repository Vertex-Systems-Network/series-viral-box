import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const file = resolve(process.argv[2] ?? 'docs/design/aud-07-v0.5-draft.json');
const allowedTypes = new Set(['frame', 'rectangle', 'text']);
const errors = [];
const ids = new Set();
const frames = [];
// AUD-07 v0.1 contains seven screens and five named hit-area frames.
const expectedScreenCount = 7;
const expectedHitAreaCount = 5;
const expectedPageCount = 1;
const expectedStateVariantCount = 37;

const contrastChecks = [];
const targetCandidates = [];
const contrastUnassessed = [];

function relativeLuminance(hex) {
  const channels = hex.slice(1).match(/.{2}/g).map(value => parseInt(value, 16) / 255);
  const linear = channels.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(foreground, background) {
  const values = [relativeLuminance(foreground), relativeLuminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

function contains(outer, inner) {
  return [outer.x, outer.y, outer.width, outer.height, inner.x, inner.y, inner.width, inner.height].every(Number.isFinite) &&
    outer.x <= inner.x && outer.y <= inner.y &&
    outer.x + outer.width >= inner.x + inner.width && outer.y + outer.height >= inner.y + inner.height;
}

function inspectContrast(parent, parentPath) {
  if (!Array.isArray(parent.children)) return;

  parent.children.forEach((node, index) => {
    const path = `${parentPath}.children[${index}]`;
    if (node?.type === 'frame') inspectContrast(node, path);
    if (node?.type !== 'text') return;

    // Sibling geometry shares its parent's coordinate space. Prefer the smallest
    // earlier solid rectangle that fully contains the text bounds.
    const backgrounds = parent.children.slice(0, index)
      .filter(candidate => candidate?.type === 'rectangle' && isColor(candidate.fill) && contains(candidate, node))
      .sort((a, b) => (a.width * a.height) - (b.width * b.height));
    const background = backgrounds[0];
    const backgroundColor = background?.fill ?? (parent.type === 'frame' && isColor(parent.fill) ? parent.fill : null);
    const backgroundBasis = background
      ? `inferred sibling rectangle: ${background.name}`
      : backgroundColor ? `inferred frame fill: ${parent.name}` : null;

    if (!isColor(node.color) || !isColor(backgroundColor)) {
      contrastUnassessed.push({ path, id: node.id, reason: 'no usable solid text/background color pair' });
      return;
    }

    const largeText = node.fontSize >= 24 || (node.fontSize >= 18.66 && node.fontWeight >= 700);
    const minimum = largeText ? 3 : 4.5;
    const ratio = contrastRatio(node.color, backgroundColor);
    contrastChecks.push({
      path,
      id: node.id,
      text: node.text,
      foreground: node.color,
      background: backgroundColor,
      backgroundBasis,
      ratio: Number(ratio.toFixed(2)),
      minimum,
      result: ratio >= minimum ? 'pass' : 'review',
    });
  });
}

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

  const lowerName = typeof node.name === 'string' ? node.name.toLowerCase() : '';
  if (lowerName.includes('hit area') || lowerName.includes('action button') || lowerName.endsWith(' input')) {
    const meetsMinimum = Number.isFinite(node.width) && Number.isFinite(node.height) && node.width >= 44 && node.height >= 44;
    targetCandidates.push({ path, id: node.id, name: node.name, width: node.width, height: node.height, result: meetsMinimum ? 'pass' : 'review' });
    if (!meetsMinimum) issue(path, 'named control target must be at least 44 × 44 px');
  }

  if (parent?.type === 'frame' && geometryKeys.every(key => Number.isFinite(node[key]))) {
    if (node.x < 0 || node.y < 0 || node.x + node.width > parent.width || node.y + node.height > parent.height) {
      issue(path, `node exceeds parent frame bounds (${parent.name})`);
    }
  }

  if (node.type === 'frame') {
    if (node.layoutDirection !== undefined && !['ltr', 'rtl'].includes(node.layoutDirection)) issue(path, 'layoutDirection must be ltr or rtl');
    if (!isColor(node.fill)) issue(path, 'frame fill must be a six-digit hex color');
    if (!Array.isArray(node.children)) issue(path, 'frame children must be an array');
    frames.push(node);
  } else if (node.type === 'rectangle') {
    if (!isColor(node.fill)) issue(path, 'rectangle fill must be a six-digit hex color');
  } else if (node.type === 'text') {
    if (node.textDirection !== undefined && !['ltr', 'rtl'].includes(node.textDirection)) issue(path, 'textDirection must be ltr or rtl');
    if (node.textAlign !== undefined && !['left', 'center', 'right'].includes(node.textAlign)) issue(path, 'textAlign must be left, center or right');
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

const screens = frames.filter(frame => !frame.name.toLowerCase().includes('hit area') && !frame.name.toLowerCase().startsWith('state variant ·'));
const stateVariants = frames.filter(frame => frame.name.toLowerCase().startsWith('state variant ·'));
const hitAreas = frames.filter(frame => frame.name.toLowerCase().includes('hit area'));
if (screens.length !== expectedScreenCount) issue('pages', `expected ${expectedScreenCount} main screens, found ${screens.length}`);
if (hitAreas.length !== expectedHitAreaCount) issue('pages', `expected ${expectedHitAreaCount} hit-area frames, found ${hitAreas.length}`);
if (stateVariants.length !== expectedStateVariantCount) issue('pages', `expected ${expectedStateVariantCount} state-variant frames, found ${stateVariants.length}`);

const contrastPage = document?.pages?.[0];
if (contrastPage) inspectContrast(contrastPage, 'pages[0]');
const contrastReview = contrastChecks.filter(check => check.result === 'review');
const targetReview = targetCandidates.filter(target => target.result === 'review');

const result = {
  file,
  schemaVersion: document?.schemaVersion ?? null,
  canvasNodeCount: ids.size - (document?.pages?.length ?? 0),
  mainScreens: screens.length,
  hitAreaFrames: hitAreas.length,
  stateVariantFrames: stateVariants.length,
  errors,
  targetGeometry: {
    namedControlCandidates: targetCandidates.length,
    meeting44pxMinimum: targetCandidates.length - targetReview.length,
    below44pxMinimum: targetReview,
    method: 'Checks geometry for nodes named hit area, action button or input; does not confirm rendered or complete touch regions.',
  },
  inferredContrast: {
    checks: contrastChecks.length,
    passing: contrastChecks.length - contrastReview.length,
    needsReview: contrastReview,
    unassessed: contrastUnassessed,
    method: 'Schema geometry and solid fills only; background mapping is inferred, not screenshot-verified.',
    visualAcceptance: 'not evaluated by this structural audit',
  },
  visualAcceptance: 'not evaluated by this structural audit',
};
console.log(JSON.stringify(result, null, 2));
if (errors.length) process.exitCode = 1;
