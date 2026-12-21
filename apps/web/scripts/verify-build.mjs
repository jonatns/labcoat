import { access, readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const required = [
  'index.html',
  'docs/index.html',
  'docs/playground/index.html',
  'docs/playground.md.txt',
  'docs/getting-started/quickstart/index.html',
  'docs/getting-started/agent-onboarding/index.html',
  'docs/getting-started/agent-onboarding.md.txt',
  'agent-prompt.txt',
  'agent-onboarding/SKILL.md',
  'docs/index.md.txt',
  'llms.txt',
  'llms-full.txt',
  'reference/cli.json',
  'skill.md',
  'install',
  'robots.txt',
  'sitemap-index.xml',
  'og.svg',
  'og.png',
];

for (const file of required) await access(path.join(dist, file));

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map((entry) => {
    const target = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(target) : [target];
  }));
  return nested.flat();
}

const files = await walk(dist);
const htmlFiles = files.filter((file) => file.endsWith('.html'));
const broken = [];

async function exists(relative) {
  const clean = decodeURIComponent(relative.split(/[?#]/)[0]).replace(/^\//, '');
  const candidates = clean.endsWith('/')
    ? [path.join(clean, 'index.html')]
    : [clean, `${clean}.html`, path.join(clean, 'index.html')];
  for (const candidate of candidates) {
    try { await access(path.join(dist, candidate)); return true; } catch { /* try next */ }
  }
  return false;
}

for (const file of htmlFiles) {
  const html = await readFile(file, 'utf8');
  for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const href = match[1];
    if (/^(?:https?:|mailto:|tel:|#|data:)/.test(href)) continue;
    const resolved = href.startsWith('/')
      ? href
      : `/${path.relative(dist, path.resolve(path.dirname(file), href))}`;
    if (!(await exists(resolved))) broken.push(`${path.relative(dist, file)} -> ${href}`);
  }
}

if (broken.length) {
  throw new Error(`Broken local references:\n${broken.join('\n')}`);
}

// One prompt, wherever it appears. The home page and /agent-prompt.txt are
// rendered from src/agent-prompt.txt; the README and the agent guide repeat
// it for people who arrive there, so check those copies against the source.
const normalize = (text) => text.replace(/\s+/g, ' ').trim();
const prompt = normalize(await readFile(path.join(root, 'src/agent-prompt.txt'), 'utf8'));
const served = normalize(await readFile(path.join(dist, 'agent-prompt.txt'), 'utf8'));
if (served !== prompt) {
  throw new Error('dist/agent-prompt.txt does not match src/agent-prompt.txt');
}
const readme = normalize(await readFile(path.resolve(root, '../../README.md'), 'utf8'));
if (!readme.includes(prompt)) {
  throw new Error('README.md does not carry the agent prompt from apps/web/src/agent-prompt.txt verbatim');
}
const guide = normalize(await readFile(path.join(root, 'src/content/docs/docs/getting-started/agent-onboarding.md'), 'utf8'));
if (!guide.includes(prompt)) {
  throw new Error('agent-onboarding.md does not carry the agent prompt from apps/web/src/agent-prompt.txt verbatim');
}

// The prompt is a pointer: every labcoat.sh file it names must be built, and
// the onboarding file must stand alone for an agent that fetches it raw.
for (const match of prompt.matchAll(/https:\/\/labcoat\.sh\/(\S+[^\s.,;:])/g)) {
  await access(path.join(dist, match[1])).catch(() => {
    throw new Error(`The agent prompt names https://labcoat.sh/${match[1]}, which the build does not produce`);
  });
}
const onboarding = await readFile(path.join(dist, 'agent-onboarding/SKILL.md'), 'utf8');
if (!/^---\nname: [a-z-]+\ndescription: .+\n---\n/.test(onboarding)) {
  throw new Error('dist/agent-onboarding/SKILL.md must start with name and description frontmatter');
}
if (/\]\(\/(?!\/)/.test(onboarding)) {
  throw new Error('dist/agent-onboarding/SKILL.md contains a site-relative link; agents fetch it outside the site');
}

const appVercel = JSON.parse(await readFile(path.join(root, 'vercel.json'), 'utf8'));
const hasHostRedirect = (config) => config.redirects?.some((redirect) =>
  redirect.has?.some((condition) => condition.type === 'host'));

if (hasHostRedirect(appVercel)) {
  throw new Error('Host redirects belong in Vercel Domains, not vercel.json.');
}
if (appVercel.outputDirectory !== 'dist') {
  throw new Error('Vercel output directory must be dist relative to apps/web.');
}

console.log(`Verified ${required.length} required outputs and ${htmlFiles.length} HTML files.`);
