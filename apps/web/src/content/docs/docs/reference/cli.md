---
title: CLI reference
description: Generated global options, commands, and MCP tool reference for Labcoat.
editUrl: false
---

:::note[Generated reference]
Generated from Labcoat 0.5.0. Run `pnpm sync:web-reference` from the repository root after changing CLI or MCP metadata. For a single self-contained terminal printout matching your installed release, run `labcoat docs --llm`.
:::

Labcoat is the Rust-native CLI for building, testing, and operating Alkanes smart contracts on Labcoat Network, a managed local Bitcoin regtest.

## Install

```bash
curl -fsSL https://labcoat.sh/install | sh
```

## The core loop

```bash
labcoat init my-project
cd my-project && labcoat test
labcoat up
labcoat plan
labcoat deploy
labcoat abi verify counter
labcoat simulate counter get_count
labcoat call counter increment
labcoat trace <txid> --wait
labcoat down
```

## Output modes

Human-readable output is the default, including when stdout is redirected. Add `--verbose` for raw return data, ABI and artifact metadata, and complete traces. `--color auto|always|never` controls styling and `NO_COLOR` is honored.

Every command accepts `--json` and prints exactly one stable envelope on stdout for agents and automation. Logs and diagnostics go to stderr. When an envelope is printed, inspect its `ok` field instead of the process exit code. Two commands also use the exit code: `labcoat up --ci` exits non-zero unless Labcoat Network and its funded wallet are ready, and `labcoat doctor` exits non-zero when a check fails.

Without `--json`, `labcoat deploy` and `labcoat call` exit with code 3 when a transaction was sent to a public network and had not confirmed when the command stopped waiting (`--confirm-timeout`, or Ctrl-C during the wait). Nothing failed: 0 is done, 1 is an error, 3 is sent and not yet confirmed. Running `labcoat deploy` again waits for that transaction and carries on with the remaining steps. With `--json` the exit code stays 0 and the result says so: a call or a `--wasm` deploy has `confirmation: "pending"`, and a deploy.rs report has `awaitingConfirmation` naming the step and its transaction.

```json
{"ok":true,"command":"status","schema":"labcoat/v1/status","result":{}}
{"ok":false,"command":"deploy","schema":"labcoat/v1/error","error":{"code":"WALLET_MISSING","message":"...","hint":"run `labcoat wallet init` first"}}
```

Secrets never ride argv: use `LABCOAT_WALLET_PASSPHRASE`, `LABCOAT_MNEMONIC`, or mnemonic stdin. Configuration precedence is CLI flags → environment → `.env` in the project root → `labcoat.toml` → defaults. `.env` sets `SUBFROST_API_KEY` and supported `LABCOAT_*` settings. Set the project network in `labcoat.toml` or pass `--network`. `.env` ignores `LABCOAT_NETWORK` and refuses `LABCOAT_MNEMONIC`. String settings in `labcoat.toml` expand `${NAME}` from the environment, then `.env`.

## Global options

These options work with any command, before or after the subcommand name:

- `--json`: Emit a machine-readable JSON envelope on stdout
- `-v, --verbose`: Show raw data, artifact details, and complete traces in human output
- `--color <COLOR>`: Terminal color policy Default: `auto`. Values: `auto`, `always`, `never`.
- `--network <NETWORK>`: Network: labcoat | regtest | signet | testnet | mainnet
- `--rpc-url <RPC_URL>`: JSON-RPC endpoint, or `subfrost` (defaults to Labcoat Network locally and to Subfrost on signet and mainnet)
- `--wallet-file <WALLET_FILE>`: Wallet keystore path (defaults to one per network, outside the project)
- `--fee-rate <FEE_RATE>`: Fee rate in sat/vB for state-changing operations
- `--signer <SIGNER>`: Signing backend: keystore (default) or psbt-file:<dir> for external PSBT signing
- `--environment <ENVIRONMENT>`: Durable-state environment (defaults to "default")
- `--confirm-timeout <SECONDS>`: Seconds `deploy`, `call`, and `trace --wait` wait for a transaction to confirm on a public network, where the next block is about ten minutes away [default: 1800]. When the time runs out, `deploy` and `call` report the transaction as sent and not yet confirmed and exit with code 3; nothing failed, and running `deploy` again waits for it and carries on. Labcoat Network mines a block for every transaction and ignores this
- `--yes`: Approve transaction signing without an interactive prompt (public networks; regtest targets always auto-approve)

