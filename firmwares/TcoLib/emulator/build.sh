#!/bin/sh

set -e
cd "$(dirname "$0")/.."

CXX=${CXX:-${WASI_SDK_PATH:+$WASI_SDK_PATH/bin/}clang++}
command -v "$CXX" > /dev/null || { echo "$CXX not found"; exit 1; }

OUT=$(mktemp -d)
trap 'rm -rf "$OUT"' EXIT

cat > "$OUT/try.cpp" << 'EOF'
#include <vector>
int main() { return (int)std::vector<int>(2).size(); }
EOF
LINK="-mexec-model=reactor -lc++abi"
FLAGS=""
for target in wasm32-wasip1 wasm32-wasi; do
    for root in "" "--sysroot=/usr/share/wasi-sysroot"; do
        if [ -z "$FLAGS" ] && "$CXX" --target=$target $root -fno-exceptions \
            "$OUT/try.cpp" emulator/emu/runtime.cpp -o "$OUT/try.wasm" \
            $LINK 2> "$OUT/log.txt"; then
            FLAGS="--target=$target $root"
        fi
    done
done
if [ -z "$FLAGS" ]; then
    cat "$OUT/log.txt"
    echo "$CXX cannot build for WebAssembly, see the packages in $0"
    exit 1
fi

SRC=""
for f in src/*.cpp; do
    case "$f" in
        src/addon.cpp) ;;
        *) SRC="$SRC $f" ;;
    esac
done

"$CXX" $FLAGS -Os -Wall -Wextra -std=gnu++17 -fno-exceptions -fno-rtti \
    -Iinclude -Iemulator/emu $SRC tests/fakes.cpp emulator/*.cpp \
    emulator/emu/*.cpp $LINK -Wl,--strip-all -o logic.wasm

echo "$(pwd)/logic.wasm: $(wc -c < logic.wasm) bytes"
