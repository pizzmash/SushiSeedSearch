#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .tools
sdk=${WASI_SDK_PATH:-"$PWD/.tools/wasi-sdk"}
if [[ ! -x "$sdk/bin/clang++" ]]; then
  if [[ "$(uname -sm)" != 'Linux x86_64' || -n "${WASI_SDK_PATH:-}" ]]; then
    echo 'Set WASI_SDK_PATH to a WASI SDK 35 installation.' >&2
    exit 1
  fi
  archive=.tools/sdk.tar.gz
  curl -fsSL --retry 3 https://github.com/WebAssembly/wasi-sdk/releases/download/wasi-sdk-35/wasi-sdk-35.0-x86_64-linux.tar.gz -o "$archive"
  echo "92848e3c1e3ba924d88489232ab916af7e7ff143ae9dd5f0e437ee0ba4e88d72  $archive" | sha256sum -c -
  mkdir -p "$sdk"
  tar xzf "$archive" --strip-components=1 -C "$sdk"
fi
build=$(mktemp -d .tools/build-XXXXXX)
cp -R web/. "$build/"
compile() {
  "$sdk/bin/clang++" -std=c++17 -O3 -flto -ffp-contract=off -Wall -Wextra \
    -fno-exceptions -fno-rtti -mexec-model=reactor -Wl,--strip-all "$@"
}
compile engine/{planner,setup,match}.cpp -o "$build/engine.wasm" \
  -Wl,--export={scratch,solve_at,sample_clocks,completions,begin_trace,trace_data,end_trace,preparation,visible,playback}
compile engine/scan.cpp -msimd128 -Wl,--export={scan,scratch} -o "$build/scan.wasm"
node scripts/publish.js "$build"