## Commands

### `labcoat init`

Scaffold a Rust-native Labcoat workspace with a Counter starter

```text
init [NAME]
```

Arguments and options:

- `<NAME>` (optional): Project name (prompted for when omitted in an interactive terminal)

### `labcoat new`

Add a minimal contract package and host integration test to this project

```text
new [OPTIONS] <NAME>
```

Arguments and options:

- `<NAME>` (required): Contract package name in kebab-case
- `--template <TEMPLATE>` (optional): Vendor a standard upgradeable contract instead of a minimal one: auth-token, upgradeable, upgradeable-beacon, or beacon-proxy

### `labcoat upgrade`

Align this project's alkanes-rs, labcoat-test, and Rust toolchain pins with the installed CLI

```text
upgrade [OPTIONS]
```

Arguments and options:

- `--dry-run` (optional): Show the pins that would change without writing anything

### `labcoat test`

Build WASIp1 WebAssembly and run native Rust integration tests

```text
test [OPTIONS] [PACKAGE]
```

Arguments and options:

- `<PACKAGE>` (optional): Optional Cargo contract package whose host test should run (with --e2e: a test-name filter instead)
- `--e2e` (optional): Run tests/e2e.rs on the project's own e2e network, apart from the one `labcoat up` starts: start it on a fresh chain, run the deploy.rs deployment, execute the ignored e2e tests, and stop it
- `--no-reset` (optional): With --e2e: keep the chain the previous e2e run left instead of starting a fresh one

### `labcoat up`

Prepare this CLI release's exact runtime bundle and boot Labcoat Network

```text
up [OPTIONS]
```

Arguments and options:

- `--no-download` (optional): Skip runtime bundle verification and download
- `--ci` (optional): CI mode: wait (bounded) for full readiness, then print one JSON envelope with the endpoint manifest, including the dev signer; exits non-zero unless the network and its funded wallet are ready

### `labcoat down`

Stop all Labcoat Network services

```text
down
```

### `labcoat status`

Show Labcoat Network status (services, block height, mempool, dev signer)

```text
status
```

### `labcoat mine`

Mine blocks on Labcoat Network

```text
mine [OPTIONS] [COUNT]
```

Arguments and options:

- `<COUNT>` (optional): Number of blocks Default: `1`.
- `--address <ADDRESS>` (optional): Address to mine to (defaults to the dev address)

### `labcoat fund`

Send BTC from the dev wallet to an address

```text
fund <ADDRESS> [AMOUNT]
```

Arguments and options:

- `<ADDRESS>` (required)
- `<AMOUNT>` (optional): Amount in BTC Default: `1`.

### `labcoat logs`

Show recent service logs

```text
logs [OPTIONS]
```

Arguments and options:

- `--service <SERVICE>` (optional): Filter to one service (node) Values: `node`.
- `--limit <LIMIT>` (optional): Max entries Default: `200`.

### `labcoat reset`

Stop services and wipe all chain/index data

```text
reset [OPTIONS]
```

Arguments and options:

- `-y` (optional): Skip the confirmation prompt (the global --yes also skips it)

### `labcoat snapshot`

Snapshot the Labcoat Network data directory (stops services first)

```text
snapshot [OPTIONS] [NAME]
```

Arguments and options:

- `<NAME>` (optional)
- `--list` (optional): List existing snapshots

### `labcoat restore`

Restore a Labcoat Network snapshot (stops services first)

```text
restore <NAME>
```

Arguments and options:

- `<NAME>` (required)

### `labcoat binaries`

Inspect (and with --download, repair) this CLI release's runtime bundle

```text
binaries [OPTIONS]
```

Arguments and options:

- `--download` (optional)

### `labcoat wallet`

Wallet management

```text
wallet <COMMAND>
```

