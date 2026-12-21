import type { APIRoute } from 'astro';
import brand from '../../../../brand.json';

const modules = import.meta.glob<string>('../content/docs/docs/**/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
});

function stripFrontmatter(markdown: string) {
  return markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
}

// Reading order matches the sidebar so agents ingest overview -> setup ->
// concepts -> tutorials -> guides -> reference rather than alphabetical paths.
const readingOrder = [
  'index',
  'playground',
  'getting-started/installation',
  'getting-started/quickstart',
  'getting-started/agent-onboarding',
  'getting-started/concepts',
  'tutorials/first-contract',
  'tutorials/web-app',
  'tutorials/token-exchange',
  'tutorials/orbitals',
  'tutorials/upgradeable-contract',
  'projects-configuration',
  'labcoat-network',
  'contracts',
  'testing',
  'deployments',
  'deployment-state',
  'deploy-to-signet',
  'exchanges',
  'web-apps',
  'web-wallets',
  'automation',
  'reference/cli',
  'reference/rpc',
  'reference/protocol',
  'reference/errors',
  'reference/stability',
];

const rank = (path: string) => {
  const slug = path.replace('../content/docs/docs/', '').replace(/\.md$/, '');
  const index = readingOrder.indexOf(slug);
  return index === -1 ? readingOrder.length : index;
};

const body = Object.entries(modules)
  .sort(([left], [right]) => rank(left) - rank(right) || left.localeCompare(right))
  .map(([path, markdown]) => {
    const slug = path.replace('../content/docs/docs/', '').replace(/\.md$/, '');
    return `<!-- source: https://labcoat.sh/docs/${slug === 'index' ? '' : `${slug}/`} -->\n\n${stripFrontmatter(markdown).trim()}`;
  })
  .join('\n\n---\n\n');

export const GET: APIRoute = () =>
  new Response(`# ${brand.name} — ${brand.tagline}\n\n${brand.description}\n\n${brand.maturityNotice}\n\n${brand.docsChannelNotice}\n\n${body}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
