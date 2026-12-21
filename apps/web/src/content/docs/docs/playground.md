---
title: Labcoat Playground
prev:
  link: /docs/
  label: Overview
description: Run four Alkanes examples in your browser, edit Rust, deploy to a temporary Bitcoin regtest chain, and export a project for the Labcoat CLI.
---

Try your first Alkane without installing Rust, connecting a wallet, or spending
bitcoin. Start with Counter, change how much it adds, then inspect a transaction
on Labcoat Network.

**[Open in Playground](https://play.labcoat.sh/?example=counter&mode=browser)**

## Run an example in your browser

Select **Increment** twice. The count goes from 0 to 2. Select **Decrement**
to bring it back to 1. On a phone, the example opens in **Interact**.
Tap **View code** to see the Rust behind the last call, or **History** to
inspect an earlier call.

The links below start each example in browser mode. To switch examples, tap
the contract name. On desktop, select **Try in browser** if prompted.

| Example | Try it | Expected result |
| --- | --- | --- |
| [Counter](https://play.labcoat.sh/?example=counter&mode=browser) | Select **Increment**, then **Reset**. | The count returns to 0. |
| [Token](https://play.labcoat.sh/?example=token&mode=browser) | Select **Claim**, mint 990 more units with **Mint**, then claim again. | The first claim issues 10 units. At 1,000 units the next claim fails. |
| [Poll](https://play.labcoat.sh/?example=poll&mode=browser) | Select **Vote yes**, then **Vote no**. | Approval is 50%. Repeat votes are allowed until the tenth vote closes the poll. |
| [Calculator](https://play.labcoat.sh/?example=calculator&mode=browser) | Multiply 6 by 7, then divide 10 by 0. | The division fails and the last successful result stays at 42. |

Browser mode runs the example's precompiled WebAssembly (WASM) on your device.
Calls use temporary storage. They don't create blockchain transactions.
Editing the source, reloading, or switching examples clears that state.

Each example has its own saved draft in this browser. If you see an edited
draft, export it before choosing **Restore starter** and **Restore only**
from the example menu. That replaces your edits with the original source.

## Edit Rust and deploy on regtest

:::caution[Use public example code]
**Run** sends your Rust source to a shared compiler. Keep private code,
seed phrases, wallet keys, and API credentials out of the editor.
:::

1. Return to **Counter** and open `lib.rs`. On a phone, choose **Code → Edit Rust**.
   Change `const STEP: u128 = 1;`
   to `const STEP: u128 = 7;`. Editing ends the browser preview.
2. Press **Run** or **Ctrl+Enter** (**⌘+Enter** on macOS). The server compiles
   the Rust to WASM and deploys it to a fresh Labcoat regtest chain with a
   funded test wallet. The count starts at 0.
3. Select **Increment**. The count should now be 7. Open the transaction in
   **Transaction history** to see its execution trace.
4. Open **ABI** to inspect the deployed contract's methods, parameters, and
   opcodes. The Playground calls `get_count` after each write to read the new state.

If compilation fails, select a diagnostic under **Problems** to jump to the
source line. A failed build leaves the previous deployment intact. Each
successful **Run** replaces the previous chain and its history in this tab.
Use **Reset** to clear the count on the current chain.

## Export a project and continue locally

In the mobile preview, choose **More options (⋯) → Export project (.zip)**.
In the editor, choose **Export → Labcoat project (.zip)** to download your current draft,
Cargo files, deployment script, and starter tests. The browser creates the ZIP
locally, even if the draft has a compiler error. Wallets, transaction history,
and chain state stay out of the archive.

[Install Labcoat and the build prerequisites](/docs/getting-started/installation/),
extract the ZIP, and open the directory containing `labcoat.toml`.
If you changed `STEP` to 7, update the Counter tests that expect increments of
1, or restore the starter before exporting. For Counter, run these commands
from the extracted project.

```bash
labcoat doctor
labcoat test
labcoat up
labcoat plan
labcoat deploy
labcoat call counter increment
labcoat simulate counter get_count
```

The final command reads the count on your local chain. Continue with
[Your first contract](/docs/tutorials/first-contract/) to add a method and
test it. If you only need the compiled files, **Export** also offers the
WASM and ABI after a successful regtest deployment that matches the editor.

## Limits and session expiry

- The editor supports one Rust source file with pinned dependencies. Keep
  initialization parameterless and provide a `get_count` method returning
  `u128`. Method arguments must be unsigned 128-bit integers.
- The hosted compiler accepts up to 64 KiB of source and 1 MiB of compiled
  WASM. Each compilation has 12 seconds of CPU time and 18 seconds of elapsed time.
- Each IP address shares a limit of 5 runs and 40 total API requests per minute.
  A shared runtime allows 60 runs and 600 total requests over its 20 minutes,
  with up to 2 concurrent builds and 6 active regtest sessions.
- A regtest session expires after about 5 idle minutes or when the shared
  runtime ends. Press **Run** again for a fresh chain. If you see a capacity
  warning, wait for the indicated time or use **Try in browser** with a starter.
  Browser previews use no hosted compiler quota.
