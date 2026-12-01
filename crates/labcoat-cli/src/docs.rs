//! Agent-ready documentation generated from the live Clap and MCP registries.

use clap::Command;
use serde::Serialize;
use serde_json::Value;

const ERROR_CODES: &[(&str, &str, &str)] = &[
    (
        "LABCOAT_NETWORK_ERROR",
        "a Labcoat Network operation failed",
        "run `labcoat status` and inspect `labcoat logs`",
    ),
    (
        "CONFIG_INVALID",
        "configuration is invalid",
        "run `labcoat doctor`",
    ),
    (
        "WALLET_MISSING",
        "the project wallet does not exist",
        "run `labcoat up` on Labcoat Network, or `labcoat wallet init` for another network",
    ),
    (
        "WALLET_LOCKED",
        "the keystore could not be unlocked",
        "set `LABCOAT_WALLET_PASSPHRASE`",
    ),
    (
        "KEYSTORE_WEAK",
        "the keystore passphrase does not meet public-network safety requirements",
        "use a strong non-empty passphrase for signet, testnet, and mainnet keystores",
    ),
    (
        "WALLET_ERROR",
        "wallet metadata, ownership, or signing failed",
        "inspect the wallet, PSBT prevouts, and expected derivation path",
    ),
    (
        "APPROVAL_REQUIRED",
        "a public-network write needs explicit signing approval and no interactive terminal is attached",
        "run interactively to review each transaction, or pass `--yes` in non-interactive automation",
    ),
    (
        "APPROVAL_DECLINED",
        "signing approval was declined before broadcast",
        "no transaction was sent; re-run when ready to approve",
    ),
    (
        "SIGNER_UNSUPPORTED",
        "the selected signer lacks a required capability",
        "use the keystore signer or a compatible PSBT signer",
    ),
    (
        "SIGNER_TIMEOUT",
        "an external signer did not return a PSBT in time",
        "sign the request file or raise `LABCOAT_PSBT_TIMEOUT_SECS`",
    ),
    (
        "SIGNER_MISMATCH",
        "external signer output does not match the requested transaction",
        "sign the exact PSBT without changing inputs or outputs",
    ),
    (
        "EXCHANGE_REQUEST_INVALID",
        "the exchange request file is malformed or fails validation",
        "regenerate the request file with the application that produced it",
    ),
    (
        "EXCHANGE_PLAN_INVALID",
        "exchange terms or fixed output layout are invalid",
        "rebuild the exchange plan from current wallet state",
    ),
    (
        "EXCHANGE_PLAN_MISMATCH",
        "the supplied PSBT differs from its content-addressed plan",
        "use the PSBT emitted by `labcoat exchange-plan`",
    ),
    (
        "EXCHANGE_INPUT_OWNERSHIP",
        "an exchange input is unsafe, ambiguous, or owned by the wrong party",
        "use clean P2TR inputs containing only the participant's required asset",
    ),
    (
        "EXCHANGE_ASSET_UNSAFE",
        "an exchange input or output contains an unrelated or misrouted Alkane",
        "use single-asset owner inputs and rebuild the exchange plan",
    ),
    (
        "EXCHANGE_SELLER_DEBIT",
        "the transaction would consume seller bitcoin value",
        "rebuild with buyer-funded outputs and fees",
    ),
    (
        "EXCHANGE_SIGNATURE_MISSING",
        "a required buyer or seller signature is absent",
        "sign the PSBT with the expected participant wallet",
    ),
    (
        "EXCHANGE_SIGNATURE_INVALID",
        "an exchange input signature failed verification",
        "discard the PSBT and recreate the plan",
    ),
    (
        "EXCHANGE_SIGHASH_UNSUPPORTED",
        "an exchange signature is not Taproot SIGHASH_DEFAULT",
        "sign the complete unchanged transaction with SIGHASH_DEFAULT",
    ),
    (
        "EXCHANGE_NETWORK_MISMATCH",
        "the live chain instance differs from the exchange plan",
        "discard stale plans after a network reset",
    ),
    (
        "EXCHANGE_TIP_STALE",
        "the observed planning tip is no longer in the active chain",
        "rebuild the plan after the reorganization",
    ),
    (
        "EXCHANGE_INPUT_SPENT",
        "a planned input has already been spent",
        "rebuild the plan with current UTXOs",
    ),
    (
        "RPC_UNREACHABLE",
        "the configured RPC endpoint cannot be reached",
        "run `labcoat status`",
    ),
    (
        "INDEXER_LAG",
        "indexed height did not catch chain height",
        "run `labcoat logs`",
    ),
    (
        "INSUFFICIENT_FUNDS",
        "spendable BTC cannot cover the operation",
        "fund the wallet and mine a block",
    ),
    (
        "EXECUTION_REVERT",
        "the contract explicitly reverted",
        "inspect the revert reason and trace",
    ),
    (
        "TRACE_TIMEOUT",
        "a decoded trace did not arrive in time",
        "retry `labcoat trace --wait`",
    ),
    (
        "ENVELOPE_INVALID",
        "an Alkanes transaction envelope is invalid",
        "check the contract and arguments",
    ),
    (
        "COMPILE_FAILED",
        "Rust or WebAssembly compilation failed",
        "read stderr and run `labcoat doctor`",
    ),
    (
        "TEST_FAILED",
        "host or e2e tests failed, or an e2e filter matched no test",
        "fix the failing tests or check the filter named in the output",
    ),
    (
        "TOOLCHAIN_MISSING",
        "Cargo, a Rust WebAssembly target, a C toolchain for WebAssembly, or protoc is not installed",
        "install the prerequisite the message names, then run `labcoat doctor`",
    ),
    (
        "PACKAGE_NOT_FOUND",
        "the requested Cargo contract package was not discovered",
        "run `labcoat build` or pass a package listed in the error",
    ),
    (
        "ABI_MISMATCH",
        "local and deployed __meta output differ",
        "build the deployed source revision and verify the contract ID",
    ),
    (
        "CONTRACT_NOT_FOUND",
        "a contract name or ID could not be resolved",
        "run `labcoat lock show`",
    ),
    (
        "LOCKFILE_INVALID",
        "labcoat.lock exists but cannot be read or parsed",
        "repair the JSON, or delete labcoat.lock to start a fresh ledger",
    ),
    (
        "DEPLOY_SCRIPT_INVALID",
        "the deploy.rs deployment script is missing, failed to build or run, or declared an invalid graph",
        "fix deploy.rs; `cargo run --example deploy` reproduces a build or runtime failure outside labcoat",
    ),
    (
        "DEPLOYMENT_CONFLICT",
        "a deployment step that already ran no longer matches deploy.rs, or references an instance that was replaced",
        "restore the step, or name it in `labcoat deploy --replace <name>` to deploy a new instance (or run a call again)",
    ),
    (
        "DEPLOYMENT_LOCKED",
        "another process is updating the project's deployments",
        "retry after the other deploy or import finishes",
    ),
    (
        "RUN_FILE_INVALID",
        "deployments/<network>.json, the record of the steps that ran, cannot be read, parsed, or written",
        "restore the file from version control or repair the JSON; deleting it makes every step run again",
    ),
    (
        "STATE_INVALID",
        "the durable environment state under .labcoat/state cannot be read or parsed",
        "restore backups/state.json.prev",
    ),
    (
        "STATE_MISSING",
        "no version-2 durable state exists for this environment",
        "run `labcoat state migrate`",
    ),
    (
        "STATE_UNSUPPORTED",
        "the durable state schema version is not supported by this labcoat",
        "upgrade labcoat, or restore a backup from .labcoat/state/<environment>/backups",
    ),
    (
        "STATE_LOCKED",
        "another labcoat process holds this environment's lease",
        "wait for the other process; a crashed holder releases the lease automatically",
    ),
    (
        "STATE_CHAIN_MISMATCH",
        "durable state belongs to a different chain instance (e.g. before a `labcoat reset`)",
        "archive .labcoat/state/<environment> or use a different --environment",
    ),
    (
        "STATE_CONFLICT",
        "durable state changed underneath the command, or already exists where none may",
        "re-run against current state (`labcoat state list`)",
    ),
    (
        "DEPLOYMENT_BLOCKED",
        "a deployment step cannot proceed without manual intervention (an interrupted broadcast, an occupied reserve, an unreadable setting, a step deployed on its own before the steps it references)",
        "read the step's detail in `labcoat plan`",
    ),
    (
        "RPC_REJECTED",
        "the RPC endpoint refused the request without a JSON-RPC error, typically a hosted endpoint's rate limit; also reported when wallet outputs were left out of a transaction because the endpoint did not answer their Alkanes balance check",
        "set `SUBFROST_API_KEY` for Subfrost, or wait a minute and retry",
    ),
    (
        "TOOLKIT_ERROR",
        "the underlying contract toolkit failed",
        "read the error hint",
    ),
    (
        "BINARY_CRASH",
        "a Labcoat Network service exited",
        "inspect `labcoat logs`",
    ),
];

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentReference {
    pub version: String,
    pub description: String,
    pub install: String,
    pub core_loop: Vec<String>,
    pub configuration_precedence: Vec<String>,
    pub global_options: Vec<ArgumentReference>,
    pub commands: Vec<CommandReference>,
    pub mcp_protocol_version: String,
    pub mcp_tools: Vec<Value>,
    pub error_codes: Vec<ErrorReference>,
    pub protocol: Vec<ProtocolReference>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandReference {
    pub name: String,
    pub path: String,
    pub description: String,
    pub usage: String,
    pub arguments: Vec<ArgumentReference>,
    pub subcommands: Vec<CommandReference>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ArgumentReference {
    pub id: String,
    pub flag: String,
    pub description: String,
    pub required: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub default_value: Option<String>,
    pub possible_values: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorReference {
    pub code: String,
    pub meaning: String,
    pub recovery: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProtocolReference {
    pub name: String,
    pub detail: String,
}

pub fn reference(command: Command, mcp_tools: Vec<Value>) -> AgentReference {
    let global_options = command
        .get_arguments()
        .filter(|argument| {
            let id = argument.get_id().as_str();
            id != "help" && id != "version" && !argument.is_hide_set()
        })
        .map(argument_reference)
        .collect();
    let commands = command
        .get_subcommands()
        .filter(|subcommand| subcommand.get_name() != "help" && !subcommand.is_hide_set())
        .map(|subcommand| command_reference(subcommand, "labcoat"))
        .collect();

    AgentReference {
        version: env!("CARGO_PKG_VERSION").to_string(),
        description: "Labcoat is the Rust-native CLI for building, testing, and operating Alkanes smart contracts on Labcoat Network, a managed local Bitcoin regtest.".into(),
        install: "curl -fsSL https://labcoat.sh/install | sh".into(),
        core_loop: vec![
            "labcoat init my-project".into(),
            "cd my-project && labcoat test".into(),
            "labcoat up".into(),
            "labcoat plan".into(),
            "labcoat deploy".into(),
            "labcoat abi verify counter".into(),
            "labcoat simulate counter get_count".into(),
            "labcoat call counter increment".into(),
            "labcoat trace <txid> --wait".into(),
            "labcoat down".into(),
        ],
        configuration_precedence: vec![
            "CLI flags".into(),
            "environment variables".into(),
            ".env in the project root".into(),
            "labcoat.toml".into(),
            "defaults".into(),
        ],
        global_options,
        commands,
        mcp_protocol_version: crate::mcp::PROTOCOL_VERSION.into(),
        mcp_tools,
        error_codes: ERROR_CODES
            .iter()
            .map(|(code, meaning, recovery)| ErrorReference {
                code: (*code).into(),
                meaning: (*meaning).into(),
                recovery: (*recovery).into(),
            })
            .collect(),
        protocol: vec![
            ProtocolReference {
                name: "Cellpack".into(),
                detail: "[block, tx, opcode, ...args] as u128 values; strings up to 16 bytes are packed little-endian.".into(),
            },
            ProtocolReference {
                name: "Deploy".into(),
                detail: "Targets [1, 0] for the next free id 2:n, or [3, N] for the reserved id 4:N; raw Wasm is compressed inside a taproot commit/reveal envelope. A template clone targets [5, n] (a 2:n template) or [6, n] (a 4:n template) and carries no envelope.".into(),
            },
            ProtocolReference {
                name: "Deployment script".into(),
                detail: "deploy.rs, the project's `deploy` Cargo example target, declares the deployment with the `labcoat` Rust API and never executes it: `labcoat plan` runs the script to read its steps, and only `labcoat deploy` signs. `labcoat deploy <step>` runs one step, once everything it references is deployed. Steps run in declaration order and may reference only earlier steps. d.contract(name, package) deploys once (.reserve(n), .init(method), .arg(name, value), .positional(value)); d.contract_wasm(name, path) deploys a prebuilt wasm; d.clone_of(name, &template) clones deployed code; d.external(name).on(network, block, tx) or .id_everywhere(block, tx) names an existing Alkane; d.call(name, &contract, method) runs once (.arg, .positional, .inputs, .to, .pointer, .refund, .edict, .pay(address, sats) for a bitcoin payment output, .abi_of(&implementation) for a call through a proxy); d.implementation(name, package) is code behind an upgradeable pointer; d.beacon(name, package, &implementation), d.beacon_proxy(name, package, &beacon), and d.proxy(name, package, &implementation) declare the standard upgradeable contracts; d.setting(name, &contract, value).read(method).write(method) keeps a mutable value in sync. Values: handle.id(), .block(), .tx(), .amount(n), contract.created(i), and d.height() + n.".into(),
            },
            ProtocolReference {
                name: "Step lifecycles".into(),
                detail: "Contracts, clones, and calls are pinned: they run once per network, and a later edit (code, target, initializer, arguments) or a replaced dependency is a `conflict` that deploy refuses with DEPLOYMENT_CONFLICT until the step is restored or named in `--replace <name>`, which deploys a new instance and keeps the old one in the record's history. On Labcoat Network deploy replaces changed steps, and whatever references them, without being asked: new id, empty storage. An implementation is replaceable: changed code deploys a new instance without a flag. A setting converges: deploy reads the current value and sends the write call only when it differs. `d.height()` is evaluated once, when the step runs.".into(),
            },
            ProtocolReference {
                name: "Run file".into(),
                detail: "deployments/<network>.json records every step that ran: its definition hash, Alkane id, every Alkane its transaction created, the ids it referenced, the arguments as executed, the transaction id, and earlier instances. It is what makes a step run once; commit it for shared networks. The Labcoat Network file is disposable: `labcoat reset` starts a new chain, and records from an earlier chain instance are ignored.".into(),
            },
            ProtocolReference {
                name: "Standard upgradeable contracts".into(),
                detail: "`labcoat new <name> --template auth-token|upgradeable|upgradeable-beacon|beacon-proxy` vendors the alkanes-rs standard contracts into the project. A proxy or beacon initializes with opcode 0x7fff, which clones the auth token template at 4:65517 and sends one unit to the deployer; upgrading (0x7ffe) spends that token as an input and returns it. A beacon answers 0x7ffd with its current implementation. A fresh chain has no auth token template: deploy the auth-token package at reserve 65517 with `.init(100)` first.".into(),
            },
            ProtocolReference {
                name: "Factories and orbitals".into(),
                detail: "A call to cellpack target [5, n] clones the contract at 2:n, and [6, n] the one at 4:n, into a new Alkane at 2:<sequence> with the template's code and storage of its own. An orbital is an NFT made this way: a collection contract clones an orbital template for each mint, and the clone mints a supply of exactly one. Orbitals answer 998 (collection id), 999 (index), 1000 (data), 1001 (content type), and 1002 (attributes). Deploy a template with `.init(<read-only method>)` so the template itself stays uninitialized. `labcoat call` reports what a call created (`result.created`) and returned to its pointer output (`result.returned`); `Outcome::created()` and `Outcome::returned()` read them in tests/e2e.rs. Names and symbols (99, 100) are read by the indexer with 100,000 fuel: store them rather than asking another contract. See https://labcoat.sh/docs/tutorials/orbitals/.".into(),
            },
            ProtocolReference {
                name: "Protostone outputs".into(),
                detail: "A call transaction's outputs are, in order: v0 the protostone recipient (--to, default the wallet's primary address); any higher vN a --pointer, --refund, or --edict names, paying the wallet; the --pay <address>:<sats> payment outputs in the order given; the wallet's change, when there is any; and the OP_RETURN. The first payment is therefore v1 unless a pointer, refund, or edict names a higher output, and payments never renumber the outputs those address. Trace output for protostone i is transaction.output.len + 1 + i; Labcoat computes it automatically from the built transaction.".into(),
            },
            ProtocolReference {
                name: "Synchronization".into(),
                detail: "State-changing operations wait until the Alkanes index reaches chain height before reading fresh state.".into(),
            },
            ProtocolReference {
                name: "labcoat.lock".into(),
                detail: "Per-network deployment ledger mapping names to Alkanes IDs, Wasm hashes, transaction IDs, and status. Remains the active-address book; `labcoat state migrate` regenerates it from durable state.".into(),
            },
            ProtocolReference {
                name: "Durable state".into(),
                detail: ".labcoat/state/<environment>/state.json is the version-2 per-environment operational state (lineage, serial, chain identity, append-only instance history), created by `labcoat state migrate` and guarded by an OS lease (state.lock). Deploys append instances when it exists and refuse a reset or foreign chain before broadcasting. The deployment run file (deployments/<network>.json) is separate.".into(),
            },
            ProtocolReference {
                name: "Contract ABI".into(),
                detail: "Named calls use the generated local ABI when its Wasm hash matches labcoat.lock; otherwise they use deployed __meta metadata. Execution always targets deployed code, and numeric opcodes remain the raw cellpack escape hatch.".into(),
            },
            ProtocolReference {
                name: "Generated web client".into(),
                detail: "`labcoat generate web` builds a TypeScript client from `labcoat.lock` and built ABIs without network access. The defaults are `build` for ABI inputs and `generated/web` for output, both relative to the project root. Explicit paths are relative to the working directory. `createClient({ rpc })` connects to the endpoint or an app's same-origin proxy. `contract(name).read.<method>()` returns an ABI-typed result, and `tryRead` returns a revert as a result. Use `contract(id, abi)` for a contract outside the lockfile and `at(height)` to pin reads. `decodeU128`, `decodeAlkaneId`, and `decodeAlkaneIds` decode packed results. `write.<method>(...args, { wallet })` returns a broadcast transaction with its fee, payments, and `wait()` method. On Labcoat Network, `connect()` supplies the dev wallet. On public networks, pass the wallet selected by your app or name an adapter with `connect({ wallet: 'unisat' })`. Provide a fee rate on public networks. `prepare.<method>()` builds a PSBT for separate signing and `broadcast(prepared, signed)` sends it. `wait({ onStatus })` reports observed progress and `wait()` throws `ContractRevertError` if the indexed call reverted. See the [Web apps guide](https://labcoat.sh/docs/web-apps/) for examples and [Wallet integrations](https://labcoat.sh/docs/web-wallets/) for adapter recipes.".into(),
            },
            ProtocolReference {
                name: "Dev signer".into(),
                detail: "While Labcoat Network is up, its JSON-RPC endpoint signs for the built-in wallet, so a page or a headless test needs no wallet extension: `labcoat_dev_addresses` (params `[]`) returns the primary P2TR address with its `internalKey`, `outputKey`, and `scriptPubKey`, and `labcoat_dev_sign_psbt` (params `[psbtBase64, {\"finalize\": true}]`) signs the wallet's taproot key-path inputs with SIGHASH_DEFAULT, leaves every other input untouched, and returns `psbt`, `signedInputs`, `complete`, and, once every input is final, `hex` and `txid`. Broadcast `hex` with `sendrawtransaction`, then mine it with `generatetoaddress`: nothing is mined automatically. It exists only on Labcoat Network, signs only with the built-in wallet, and answers only callers on this machine (error -32000 otherwise). `labcoat up --ci` and `labcoat status --json` report it as `dev_signer`.".into(),
            },
        ],
    }
}

fn argument_reference(argument: &clap::Arg) -> ArgumentReference {
    let id = argument.get_id().to_string();
    let takes_values = argument.get_action().takes_values();
    let value_name = argument
        .get_value_names()
        .and_then(|names| names.first())
        .map(|name| name.as_str().to_string())
        .unwrap_or_else(|| id.to_ascii_uppercase());

    let flag = if argument.is_positional() {
        format!("<{value_name}>")
    } else {
        let mut names = Vec::new();
        if let Some(short) = argument.get_short() {
            names.push(format!("-{short}"));
        }
        if let Some(long) = argument.get_long() {
            names.push(format!("--{long}"));
        }
        let base = if names.is_empty() {
            id.clone()
        } else {
            names.join(", ")
        };
        if takes_values {
            format!("{base} <{value_name}>")
        } else {
            base
        }
    };

    let description = argument
        .get_help()
        .map(|help| {
            help.to_string()
                .split_whitespace()
                .collect::<Vec<_>>()
                .join(" ")
        })
        .unwrap_or_default();

    let default_value = if takes_values {
        let defaults: Vec<String> = argument
            .get_default_values()
            .iter()
            .filter_map(|v| v.to_str().map(ToString::to_string))
            .collect();
        if defaults.is_empty() {
            None
        } else {
            Some(defaults.join(", "))
        }
    } else {
        None
    };

    let possible_values = if takes_values {
        argument
            .get_possible_values()
            .iter()
            .map(|value| value.get_name().to_string())
            .collect()
    } else {
        Vec::new()
    };

    ArgumentReference {
        id,
        flag,
        description,
        required: argument.is_required_set(),
        default_value,
        possible_values,
    }
}

fn command_reference(command: &Command, parent: &str) -> CommandReference {
    let name = command.get_name().to_string();
    let path = format!("{parent} {name}");
    let description = command
        .get_long_about()
        .or_else(|| command.get_about())
        .map(|about| {
            about
                .to_string()
                .split_whitespace()
                .collect::<Vec<_>>()
                .join(" ")
        })
        .unwrap_or_default();
    let mut usage_command = command.clone();
    let usage = usage_command
        .render_usage()
        .to_string()
        .replace("Usage: ", "");
    let arguments = command
        .get_arguments()
        .filter(|argument| {
            let id = argument.get_id().as_str();
            id != "help" && id != "version" && !argument.is_hide_set() && !argument.is_global_set()
        })
        .map(argument_reference)
        .collect();
    let subcommands = command
        .get_subcommands()
        .filter(|subcommand| subcommand.get_name() != "help" && !subcommand.is_hide_set())
        .map(|subcommand| command_reference(subcommand, &path))
        .collect();

    CommandReference {
        name,
        path,
        description,
        usage,
        arguments,
        subcommands,
    }
}

impl AgentReference {
    pub fn render_markdown(&self) -> String {
        let mut markdown = format!(
            "# Labcoat — command reference & protocol cheatsheet (v{})\n\n{}\n\n",
            self.version, self.description
        );
        markdown.push_str("## Install\n\n```bash\n");
        markdown.push_str(&self.install);
        markdown.push_str("\n```\n\n## The core loop\n\n```bash\n");
        for command in &self.core_loop {
            markdown.push_str(command);
            markdown.push('\n');
        }
        markdown.push_str("```\n\n## Output modes\n\nHuman-readable output is the default, including when stdout is redirected. Add `--verbose` for raw return data, ABI and artifact metadata, and complete traces. `--color auto|always|never` controls styling and `NO_COLOR` is honored.\n\nEvery command accepts `--json` and prints exactly one stable envelope on stdout for agents and automation. Logs and diagnostics go to stderr. When an envelope is printed, inspect its `ok` field instead of the process exit code. Two commands also use the exit code: `labcoat up --ci` exits non-zero unless Labcoat Network and its funded wallet are ready, and `labcoat doctor` exits non-zero when a check fails.\n\nWithout `--json`, `labcoat deploy` and `labcoat call` exit with code 3 when a transaction was sent to a public network and had not confirmed when the command stopped waiting (`--confirm-timeout`, or Ctrl-C during the wait). Nothing failed: 0 is done, 1 is an error, 3 is sent and not yet confirmed. Running `labcoat deploy` again waits for that transaction and carries on with the remaining steps. With `--json` the exit code stays 0 and the result says so: a call or a `--wasm` deploy has `confirmation: \"pending\"`, and a deploy.rs report has `awaitingConfirmation` naming the step and its transaction.\n\n```json\n{\"ok\":true,\"command\":\"status\",\"schema\":\"labcoat/v1/status\",\"result\":{}}\n{\"ok\":false,\"command\":\"deploy\",\"schema\":\"labcoat/v1/error\",\"error\":{\"code\":\"WALLET_MISSING\",\"message\":\"...\",\"hint\":\"run `labcoat wallet init` first\"}}\n```\n\n");
        markdown.push_str("Secrets never ride argv: use `LABCOAT_WALLET_PASSPHRASE`, `LABCOAT_MNEMONIC`, or mnemonic stdin. Configuration precedence is CLI flags → environment → `.env` in the project root → `labcoat.toml` → defaults. `.env` sets `SUBFROST_API_KEY` and supported `LABCOAT_*` settings. Set the project network in `labcoat.toml` or pass `--network`. `.env` ignores `LABCOAT_NETWORK` and refuses `LABCOAT_MNEMONIC`. String settings in `labcoat.toml` expand `${NAME}` from the environment, then `.env`.\n\n");
        if !self.global_options.is_empty() {
            markdown.push_str("## Global options\n\nThese options work with any command, before or after the subcommand name:\n\n");
            render_arguments(&mut markdown, &self.global_options, false);
        }
        markdown.push_str("## Commands\n\n");
        render_commands(&mut markdown, &self.commands, 3);
        markdown.push_str("## MCP mode\n\n`labcoat mcp serve` exposes the same operations over stdio using MCP protocol version `");
        markdown.push_str(&self.mcp_protocol_version);
        markdown.push_str("`.\n\n| Tool | Description |\n|---|---|\n");
        for tool in &self.mcp_tools {
            let name = tool.get("name").and_then(Value::as_str).unwrap_or("");
            let description = tool
                .get("description")
                .and_then(Value::as_str)
                .unwrap_or("")
                .replace('|', "\\|");
            markdown.push_str(&format!("| `{name}` | {description} |\n"));
        }
        markdown.push_str("\n## Error codes\n\n| Code | Meaning | Recovery |\n|---|---|---|\n");
        for error in &self.error_codes {
            markdown.push_str(&format!(
                "| `{}` | {} | {} |\n",
                error.code, error.meaning, error.recovery
            ));
        }
        markdown.push_str("\n## Protocol cheatsheet\n\n");
        for note in &self.protocol {
            markdown.push_str(&format!("- **{}**: {}\n", note.name, note.detail));
        }
        markdown.push_str(&format!(
            "\n## alkanes-rs pin\n\nAll alkanes-rs code paths are pinned to commit `{}` on the `main` branch. See TOOLCHAIN.md before changing the pin.\n",
            labcoat_core::compile::ALKANES_RS_REV
        ));
        markdown
    }
}

fn render_arguments(
    markdown: &mut String,
    arguments: &[ArgumentReference],
    show_requirement: bool,
) {
    for argument in arguments {
        let mut details = Vec::new();
        let description = argument.description.trim();
        if !description.is_empty() {
            details.push(description.to_owned());
        }
        if let Some(default_value) = &argument.default_value {
            if !description.contains("[default:") {
                details.push(format!("Default: `{default_value}`."));
            }
        }
        if !argument.possible_values.is_empty() {
            details.push(format!(
                "Values: `{}`.",
                argument.possible_values.join("`, `")
            ));
        }
        if show_requirement {
            let required = if argument.required {
                "required"
            } else {
                "optional"
            };
            markdown.push_str(&format!("- `{}` ({required})", argument.flag));
        } else {
            markdown.push_str(&format!("- `{}`", argument.flag));
        }
        if !details.is_empty() {
            markdown.push_str(": ");
            markdown.push_str(&details.join(" "));
        }
        markdown.push('\n');
    }
    markdown.push('\n');
}

fn render_commands(markdown: &mut String, commands: &[CommandReference], level: usize) {
    for command in commands {
        markdown.push_str(&format!(
            "{} `{}`\n\n{}\n\n```text\n{}\n```\n\n",
            "#".repeat(level),
            command.path,
            command.description,
            command.usage
        ));
        if !command.arguments.is_empty() {
            markdown.push_str("Arguments and options:\n\n");
            render_arguments(markdown, &command.arguments, true);
        }
        render_commands(markdown, &command.subcommands, level + 1);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use clap::CommandFactory;

    #[test]
    fn reference_contains_live_cli_and_mcp_metadata() {
        let reference = reference(crate::Cli::command(), crate::mcp::tools());
        assert!(reference
            .commands
            .iter()
            .any(|command| command.name == "deploy"));
        assert!(reference
            .mcp_tools
            .iter()
            .any(|tool| tool.get("name") == Some(&Value::String("deploy".into()))));
        assert!(reference
            .global_options
            .iter()
            .any(|option| option.flag.contains("--network")));
        assert!(reference
            .global_options
            .iter()
            .any(|option| option.flag.contains("--confirm-timeout")));
        assert!(reference
            .configuration_precedence
            .iter()
            .any(|entry| entry.contains(".env")));
        let markdown = reference.render_markdown();
        assert!(markdown.contains("command reference"));
        assert!(markdown.contains("## Global options"));
        assert!(markdown.contains("`--dry-run`"));
        assert!(markdown.contains("`--in <INPUT>`"));
        assert!(!markdown.contains("Values: `true`, `false`"));
        assert!(!markdown
            .lines()
            .any(|line| line.ends_with(' ') || line.ends_with('\t')));
    }

    #[test]
    fn reference_leaves_out_hidden_commands() {
        let reference = reference(crate::Cli::command(), crate::mcp::tools());
        assert!(!reference
            .commands
            .iter()
            .any(|command| command.name == "node"));
        assert!(!reference.render_markdown().contains("labcoat node"));
    }
}
