import type { APIRoute } from 'astro';
import source from '../../content/docs/docs/getting-started/agent-onboarding.md?raw';

// The file the agent prompt points at: https://labcoat.sh/agent-onboarding/SKILL.md.
// It is the "Start with an agent" docs page, so people read the same procedure
// their agent follows. The page's opening, which shows people the prompt, is
// left out; the procedure starts at its first heading. Agents fetch this
// with curl or a fetch tool, so site-relative links are made absolute.
const marker = '## How to use this procedure';
const start = source.indexOf(marker);
if (start === -1) {
  throw new Error(`agent-onboarding.md must contain "${marker}"`);
}

const procedure = source
  .slice(start)
  .replace(/\]\(\/(?!\/)/g, '](https://labcoat.sh/')
  .trim();

const body = `---
name: labcoat-onboarding
description: Install Labcoat, the Rust-native CLI for Alkanes smart contracts, and take its Counter starter through one increment on Labcoat Network, a local Bitcoin regtest. Use when asked to install or set up Labcoat, or to start a first Labcoat project.
---

# Set up Labcoat with your coding agent

This is a procedure for a coding agent with a terminal. People can read it at
https://labcoat.sh/docs/getting-started/agent-onboarding/.

${procedure}
`;

export const GET: APIRoute = () =>
  new Response(body, {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