#### `labcoat wallet init`

Create (or load) the selected network's wallet; Labcoat Network already has one after `labcoat up`. Mnemonic is read from LABCOAT_MNEMONIC or — with --mnemonic-stdin — from stdin; never argv

```text
init [OPTIONS]
```

Arguments and options:

- `--mnemonic-stdin` (optional): Read the mnemonic from stdin (one line)
- `--show-mnemonic` (optional): Include a freshly generated mnemonic in machine-readable output (--json / MCP). Interactive terminal output always shows it — that is the one chance to write it down

#### `labcoat wallet addresses`

Show receive addresses

```text
addresses [OPTIONS]
```

Arguments and options:

- `--count <COUNT>` (optional): Default: `1`.

#### `labcoat wallet utxos`

Show spendable UTXOs

```text
utxos
```

#### `labcoat wallet sign-psbt`

Sign a PSBT file with this wallet's keys (the offline half of the psbt-file signer workflow)

```text
sign-psbt [OPTIONS] --in <INPUT>
```

Arguments and options:

- `--in <INPUT>` (required): Unsigned PSBT file (base64 or hex)
- `--out <OUTPUT>` (optional): Output path (defaults to `<in stem>.signed.psbt`)

#### `labcoat wallet sign-digest`

Sign a 32-byte application digest with the tweaked key controlling an owned P2TR address

```text
sign-digest --address <ADDRESS> --digest <DIGEST>
```

Arguments and options:

- `--address <ADDRESS>` (required)
- `--digest <DIGEST>` (required): Exactly 32 bytes as lowercase or uppercase hexadecimal

### `labcoat build`

Build Cargo contract packages into build/<package>.{wasm,wasm.gz,abi.json}

```text
build [OPTIONS] [PACKAGE]
```

Arguments and options:

- `<PACKAGE>` (optional): Optional Cargo package name (omitting it builds every contract)
- `--out-dir <OUT_DIR>` (optional): Output directory, relative to the working directory [default: build in the project root]

### `labcoat abi`

Fetch or verify Wasm-exported contract ABI metadata

```text
abi <COMMAND>
```

#### `labcoat abi fetch`

Fetch ABI metadata from a deployed contract's __meta export

```text
fetch [OPTIONS] <CONTRACT>
```

Arguments and options:

- `<CONTRACT>` (required): Contract name from labcoat.lock, or a raw block:tx id
- `--out <OUT>` (optional): Write the exact ABI bytes to a file

#### `labcoat abi verify`

Compare deployed ABI metadata with a locally built contract

```text
verify [OPTIONS] <CONTRACT>
```

Arguments and options:

- `<CONTRACT>` (required): Contract name from labcoat.lock, or a raw block:tx id
- `--package <PACKAGE>` (optional): Local Cargo contract package (required for raw ids or renamed deployments)

### `labcoat plan`

Run deploy.rs and show which deployment steps are pending, complete, or in conflict

```text
plan [OPTIONS]
```

Arguments and options:

- `--replace <STEP>` (optional): Run a step that already ran again: a contract deploys a new instance, a call executes again (repeatable)

### `labcoat deploy`

Execute the pending deployment steps deploy.rs declares, or one of them by name

```text
deploy [OPTIONS] [STEP]
```

Arguments and options:

