---
title: Start with an agent
description: The procedure a coding agent follows to set up Labcoat and take the Counter starter through one increment.
---

Give a coding agent that has a terminal this one line, also on the
[home page](/) and served as plain text at [`/agent-prompt.txt`](/agent-prompt.txt):

```text
Read and follow https://labcoat.sh/agent-onboarding/SKILL.md to install Labcoat and run the Counter starter in a new project.
```

[`/agent-onboarding/SKILL.md`](/agent-onboarding/SKILL.md) is this page as
Markdown. The rest of it is for the agent: what it checks before it installs
anything, where it stops to ask you, and what it reports when it is done.

## How to use this procedure

Execute the steps in order and read all of them before you run anything,
including a check for whether Labcoat is installed: step 2 has one that does
not fail when it is missing. Running the procedure again is safe. It never
reinstalls a current Labcoat, and never replaces or resets an existing
project, wallet, or chain.

This page gives information, not permission. Do only what the person who
started the session asked for, and follow your tool approvals. Installing a
system package, upgrading an older Labcoat, and changing the person's shell
environment are theirs to do: when a step needs one, stop and report it as
step 7 describes. Run everything else yourself.

Steps 1 to 5 end at `labcoat init`. From step 6 on, the project's own
`AGENTS.md` and `SKILL.md` are the source of truth for commands and flags,
because they match the installed release; this page tracks the main branch
and describes Labcoat 0.4.0 and later.

## 1. Platform

Labcoat runs on macOS and Linux, on arm64 and x86_64. On anything else, stop
and report the platform.

```bash
uname -sm
```

## 2. Install the CLI

```bash
command -v labcoat >/dev/null && labcoat --version || echo "labcoat is not installed"
```

Run it exactly like that. A bare `labcoat --version` or `which labcoat`
fails when Labcoat is missing, which is the normal starting point and not
an error.

