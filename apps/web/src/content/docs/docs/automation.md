---
title: Automation, CI, and MCP
description: Control Labcoat through JSON envelopes, GitHub Actions CI pipelines, MCP tools, and machine-readable documentation.
---

Labcoat treats automation as a public interface rather than a shell-screen
scraping exercise.

## JSON mode

Every command accepts `--json` and emits exactly one envelope on stdout. Logs
and progress stay on stderr.

```bash
labcoat status --json
labcoat deploy --json
```

```json
{
  "ok": false,
  "command": "deploy",
  "schema": "labcoat/v1/error",
  "error": {
    "code": "WALLET_MISSING",
    "message": "no wallet keystore exists at .../wallets/signet.json",
    "hint": "run `labcoat up` for Labcoat Network's built-in wallet, or `labcoat wallet init` to create one"
  }
}
```

An envelope being printed produces exit code 0, even when `ok` is false. Read
the envelope rather than inferring application success from the process code.

Two commands also report through the exit code, so a pipeline can gate on
them directly:

- `labcoat up --ci` always prints one envelope, and exits non-zero unless
  Labcoat Network is ready and its built-in wallet is funded.
- `labcoat doctor` exits non-zero when any check fails. Its envelope is still
  `ok: true`, because the diagnosis itself succeeded; the failures are the
  entries of `result.checks` whose `status` is `fail`.

```bash
labcoat up --ci && labcoat test --json | jq -e .ok
```

For every other command, check `.ok`, for example with `jq -e .ok`.

When a public-network confirmation wait ends on timeout or Ctrl-C, a
`call` or `deploy --wasm` can return `result.confirmation: "pending"`.
A deployment script returns `result.awaitingConfirmation` with the step name
and transaction ID. Both results have exit code 0 in JSON mode. Check those
fields before running a command that depends on the transaction. Running the
deployment script again waits for its recorded transaction and resumes it.
In human-readable mode, `call` and `deploy` exit with code 3 in this situation.

## MCP mode

```bash
labcoat mcp serve
```

The stdio MCP server exposes Labcoat Network, wallet, build, test, deployment
plan, deploy, and import, call, simulation, trace, balance, atomic exchange,
durable state, and web generation tools, using the same typed operations as
the CLI.

### Connect an MCP client

Run the server from your Labcoat project directory (or point the client's
working directory there) so it discovers `labcoat.toml`, `deploy.rs`, and
`labcoat.lock`.

**Claude Code:**

```bash
claude mcp add labcoat -- labcoat mcp serve
```

**Cursor, Codex, or any JSON `mcpServers` host:**

```json
{
  "mcpServers": {
    "labcoat": {
      "command": "labcoat",
      "args": ["mcp", "serve"]
    }
  }
}
```

### MCP safety boundaries

- `plan`, `simulate`, `trace`, `balance`, `abi_fetch`, `abi_verify`,
  `network_status`, `network_logs`, `wallet_addresses`, `wallet_utxos`,
  `state_list`, `state_show`, and `generate_web` never broadcast transactions.
- `deploy` accepts `dryRun: true` to return the plan without signing, and
  refuses to sign on public networks unless the server was started with
  `labcoat --yes mcp serve`. Keep `--yes` off unless you intentionally want
  unattended public-network broadcasts.
- `wallet_init` redacts freshly generated mnemonics unless `showMnemonic: true`
  is explicitly passed.

Pin the Labcoat version used by an agent. The public website tracks current
`main`; `labcoat docs --llm` is the installed-version authority.

## CI pipelines (GitHub Actions)

Pin the CLI version, install the WebAssembly C compiler and `protoc`, cache
both Cargo artifacts and Labcoat's versioned runtime directory, and run native
and end-to-end tests:

```yaml
name: Contracts CI

on:
  pull_request:
  push:
    branches: [main]

env:
  LABCOAT_VERSION: "0.5.0"

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Install compilation prerequisites
        run: sudo apt-get update && sudo apt-get install -y clang wasi-libc protobuf-compiler

      - name: Install pinned Labcoat CLI
        run: |
          curl -fsSL https://labcoat.sh/install | sh -s -- "$LABCOAT_VERSION"
          echo "$HOME/.local/bin" >> "$GITHUB_PATH"

      - name: Cache Cargo and Labcoat runtime bundle
        uses: actions/cache@v4
        with:
          path: |
            ~/.cargo/bin
            ~/.cargo/registry/index
            ~/.cargo/registry/cache
            ~/.cargo/git/db
            target
            ~/.local/share/labcoat/runtimes
          key: labcoat-${{ env.LABCOAT_VERSION }}-${{ runner.os }}-${{ hashFiles('Cargo.lock', 'rust-toolchain.toml') }}
          restore-keys: |
            labcoat-${{ env.LABCOAT_VERSION }}-${{ runner.os }}-

      - name: Run native contract tests
        run: labcoat test --json | jq -e .ok

      - name: Run network end-to-end tests
        run: labcoat test --e2e --json | jq -e .ok
```

Tips for CI:

- Use `labcoat up --ci` when a job runs its own shell or browser tests against
  Labcoat Network directly instead of `labcoat test --e2e`; it waits until the
  node and built-in wallet are ready and exits non-zero otherwise.
- `labcoat generate web` reads `labcoat.lock` and `build/*.abi.json` with zero
  network access, so you can verify generated frontend types in CI with
  `labcoat build && labcoat generate web` followed by `tsc --noEmit`.
- For public-network dry runs in pull requests, set `SUBFROST_API_KEY` as a
  repository secret and run `labcoat --network signet plan --json | jq -e .ok`;
  `plan` never loads a wallet or signs.

## Context endpoints

- [`/llms.txt`](/llms.txt) is the concise index.
- [`/llms-full.txt`](/llms-full.txt) contains the full public documentation in
  sidebar reading order.
- Every docs page has a sibling `.md.txt` URL (linked in each page's footer).
- [`/reference/cli.json`](/reference/cli.json) is the structured reference.
- [`/skill.md`](/skill.md) is the canonical workflow for coding agents.
