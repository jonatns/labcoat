# Labcoat contributor and design documentation

This directory holds contributor guides, architecture decision records, design
notes, and standalone example scripts. For **user documentation** (tutorials,
guides, CLI reference, and agent onboarding), see
[labcoat.sh/docs/](https://labcoat.sh/docs/) or edit the source pages under
[`apps/web/src/content/docs/`](../apps/web/src/content/docs/).

## Start here

- [README and quick start](../README.md)
- [Releasing Labcoat](RELEASING.md)
- [Durable state (Milestone 1, shipped for local development)](STATE.md)
- [Durable state design (later milestones proposed)](DURABLE-STATE-PLAN.md)
- [Toolchain and upstream pins](../TOOLCHAIN.md)
- [ADR 0001: an Alkanes development runtime](adr/0001-alkanes-development-runtime.md)
- [Agent workflow](../skills/SKILL.md)

For the complete command and protocol reference, run:

```bash
labcoat docs --llm
```

## Architecture

```text
crates/isomer-core   Labcoat Network lifecycle: runtime asset, process, faucet
crates/labcoat-core  contract toolkit on pinned alkanes-rs
crates/labcoat-cli   CLI, JSON envelopes, and MCP server
crates/labcoat-deploy deployment script API
crates/labcoat-test  native WebAssembly contract test harness
crates/labcoat-runtime Labcoat Network: chain, validation, Alkanes indexer host, JSON-RPC
```

The `labcoat` binary is the supported public interface to these crates.
