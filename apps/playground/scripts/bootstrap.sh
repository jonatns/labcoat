#!/usr/bin/env bash
# Run in a new, empty Vercel build sandbox with the trusted source checkout.
set -euo pipefail
cd /vercel/playground
test ! -e .lab
sudo apt-get update
sudo env DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
  ca-certificates curl git clang gcc libc6-dev make pkg-config protobuf-compiler \
  libprotobuf-dev libssl-dev bubblewrap util-linux
set -euo pipefail
mkdir -p /vercel/playground/bin
cd /vercel/playground/bin
url=https://github.com/jonatns/labcoat/releases/download/cli-v0.6.0
for f in labcoat-linux-x86_64.sha256 labcoat-linux-x86_64; do curl -fsSL --retry 2 "$url/$f" -o "$f"; done
sha256sum -c labcoat-linux-x86_64.sha256
mv labcoat-linux-x86_64 labcoat
chmod +x labcoat
./labcoat --version
curl -fsSL --retry 2 https://sh.rustup.rs -o /tmp/rustup.sh
sh /tmp/rustup.sh -y --profile minimal --default-toolchain 1.100.0 --target wasm32-unknown-unknown,wasm32-wasip1 --component rustfmt,clippy --no-modify-path
cd /vercel/playground
export PATH="$PWD/bin:$HOME/.cargo/bin:$PATH" CARGO_NET_GIT_FETCH_WITH_CLI=true CARGO_BUILD_JOBS=2
npm ci --ignore-scripts --omit=dev --no-audit --no-fund
npm run prepare:counter
setpriv --no-new-privs --ambient-caps=-all --inh-caps=-all --bounding-set=-all \
  node --test tests/counter.test.mjs tests/limits.test.mjs
