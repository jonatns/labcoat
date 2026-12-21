# Labcoat Counter

The editable contract lives in `contracts/counter/src/lib.rs`. The playground export uses your current source, even if you have not run it yet.

## Run locally

Install [Labcoat CLI 0.6.0](https://github.com/jonatns/labcoat/releases/tag/cli-v0.6.0), rustup, a C compiler, LLVM Clang with WebAssembly support, WASI libc and protoc. The Rust toolchain file pins the compiler and targets. From this directory, run the following against a local Labcoat Network.

```sh
labcoat test
labcoat up --ci
labcoat plan
labcoat deploy
labcoat call counter increment
labcoat simulate counter get_count
```

The starter initializes count to zero. Increment adds STEP and rejects overflow. Decrement subtracts STEP with a floor of zero. Reset writes zero. The included tests cover the original STEP of 1. Adjust the test expectations when you change the behavior. Use `labcoat test --e2e` to exercise the contract across wallets. The local network uses regtest funds only.
