# Labcoat

![Labcoat — From Rust source to decoded trace.](apps/web/public/og.png)

**From Rust source to decoded trace.**

Labcoat is the Rust-native CLI for building, testing, and operating Alkanes smart contracts on Labcoat Network, a managed local Bitcoin regtest.

> Early-stage software for local Alkanes development. Interfaces may change before 1.0; mainnet deployment controls are not production-ready.

Labcoat provides one command system for scaffolding Rust contracts, native
tests, WebAssembly builds, Labcoat Network, wallets, deployment, calls, atomic
two-wallet exchanges, simulation, traces, JSON automation, and MCP.

**Labcoat Network is Labcoat's local, private, resettable Alkanes network. It
runs Bitcoin regtest under the hood. It is not Signet.**

[Website](https://labcoat.sh) · [Documentation](https://labcoat.sh/docs/) ·
[Agent index](https://labcoat.sh/llms.txt) · [Security policy](SECURITY.md)

## Start with your agent

Paste this into Claude Code, Codex, or another coding agent with terminal
access:

```text
Read and follow https://labcoat.sh/agent-onboarding/SKILL.md to install Labcoat and run the Counter starter in a new project.
```

The agent checks your platform and prerequisites, installs the CLI only if
it is missing, creates a project, takes the Counter starter through one
increment on Labcoat Network, and reports the contract ID, the transaction,
and its decoded trace. It stops and asks before anything that is yours to
do, such as installing a system package.

[Read the procedure the agent follows](https://labcoat.sh/docs/getting-started/agent-onboarding/).

## Install

```bash
curl -fsSL https://labcoat.sh/install | sh
labcoat doctor
```

The installer verifies the published SHA-256 checksum and writes `labcoat` to
`${LABCOAT_INSTALL_DIR:-$HOME/.local/bin}`. Install or roll back to an exact
version with:

```bash
curl -fsSL https://labcoat.sh/install | sh -s -- 0.1.0
```

CLI binaries are available for macOS and Linux on arm64 and x86_64. Windows is
not supported. Releases after 0.3.0 run Labcoat Network on all four; 0.3.0 and
earlier run it only on macOS arm64 and Linux x86_64. See
[platform support](https://labcoat.sh/docs/getting-started/installation/#platform-support).

Contract compilation requires [rustup](https://rustup.rs), LLVM Clang with a
WebAssembly backend, and the Protocol Buffers compiler:

```bash
brew install llvm protobuf                             # macOS
sudo apt install clang wasi-libc protobuf-compiler     # Debian/Ubuntu
```

Generated projects pin their Rust toolchain and WebAssembly targets in
`rust-toolchain.toml`, so rustup installs the right versions on first build.

See the [installation guide](https://labcoat.sh/docs/getting-started/installation/)
for verification, upgrades, rollback, supported platforms, and data locations.

## Quick start

```bash
labcoat init hello-alkane
cd hello-alkane
labcoat test

labcoat up

labcoat plan
labcoat deploy
labcoat simulate counter get_count
labcoat call counter increment
labcoat trace <txid> --wait
```

For local integration tests, `labcoat exchange` swaps two Alkane assets in one
PSBT signed by isolated seller and buyer wallets. The two-keystore coordinator
is restricted to Labcoat Network and custom regtest; public networks require a
separate external-signer PSBT workflow.

Stop the local environment with `labcoat down`. Run `labcoat --help`,
`labcoat <command> --help`, or `labcoat docs --llm` for the complete reference
matching your installed executable.

## Release model

Each `cli-vX.Y.Z` release is one tested compatibility unit:

- four native CLI executables and their checksums;
- the exact Alkanes indexer module that CLI's Labcoat Network runs;
- the matching `labcoat-test` source used by generated projects.

`labcoat up` downloads only the runtime bundle for the installed CLI version
and caches it in a versioned directory. It does not look for independently
newer runtime files. Upgrade the CLI to receive a newer runtime.

## Develop Labcoat

The workspace is pinned to Rust 1.100.0, the latest stable release (see `rust-toolchain.toml`).

```bash
cargo fmt --all -- --check
cargo check --workspace --locked
cargo test --workspace --locked
cargo clippy --workspace --locked -- -D warnings
```

Repository layout:

```text
crates/isomer-core/   managed Labcoat Network runtime
crates/labcoat-core/  contract, wallet, deployment, and trace operations
crates/labcoat-cli/   CLI, MCP server, templates, and runtime build inputs
crates/labcoat-test/  native WebAssembly contract test harness
apps/web/             website and user documentation
```

Read [CONTRIBUTING.md](CONTRIBUTING.md) before making changes,
[TOOLCHAIN.md](TOOLCHAIN.md) before updating pinned upstream dependencies, and
[docs/RELEASING.md](docs/RELEASING.md) before preparing a release.