- `<STEP>` (optional): Step name from deploy.rs (every pending step when omitted)
- `--dry-run` (optional): Show what would happen without signing or broadcasting
- `--replace <STEP>` (optional): Run a step that already ran again: a contract deploys a new instance, a call executes again (repeatable; runs the whole deployment, so it takes no step name)
- `--wasm <WASM>` (optional): Deploy this raw .wasm artifact outside deploy.rs instead of a step; it is recorded in labcoat.lock only
- `--name <NAME>` (optional): Contract name for --wasm deployments (defaults to file stem)
- `--args <ARGS>` (optional): Constructor args for --wasm deployments, one per ABI constructor parameter (raw u128 / 0x-hex cellpack values when the artifact exposes no ABI constructor)
- `--reserve <RESERVE>` (optional): Deploy a --wasm artifact to reserved number N (cellpack target [3,N]) instead of the next free id ([1,0])
- `--inputs <INPUTS>` (optional): Extra transaction inputs: comma-separated alkanes `block:tx:amount` (amount 0 means all) or bitcoin `B:sats`
- `--to <TO>` (optional): Recipient address for the protostone outputs (defaults to the wallet's primary address)
- `--pointer <POINTER>` (optional): Protostone pointer target: vN (physical output) or pN (protostone)
- `--refund <REFUND>` (optional): Protostone refund target (defaults to the pointer target)
- `--edict <EDICTS>` (optional): Edict `block:tx:amount:target` appended to the protostone (repeatable)

### `labcoat import`

Record a contract that already exists on chain as a deployment step, without deploying

```text
import [OPTIONS] <NAME> <ID>
```

Arguments and options:

- `<NAME>` (required): Contract step name from deploy.rs
- `<ID>` (required): The deployed contract's block:tx id
- `--txid <TXID>` (optional): Deployment or reveal transaction ID, used to recover auth tokens and other created IDs

### `labcoat call`

Execute a state-changing call on a deployed contract

```text
call [OPTIONS] <CONTRACT> <SELECTOR> [ARGS]...
```

Arguments and options:

- `<CONTRACT>` (required): Contract: labcoat.lock name or block:tx alkanes id
- `<SELECTOR>` (required): Exact ABI method name or decimal opcode
- `<ARGS>` (optional): One typed value per ABI parameter, or raw cellpack args for numeric opcodes
- `--inputs <INPUTS>` (optional): Extra transaction inputs: comma-separated alkanes `block:tx:amount` (amount 0 means all) or bitcoin `B:sats`
- `--to <TO>` (optional): Recipient address for the protostone outputs (defaults to the wallet's primary address)
- `--pointer <POINTER>` (optional): Protostone pointer target: vN (physical output) or pN (protostone)
- `--refund <REFUND>` (optional): Protostone refund target (defaults to the pointer target)
- `--edict <EDICTS>` (optional): Edict `block:tx:amount:target` appended to the protostone (repeatable)
- `--pay <ADDRESS:SATS>` (optional): Add an output paying SATS of bitcoin to ADDRESS in the same transaction (repeatable). Payment outputs follow the outputs --pointer, --refund, and edicts address: the first is v1 unless one of those names a higher output
- `--abi <CONTRACT>` (optional): Resolve the method name against this contract's ABI instead (labcoat.lock name or block:tx id) — for a call through a proxy, name the implementation
- `--dry-run` (optional): Validate inputs and show what would happen without broadcasting

### `labcoat transfer`

Send an Alkane to an address, without calling any contract

```text
transfer <ALKANE> <AMOUNT> <TO>
```

Arguments and options:

- `<ALKANE>` (required): Alkane to send: labcoat.lock name or block:tx id
- `<AMOUNT>` (required): Exact quantity to send (an NFT such as an orbital is 1)
- `<TO>` (required): Recipient bitcoin address

### `labcoat exchange`

Atomically exchange one wallet's Alkane asset for another wallet's asset

```text
exchange --seller-wallet-file <SELLER_WALLET_FILE> <OFFERED> <OFFERED_AMOUNT> <PAYMENT> <PAYMENT_AMOUNT>
```

Arguments and options:

- `<OFFERED>` (required): Asset sold by the seller: labcoat.lock name or block:tx id
- `<OFFERED_AMOUNT>` (required): Complete offered quantity delivered to the buyer
- `<PAYMENT>` (required): Asset paid by the buyer: labcoat.lock name or block:tx id
- `<PAYMENT_AMOUNT>` (required): Complete payment quantity delivered to the seller
- `--seller-wallet-file <SELLER_WALLET_FILE>` (required): Seller keystore; --wallet-file is the buyer keystore

### `labcoat exchange-plan`

Build an owner-partitioned exchange plan and unsigned PSBT

```text
exchange-plan [OPTIONS] --plan-out <PLAN_OUT> --psbt-out <PSBT_OUT> [OFFERED] [OFFERED_AMOUNT] [PAYMENT] [PAYMENT_AMOUNT]
```

Arguments and options:

- `<OFFERED>` (optional): Asset sold by the seller: labcoat.lock name or block:tx id
- `<OFFERED_AMOUNT>` (optional): Complete offered quantity delivered to the buyer
- `<PAYMENT>` (optional): Asset paid by the buyer: labcoat.lock name or block:tx id
- `<PAYMENT_AMOUNT>` (optional): Complete payment quantity delivered to the seller
- `--request <REQUEST>` (optional): Exchange request file (version 1 JSON, e.g. from a generated web client); replaces the positional assets and address options
- `--seller-address <SELLER_ADDRESS>` (optional)
- `--buyer-address <BUYER_ADDRESS>` (optional)
- `--plan-out <PLAN_OUT>` (required)
- `--psbt-out <PSBT_OUT>` (required)

### `labcoat exchange-settle`

Validate a buyer-signed exchange PSBT, sign as seller, and optionally broadcast

```text
exchange-settle [OPTIONS] --plan <PLAN> --psbt <PSBT> --seller-wallet-file <SELLER_WALLET_FILE>
```

Arguments and options:

- `--plan <PLAN>` (required)
- `--psbt <PSBT>` (required)
- `--seller-wallet-file <SELLER_WALLET_FILE>` (required)
- `--broadcast` (optional)

### `labcoat simulate`

Simulate a deployed contract against live indexed chain state

```text
simulate [OPTIONS] <CONTRACT> <SELECTOR> [ARGS]...
```

Arguments and options:

- `<CONTRACT>` (required): Contract: labcoat.lock name or block:tx alkanes id
- `<SELECTOR>` (required): Exact ABI method name or decimal opcode
- `<ARGS>` (optional): One typed value per ABI parameter, or raw cellpack args for numeric opcodes
- `--abi <CONTRACT>` (optional): Resolve the method name against this contract's ABI instead (labcoat.lock name or block:tx id) — for a read through a proxy, name the implementation

### `labcoat balance`

Alkanes token balances held by an address

```text
balance <ADDRESS>
```

Arguments and options:

- `<ADDRESS>` (required): Bitcoin address to query

### `labcoat trace`

Decoded protostone traces for a transaction

```text
trace [OPTIONS] <TXID>
```

Arguments and options:

- `<TXID>` (required)
- `--wait` (optional): Poll until the trace is available

### `labcoat generate`

Generate typed application artifacts from labcoat.lock and built ABIs

```text
generate <COMMAND>
```

#### `labcoat generate web`

Emit a self-contained TypeScript web client: network manifest, typed ABI descriptors, fetch-based contract reads, wallet-signed writes, PSBT prepare/broadcast, and an exchange request builder. Reads labcoat.lock and built ABIs only — no network access

```text
web [OPTIONS]
```

Arguments and options:

- `--out-dir <OUT_DIR>` (optional): Output directory for the generated TypeScript module tree, relative to the working directory [default: generated/web in the project root]
- `--build-dir <BUILD_DIR>` (optional): Directory containing <package>.abi.json build artifacts, relative to the working directory [default: build in the project root]

### `labcoat lock`

labcoat.lock utilities

```text
lock <COMMAND>
```

#### `labcoat lock show`

Show the lockfile

```text
show
```

### `labcoat state`

Durable deployment state (version-2, per environment)

```text
state <COMMAND>
```

#### `labcoat state list`

List resources and active instances in this environment's durable state

```text
list
```

#### `labcoat state show`

Show one resource's active instance (with --history, every instance)

```text
show [OPTIONS] <RESOURCE>
```

Arguments and options:

- `<RESOURCE>` (required): Resource address ("contract.counter") or bare contract name
- `--history` (optional): Include the full append-only instance history

#### `labcoat state migrate`

Create version-2 durable state from the v1 labcoat.lock ledger, backing the ledger up first. labcoat.lock stays in place as the active-address book

```text
migrate
```

### `labcoat mcp`

Model Context Protocol server (agent integration)

```text
mcp <COMMAND>
```

#### `labcoat mcp serve`

Serve MCP over stdio (newline-delimited JSON-RPC)

```text
serve
```

### `labcoat docs`

Print documentation

```text
docs [OPTIONS]
```

Arguments and options:

- `--llm` (optional): Emit the full command reference + protocol cheatsheet as one LLM-ready markdown document

### `labcoat doctor`

Diagnose the environment (toolchain, ports, binaries, project state)

```text
doctor
```

## MCP mode

`labcoat mcp serve` exposes the same operations over stdio using MCP protocol version `2024-11-05`.

| Tool | Description |
|---|---|
| `network_up` | Boot Labcoat Network using the exact runtime bundle for this CLI release. Creates and funds the built-in wallet, then returns service status, the endpoint manifest, and the wallet. |
| `network_down` | Stop all Labcoat Network services. |
| `network_status` | Labcoat Network service health, block height, and mempool size. |
| `network_mine` | Mine blocks on Labcoat Network. |
| `network_fund` | Send BTC from the Labcoat Network faucet wallet to an address. |
| `network_reset` | Stop services and wipe all Labcoat Network chain data. |
| `network_logs` | Recent Labcoat Network service logs. |
| `wallet_init` | Create or load the selected network's wallet keystore. Not needed on Labcoat Network, which comes with a funded wallet. Optional mnemonic (else generated). Generated mnemonics are redacted from the response unless showMnemonic is true. |
| `wallet_addresses` | Wallet receive addresses per script type. |
| `wallet_utxos` | Spendable wallet UTXOs. |
| `build` | Build Cargo contract packages and extract their Wasm-exported ABIs. |
| `test` | Build every contract for WASIp1 and run host integration tests; the first build may take several minutes. |
| `abi_fetch` | Fetch ABI metadata from the in-process Alkanes indexer. |
| `abi_verify` | Compare a deployed ABI with a locally built contract package. |
| `call` | Execute a state-changing contract call and wait for its trace. |
| `exchange_plan` | Build an owner-partitioned atomic exchange plan and return its base64 PSBT. |
| `exchange_settle` | Validate a buyer-signed PSBT, sign seller inputs, and optionally broadcast. broadcast must be true to transact. |
| `simulate` | Simulate a deployed contract against live indexed chain state (no transaction). |
| `trace` | Decoded protostone traces for a transaction. |
| `balance` | Alkanes token balances held by an address. |
| `plan` | Run the project's deploy.rs deployment script and reconcile its steps against the network's run file and chain state; shows pending, complete, and conflicting steps without loading a signer. |
| `deploy` | Execute the pending deployment steps deploy.rs declares, or only the step named in step. dryRun: true returns the plan without signing. On Labcoat Network a changed contract, and whatever references it, redeploys with empty storage; on other networks deploy refuses while a step is in conflict. Public networks refuse to sign unless the server was started with --yes. With wasm, deploys that raw Wasm artifact outside deploy.rs instead, recorded in labcoat.lock only. |
| `import` | Record a contract that already exists on chain as a deploy.rs contract step, after comparing its ABI with the local build. Broadcasts nothing. |
| `state_list` | List resources and active instances in this environment's durable deployment state. |
| `state_show` | Show one resource's active instance from durable state; history: true includes every earlier instance. |
| `state_migrate` | Create version-2 durable state from labcoat.lock, backing up the ledger first. Refuses to overwrite existing state. |
| `generate_web` | Write a typed TypeScript web client (reads, wallet-signed writes, PSBT prepare/broadcast, and exchange requests) from labcoat.lock and built ABIs (no network access). |

## Related reference

- [Errors and recovery](/docs/reference/errors/) lists every stable JSON error code and first recovery step.
- [JSON-RPC and dev signer](/docs/reference/rpc/) documents the local Labcoat Network RPC and PSBT signing methods.
- [Protocol reference](/docs/reference/protocol/) covers cellpacks, commit/reveal envelopes, and protostone outputs.

## alkanes-rs pin

All alkanes-rs code paths are pinned to commit `ea38c878931ff4b6dd64dd011962f2203d6e0a35` on the `main` branch. See TOOLCHAIN.md before changing the pin.
