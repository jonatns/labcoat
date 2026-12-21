import type { APIRoute } from 'astro';
import brand from '../../../../brand.json';

const body = `# ${brand.name}

> ${brand.description}

${brand.maturityNotice}

${brand.docsChannelNotice}

Canonical site: https://labcoat.sh
Source: https://github.com/jonatns/labcoat

## Start here
- [Overview](https://labcoat.sh/docs/): Product model and supported interface
- [Playground](https://labcoat.sh/docs/playground/): Run examples in a browser, compile Rust and deploy on regtest and export a project
- [Installation](https://labcoat.sh/docs/getting-started/installation/): Native macOS and Linux installation
- [Quick start](https://labcoat.sh/docs/getting-started/quickstart/): Empty directory to decoded trace
- [Agent onboarding](https://labcoat.sh/agent-onboarding/SKILL.md): The procedure a coding agent follows to install Labcoat, create a project, and run the Counter starter through one increment. The prompt that points an agent at it: https://labcoat.sh/agent-prompt.txt
- [Core concepts](https://labcoat.sh/docs/getting-started/concepts/): Alkanes mental model for Rust developers (IDs, protostones, UTXOs, ABIs, and state files)

## Tutorials
- [Your first contract](https://labcoat.sh/docs/tutorials/first-contract/): Read the starter Counter, deploy and call it, then add a method
- [A web app](https://labcoat.sh/docs/tutorials/web-app/): Show a contract's state in a browser page and change it with a signed transaction, with no wallet extension
- [Tokens and exchanges](https://labcoat.sh/docs/tutorials/token-exchange/): Write a token, deploy two copies with deploy.rs, and swap atomically
- [An NFT collection with orbitals](https://labcoat.sh/docs/tutorials/orbitals/): Mint each NFT as an Alkane of its own by cloning an orbital template, then inspect, transfer, and test it
- [An upgradeable contract](https://labcoat.sh/docs/tutorials/upgradeable-contract/): Put a contract behind a beacon proxy and upgrade it

## Contracts and deployments
- [Projects and configuration](https://labcoat.sh/docs/projects-configuration/): Layout, settings precedence, .env, and state files
- [Labcoat Network and wallets](https://labcoat.sh/docs/labcoat-network/): Local chain lifecycle, wallets, snapshots, and upgrades
- [Contracts](https://labcoat.sh/docs/contracts/): Authoring contracts, shared libraries, builds, deploys, calls, and traces
- [Testing](https://labcoat.sh/docs/testing/): Native WASIp1 host tests (\`labcoat test\`) and isolated network e2e tests (\`labcoat test --e2e\`)
- [Deployment scripts](https://labcoat.sh/docs/deployments/): deploy.rs, plan/deploy/import, upgradeable contracts, and run files
- [Deployment state](https://labcoat.sh/docs/deployment-state/): Durable per-environment deployment history

## Web, exchanges, and operations
- [Deploy to signet](https://labcoat.sh/docs/deploy-to-signet/): Signet wallet, funding, the Subfrost API key in .env, plan and deploy, and the web app
- [Atomic exchanges](https://labcoat.sh/docs/exchanges/): Two-wallet asset swaps and the PSBT ceremony
- [Web apps](https://labcoat.sh/docs/web-apps/): Generate a TypeScript client for contract reads and wallet-signed writes
- [Wallet integrations](https://labcoat.sh/docs/web-wallets/): Wallet library recipes, separate PSBT signing, and signet verification
- [Automation, CI, and MCP](https://labcoat.sh/docs/automation/): JSON envelopes, GitHub Actions CI, and MCP client setup

## Reference
- [CLI reference](https://labcoat.sh/docs/reference/cli/)
- [JSON-RPC and dev signer](https://labcoat.sh/docs/reference/rpc/)
- [Protocol reference](https://labcoat.sh/docs/reference/protocol/)
- [Errors and recovery](https://labcoat.sh/docs/reference/errors/)
- [Stability and releases](https://labcoat.sh/docs/reference/stability/)
- [Machine-readable CLI reference](https://labcoat.sh/reference/cli.json)
- [Agent skill](https://labcoat.sh/skill.md)
- [Full documentation corpus](https://labcoat.sh/llms-full.txt)

## Conventions
- Prefer \`labcoat mcp serve\` when the host supports MCP.
- Otherwise pass \`--json\` and read the single \`labcoat/v1/*\` envelope on stdout.
- Never put mnemonics or passphrases on argv or in \`labcoat.toml\`.
- Run \`labcoat docs --llm\` for the reference embedded in the installed binary.
`;

export const GET: APIRoute = () =>
  new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
