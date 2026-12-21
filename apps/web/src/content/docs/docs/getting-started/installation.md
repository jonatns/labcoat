---
title: Installation
description: Install the Labcoat CLI, compilation prerequisites, and its matching managed runtime.
---

[Try Labcoat in your browser](https://play.labcoat.sh/?example=counter&mode=browser) before installing anything.
The [Playground guide](/docs/playground/) covers the four examples and how to export a project.

Install the latest stable `labcoat` release on macOS or Linux (arm64 and x86_64; Windows is not supported):

```bash
curl -fsSL https://labcoat.sh/install | sh
```

The installer selects the latest `cli-v*` release, verifies its published
SHA-256 checksum (requiring `sha256sum` or `shasum`), and writes `labcoat` to
`${LABCOAT_INSTALL_DIR:-$HOME/.local/bin}`. If downloading or verification
fails, it exits without replacing any existing executable.

If your environment requires inspecting the script before running it:

```bash
curl -fsSL https://labcoat.sh/install -o /tmp/install-labcoat.sh
less /tmp/install-labcoat.sh
sh /tmp/install-labcoat.sh
```

If `$HOME/.local/bin` is not on your `PATH`, the installer prints the exact
`export` command to add.

## Compilation prerequisites

Compiling contracts requires [rustup](https://rustup.rs), LLVM Clang with a
WebAssembly backend, and the Protocol Buffers compiler (`protoc`), which the
Alkanes support crates run at build time:

```bash
# macOS
brew install llvm protobuf

# Debian or Ubuntu
sudo apt install clang wasi-libc protobuf-compiler
```

You do not need to install a specific Rust version or WebAssembly target by
hand. `labcoat init` writes a `rust-toolchain.toml` pinning the Rust release
Labcoat is tested with, and `rustup` installs that toolchain with the
`wasm32-unknown-unknown` and `wasm32-wasip1` targets on the first build. Commit
`rust-toolchain.toml` so every machine and CI job builds identical bytecode.

Verify your toolchain:

```bash
labcoat doctor
```

:::note[Before your first `labcoat up`]
`labcoat doctor` warns on `runtime bundle` and `wallet` until you run
`labcoat up` for the first time. Your toolchain checks (`cargo`, `rustup`,
`wasm C compiler`, and `protoc`) should all pass.
:::

## Platform support

The CLI builds, tests, and deploys contracts on all four supported platforms.
Local Labcoat Network support depends on the release:

| Platform | CLI | Labcoat Network (0.3.0 and earlier) | Labcoat Network (later releases) |
| --- | --- | --- | --- |
| macOS arm64 | Yes | Yes | Yes |
| macOS x86_64 | Yes | No | Yes |
| Linux x86_64 | Yes | Yes | Yes |
| Linux arm64 | Yes | No | Yes |

Releases up to 0.3.0 ran Labcoat Network on a downloaded `qubitcoind` binary
(published for two platforms). Later releases run it inside the `labcoat`
executable across all four platforms. Run `labcoat --version` to check your
release, and `labcoat docs --llm` for the reference matching it. See
[Upgrading from a Qubitcoin-based release](/docs/labcoat-network/#upgrading-from-a-qubitcoin-based-release)
if you are migrating from 0.3.0.

## CLI and runtime versions

Each CLI release owns one exact runtime bundle. On the first `labcoat up`,
Labcoat downloads `runtime-manifest.json` and the Alkanes indexer module
(`alkanes.wasm`) from the matching `cli-vX.Y.Z` GitHub release:

- macOS: `~/Library/Application Support/Labcoat/runtimes/cli-vX.Y.Z/`
- Linux: `${XDG_DATA_HOME:-$HOME/.local/share}/labcoat/runtimes/cli-vX.Y.Z/`

Once verified and cached locally, normal commands never check GitHub for a
newer runtime. Upgrading the CLI selects the new versioned bundle; earlier
directories stay on disk for rollback and are never deleted automatically.

Run `labcoat binaries --verbose` to inspect active paths, or pass
`--no-download` to `labcoat up` to require an already-cached bundle.

## Install a specific version

Pin an exact version in CI, containers, and reproducible setup scripts:

```bash
curl -fsSL https://labcoat.sh/install | sh -s -- X.Y.Z
```

The website tracks `main` and may document changes ahead of a pinned release;
`labcoat docs --llm` is the authoritative reference for the installed version.

## Verify artifact provenance

GitHub publishes build-provenance attestations for every CLI and runtime asset.
With the [GitHub CLI](https://cli.github.com/):

```bash
gh release download cli-vX.Y.Z --repo jonatns/labcoat --pattern 'labcoat-*'
gh attestation verify ./labcoat-* --repo jonatns/labcoat
```

The installer checks the CLI SHA-256 checksum automatically, and runtime
downloads are verified against the exact release manifest before use.

## Upgrade or roll back

Re-run the installer to atomically replace the executable:

```bash
# Upgrade to the latest stable release
curl -fsSL https://labcoat.sh/install | sh

# Roll back to a known version
curl -fsSL https://labcoat.sh/install | sh -s -- X.Y.Z
```

Confirm the active binary:

```bash
command -v labcoat
labcoat --version
labcoat binaries
```

Then align each existing project's `alkanes-rs`, `labcoat-deploy`,
`labcoat-test`, and `rust-toolchain.toml` pins with the installed release:

```bash
labcoat upgrade --dry-run
labcoat upgrade
labcoat test
```

Commit the updated manifests and `Cargo.lock`. `labcoat doctor` flags any pin
that still differs.

## Uninstall

Remove the executable from the install directory:

```bash
rm "$HOME/.local/bin/labcoat"
```

Uninstalling the binary does not delete projects, wallets, chain data, logs, or
cached runtimes. All shared data lives in
[one directory](/docs/labcoat-network/#where-labcoat-keeps-its-data); back up
any keystores you still need under `wallets/` before deleting it. Releases up
to 0.3.0 also wrote an `Isomer` directory beside it, which can be removed too.

## Runtime and security boundaries

:::caution[Local development boundary]
Labcoat Network runs as a local `labcoat node` process serving an
unauthenticated Bitcoin regtest JSON-RPC endpoint on loopback (`127.0.0.1`). It
is not Signet. Keep it local and never use production wallet seed phrases with
Labcoat.

Labcoat is early-stage software for local Alkanes development. Interfaces may
change before 1.0; mainnet deployment controls are not production-ready. Read
the [security policy](https://github.com/jonatns/labcoat/blob/main/SECURITY.md)
and [Stability and releases](/docs/reference/stability/) before relying on it.
:::