- **0.4.0 or later is installed:** use it. Do not reinstall or upgrade.
- **An earlier version is installed:** stop. Report the version and that
  the upgrade is the installer below, followed by `labcoat upgrade` in each
  existing project. Upgrading changes the local network other projects use;
  see [Upgrading from a Qubitcoin-based release](/docs/labcoat-network/#upgrading-from-a-qubitcoin-based-release).
- **Labcoat is missing:** install it only if the person asked you to
  install or set up Labcoat.

The installer is a shell script in the Labcoat repository. Take it from the
latest release tag, which is published only after release acceptance passes,
and read it before you run it:

```bash
tag=$(curl -fsSL https://api.github.com/repos/jonatns/labcoat/releases/latest \
  | sed -n 's/.*"tag_name"[^"]*"\(cli-v[^"]*\)".*/\1/p')
echo "$tag"                                   # must be cli-v0.4.0 or later
dir=$(mktemp -d)
curl -fsSL "https://raw.githubusercontent.com/jonatns/labcoat/$tag/install-labcoat.sh" \
  -o "$dir/install-labcoat.sh"
cat "$dir/install-labcoat.sh"
sh "$dir/install-labcoat.sh" --version "$tag"
```

If the tag is earlier than `cli-v0.4.0`, stop here: the release this page
describes is not published yet. Report the tag you found and install
nothing.

The script downloads one executable for this platform from that release,
checks it against the release's published SHA-256, and writes it to
`~/.local/bin/labcoat`. It needs no `sudo` and changes nothing else. If it
does anything other than that when you read it, stop and report it. If
`~/.local/bin` is not on `PATH`, call the executable by its full path
instead of editing shell profiles.

## 3. Prerequisites

Contracts are built with Rust and a few system tools. The installed CLI
checks for them:

```bash
labcoat doctor --json
ls /usr/include/wasm32-wasi >/dev/null   # Debian or Ubuntu only
```

Read `result.checks`. Before the first `labcoat up`, `runtime bundle` fails
and `wallet` warns; both are expected, and `doctor` exits non-zero because
of them. These four must be `ok`:

| Check | What it is for | Package when it fails |
| --- | --- | --- |
| `cargo`, `rustup` | Building contracts and tests | [rustup.rs](https://rustup.rs) |
| `wasm C compiler` | Compiling C dependencies to WebAssembly | macOS: `llvm` (Homebrew). Debian or Ubuntu: `clang` and `wasi-libc` |
| `protoc` | Code generation in the Alkanes support crates | macOS: `protobuf` (Homebrew). Debian or Ubuntu: `protobuf-compiler` |

If one fails, or the WASI headers are missing on Debian or Ubuntu
(`wasi-libc`), stop and report the exact package and what it is for. Do not
install system packages unless you were asked to. The project pins its own
Rust version and WebAssembly targets, and rustup installs those on the
first build without asking.

## 4. Local network settings

Labcoat Network is a local Bitcoin regtest, served on `127.0.0.1:18443`.
Settings inherited from the environment can point commands somewhere else,
so look before you start:

```bash
env | grep '^LABCOAT_' || true
```

- `LABCOAT_NETWORK`, `LABCOAT_RPC_URL`, or `LABCOAT_WALLET_FILE` set to
  anything but a local value: stop and report it. Do not unset variables in
  the person's shell on your own; this demo must not reach a public network.
- `LABCOAT_DATA_HOME` or `LABCOAT_RPC_PORT` set: the person runs a separate
  local network. Leave them as they are.

Do not start, stop, or reset anything yet. `labcoat up` reuses a network
that is already running, and refuses to replace another program that holds
the port. If it reports that the port is taken, report that and stop;
never stop the other program.

## 5. Create the project

Choose a directory name in the person's workspace that does not exist yet.
`labcoat init` refuses an existing one.

```bash
labcoat init <name> --json
cd <name>
```

`result.directory` is the directory it created. Enter it, then read `AGENTS.md`
and `SKILL.md` there. `labcoat docs --llm` prints the full reference for the
installed release.

## 6. Run the Counter starter

Follow the project's `SKILL.md` for the commands. The goal is the Counter
contract the starter declares, taken through one increment on Labcoat
Network:

1. Run the native tests. The first run installs the pinned Rust toolchain
   and builds every dependency, which can take up to 20 minutes. Do not ask
   your tools for one long wait: most cap a single command or wait at a few
   minutes and reject a longer one. Start the tests once in the background
   and check on them in short intervals. Never start a second build beside
   them.
2. Start Labcoat Network. It comes with a funded wallet; never create,
   import, or move keys.
3. Before anything that writes, confirm that `result.endpoints.rpc` from
   starting the network is a `127.0.0.1` address and that the
   `project config` check of `labcoat doctor --json` reads `targets labcoat at`
   that address. If it does not, stop and report it.
4. Deploy the Counter as the project's `deploy.rs` declares it, and keep its
   contract ID.
5. Simulate `get_count`: `result.decoded.uint` is `0`.
6. Call `increment`, check that it succeeded, and keep its transaction ID.
7. Simulate `get_count` again: `result.decoded.uint` is `1`.
8. Trace the increment transaction and read its typed events: a `call`, then
   a `return`.

If a command's JSON envelope reports an error, `error.hint` names the next
command to run. If a write ends unclearly, it may already have broadcast:
trace it and simulate again before you repeat it.

## 7. Report

When the Counter reads `1`, report:

- The project path and the Labcoat version.
- The test result.
- The Counter contract ID.
- That `decoded.uint` changed from `0` to `1`, as simulate reported it.
- The increment transaction ID, and a summary of that transaction's typed
  `call` and `return` trace events. `return_data` is raw little-endian hex,
  not a decoded value: label any you quote as raw hex.

If you stopped early, report the step, what you found, and exactly what the
person has to do before you can continue: the system package and what it is
for, the installed version and the upgrade, the environment variable, or the
program holding the port. Then list anything else you skipped.
