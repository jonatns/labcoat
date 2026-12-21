# Labcoat Playground

Write Rust, build an Alkane, and interact with it on an isolated Labcoat regtest chain. This app uses React, CodeMirror, a Node server, and the released [Labcoat CLI 0.6.0](https://github.com/jonatns/labcoat/releases/tag/cli-v0.6.0). No wallet connection or bitcoin is required.

## Try it

Open [play.labcoat.sh](https://play.labcoat.sh) and use the example name to switch contracts. Each has its own locally saved draft.

On phones, unedited examples open in **Interact** and run on your device. Tap **View code** after a call or choose an earlier call in **History** to see the relevant Rust. **Code → Edit Rust** opens the full editor. Switching views preserves the count until you edit the source. A saved draft opens directly in the editor.

| Open a browser preview                                                 | Try this                                   | What to look for                                       |
| ---------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------ |
| [Counter](https://play.labcoat.sh/?example=counter&mode=browser)       | Increment, decrement and reset             | State persists between calls                           |
| [Token](https://play.labcoat.sh/?example=token&mode=browser)           | Claim 10 units, mint 990, then claim again | An outgoing Alkane transfer and a 1,000-unit cap       |
| [Poll](https://play.labcoat.sh/?example=poll&mode=browser)             | Vote yes, then no                          | 50% approval, with repeat voting allowed until vote 10 |
| [Calculator](https://play.labcoat.sh/?example=calculator&mode=browser) | Multiply 6 by 7, then divide by zero       | A revert preserves the previous answer of 42           |

**Try in browser** runs the unmodified example’s precompiled WebAssembly in a dedicated worker. It provides a temporary map for storage and a synthetic Alkanes context. It can show outgoing transfers. It has no ledger, wallet, indexer, transaction IDs or chain fees. Restarting, editing, switching examples or reloading clears the preview. Choose **Restore starter → Restore only** to discard edits and use this mode again.

**Run** sends the current Rust source to the compiler and deploys the result to a fresh Labcoat regtest chain. This is the path for edits, real transaction traces, WASM and deployed ABI downloads. It works even without a browser preview. A successful deployment replaces this tab's previous regtest session, even when switching examples. On desktop the local development server automatically runs the starter on a clean visit to the root page.

### Edit the Counter on regtest

Click **Run**, then **Increment** and select the transaction to inspect its trace. Change `const STEP: u128 = 1;` to `const STEP: u128 = 7;` and press **Run** or Ctrl/⌘ + Enter. A successful build starts a fresh chain at zero. Increment now returns seven. An unsuccessful build keeps the previous deployment. While the source differs, writes and compiled artifact downloads are disabled.

- **Refresh count** reads the deployed state through `get_count`. **Reset** writes zero on the current chain.
- **Run** replaces the sandbox and its history. The same Alkane ID can recur on different chains.
- **Counter → Restore starter** replaces the browser draft with the original example.
- **Export** downloads the current draft as a Labcoat project, or the last matching deployment's WASM and ABI. The ZIP is built in the browser and includes locked dependencies, the selected source and starter tests. It excludes keys, runtime state and build caches. Update the tests if you change the behavior.

## Public access and usage

The playground is public. Each session gets its own regtest chain on a shared Vercel Sandbox. Each chain expires after about five idle minutes or when the shared sandbox reaches its 20-minute lifetime, whichever comes first. The source draft stays in the browser. Use **Run** to start over after expiry. Avoid putting secrets in the editor. Only the regtest build sends the draft to the server. Opening a clean browser preview and exporting a project use static files.

| Scope           | Limit                                                                            |
| --------------- | -------------------------------------------------------------------------------- |
| Each IP         | 5 runs within 40 total API requests per rolling minute                           |
| Shared sandbox  | 60 runs within 600 total API requests over its lifetime                          |
| Capacity        | 6 active sessions, 2 parallel compilations and 2 simultaneous chain starts       |
| Compiler        | 64 KiB source, 1 MiB WASM, 12 CPU seconds and 18 elapsed seconds per compilation |
| Vercel Firewall | 60 requests to `/api/` per IP per fixed minute                                   |

Failed builds and cache hits count toward the run limit. The app returns HTTP 429 when a quota fills. The firewall rule is configured separately in the Vercel project. The limits reduce usage but Vercel can still charge for compute, requests, storage and traffic. There is no dollar cap in the app.

## For a group of 100

Share one of the browser links above. In a local Chromium run, 100 tabs opened the editor and initialized WebAssembly together, 25 tabs per example. Each called a method and displayed the expected result. An additional increment changed only its own tab. There were zero API requests and zero page errors. This test uses one machine and a local static build. Public CDN capacity, mixed devices and 100 concurrent regtest builds remain untested.

Hosted regtest cannot serve 100 simultaneous deployments. It rejects excess demand with HTTP 429. Users behind a shared public IP share one quota. To offer a live compilation workshop, add a bounded job queue, independent compilation workers and a pool of isolated regtest sessions. Route calls by session and enforce shared admission and spend limits before provisioning. Measure queue time, time to first successful call, failure rate, memory and cost under a staged load test before raising capacity.

## Set up a development host

Run these commands from `apps/playground`. The app uses a separate npm lockfile to keep the Vercel build and the Ubuntu compiler image reproducible without installing the documentation workspace. For browser-only development, use `npm ci`, `VITE_HOSTED=1 npm run build` and `npx vite preview`. A static preview supports the examples only.

Use Linux x86-64 with unprivileged user namespaces enabled, Bubblewrap, util-linux (prlimit), Git, a native build toolchain, LLVM Clang with a WASM backend, protoc, pkg-config, WASI libc, rustup, Node 24, npm and the Labcoat 0.6.0 executable on PATH. The project pins Rust 1.100.0 and the two WebAssembly targets. Check the CLI binary's SHA-256 against its release checksum. Chromium is needed for UI tests.

```sh
npm ci
npm run prepare:counter
npm run build
npm start
```

Open http://127.0.0.1:3000 on the host. Setup fetches the matching Alkanes indexer, builds trusted dependencies from the locked starter, and records Cargo's compiler arguments. It needs network access. Use `CC_wasm32_unknown_unknown` to specify an alternate Clang path. Re-run preparation and restart after moving the checkout or changing the toolchain. Preparation records machine-specific paths under ignored `.lab/`.

## Test

```sh
npm test
npm run test:ui
node tests/examples-browser.mjs
node tests/regtest-examples.mjs
npm run test:workshop
cd project
labcoat test
labcoat test --e2e
```

The first suite checks compiler parity, diagnostics, dynamic ABI methods, large integers, network replacement and rate limits. The Playwright suite uses the running server and system Chromium (or CHROMIUM_PATH). It checks calls, refresh, compiler failure, an edited contract, exports, mobile isolation and restoring the template. The last two commands run the native contract harness and the two-wallet Labcoat integration test.

The example browser suite checks the picker, local execution, reverts, project exports, draft switching and mobile controls. The regtest suite uses four runs to check real deployments, calls and reconnects. The workshop script accepts only a local host, opens 100 Chromium tabs and blocks API and external requests.

The release includes compiled examples, so the static build does not need Rust. After changing one of the four trusted starter sources, run `npm run build:examples` on the prepared development host and commit the updated `examples/*.wasm` and `src/examples.json`. The script reads ABI metadata from each compiled contract. Local and hosted build environments may produce different binary hashes.

To verify the hosted Counter flow, use `BASE_URL=https://play.labcoat.sh npm run test:ui` from the prepared checkout. One pass uses five runs. Allow a minute between passes.

## Release on Vercel

The Git-linked production project is `labcoat-play` on the `idemresearch` team. Its production domain is `play.labcoat.sh`. The project root is `apps/playground`. Merge changes into `main` to deploy the UI, gateway and server modules automatically. The compiler toolchain is pinned separately in `snapshot.js`. The Vite build uses `VITE_HOSTED=1` and the Node 24 Function in `api/play.js` uses project-scoped Sandbox access. Keep the existing firewall rule enabled.

The original `labcoat-playground` Vercel project holds the public domain and forwards all paths to `https://labcoat-play.vercel.app` through a project-level rewrite. This keeps the public URL stable across releases. Keep the firewall active on both projects. Confirm that `https://play.labcoat.sh/revision.json` reports the intended main commit after a release. Roll back the Git-linked project to restore an earlier app version.

Only a validated **Run** request can start a new sandbox. Session reads, artifact requests and method calls require an existing sandbox. The Function starts a named, nonpersistent sandbox from a pinned image in `iad1` and reuses it for subsequent requests. The VM has no exposed ports or outbound network access. The Function passes JSON data into `server/dispatch.mjs` over the Sandbox SDK. The dispatcher calls the loopback server. Both processes run with Linux capabilities dropped. The gateway copies the bundled server modules onto a new worker at startup. A server code or snapshot change selects a new runtime, so active regtest sessions can expire at release. Preview and production use different worker names.

For changes to the compiler toolchain, VM dependencies or pinned Cargo project, rebuild the image before deploying the web app.

1. Create a clean, network-enabled x86-64 Ubuntu 26.04 build sandbox in the same project and region. Use Node 24. Copy only the tracked files from `git archive HEAD:apps/playground package.json package-lock.json project server tests scripts/bootstrap.sh` to `/vercel/playground`. Keep credentials, user submissions and local caches out of the image.
2. Run `bash scripts/bootstrap.sh` there as the sandbox user with sudo available. This sets up the trusted prerequisites, compiles the Cargo dependencies and checks the result. Snapshot the clean build sandbox.
3. Run `node scripts/pin.mjs <bootstrap-snapshot-id>` in a checkout with the project's Vercel Sandbox credentials. It verifies the runtime offline with reduced privileges and writes the new non-expiring snapshot ID to `snapshot.js`. Keep that file with the release. Snapshot IDs are scoped to the Vercel project.
4. Deploy the web app, verify the hosted flow, and keep the previous snapshot available for rollback. Reverting the deployment also selects its previous snapshot. Track storage costs for retained images.

## Scope and trust boundaries

- Only the selected example’s `lib.rs` is editable. The hosted compiler uses the same pinned Counter Cargo package for every submission. The Rust type sets the contract name. The exported project names its package after the example. Initialization takes no parameters. The inspector expects a `get_count() -> u128` ABI entry. Additional nonzero methods are treated as writes and can take positional u128 arguments. The UI does not infer read-only behavior for arbitrary contracts.
- The worker accepts a bundled WASM module after the browser checks both the source and artifact SHA-256 hashes against the release manifest. Its HTTP response policy disables networking. The worker implements the context and storage imports used by these examples. It cannot compile arbitrary Rust.
- The browser saves drafts locally. Run sends the source to this server. Fixed rustc arguments, a read-only dependency tree, a private Bubblewrap namespace without networking, and CPU, memory, file and time limits constrain compilation. Submitted code never supplies Cargo configuration. The process keeps a bounded cache of builds keyed by source hash.
- Each deployment gets a temporary directory, loopback RPC port, built-in test wallet and Labcoat Network instance. Labcoat runs its development chain and Alkanes indexer and records chain data in that directory. No public-network RPC or user key is accepted. Each call reads the count again from indexed state. Funding, signatures, commit, reveal, and method calls are regtest-only.
- The browser keeps a temporary session ID in tab storage. The server retains up to 80 receipts per session. Stopping the server ends sessions. A successful rerun retires the preceding session.
- Local development allows 12 sessions with a 30-minute idle timeout. Keep the local server private. The public rate limits depend on the hosted gateway and the isolated sandbox. The public MVP has no accounts or per-user VMs. Treat the random session ID as a temporary bearer credential. Only use public test code. The controls reduce exposure to untrusted submissions, but a shared host still has cross-session and resource-exhaustion risks. No independent security audit has been performed.

The Counter project was adapted from the Labcoat CLI starter under its [MIT license](project/LICENSE). The Rust file icon comes from [Simple Icons](https://simpleicons.org/).
