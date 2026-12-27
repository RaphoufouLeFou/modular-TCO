#!/bin/sh
# compiles every .cpp of this folder to WebAssembly:
#   logic.wasm            to load from the site ("Charger un .wasm")
#   ../js/data/logic.js   the logic the site starts with
#
# ./build.sh                       example or your main.cpp
# ./build.sh ../x/a.cpp ../x/b.cpp more sources
# INC="-I../TcoLib/include" ./build.sh ...   more headers
#
# needs wasi-sdk (.wasi-sdk or WASI_SDK_PATH), or on Ubuntu:
#   clang lld wasi-libc libc++-18-dev-wasm32 libc++abi-18-dev-wasm32

set -e
MORE=""
for f in "$@"; do
    MORE="$MORE $(realpath "$f")"
done
cd "$(dirname "$0")"

SDK=${WASI_SDK_PATH:-.wasi-sdk}
if [ -z "$CXX" ] && [ -x "$SDK/bin/clang++" ]; then
    CC=$SDK/bin/clang
    CXX=$SDK/bin/clang++
fi
CC=${CC:-clang}
CXX=${CXX:-clang++}

# wasi-sdk names the target wasm32-wasip1, Ubuntu's packages wasm32-wasi
TARGET=wasm32-wasi
if [ -d "$(dirname "$(command -v "$CXX")")/../share/wasi-sysroot/lib/wasm32-wasip1" ]; then
    TARGET=wasm32-wasip1
fi

# your packets.hpp first: COMMON_LIB=../../CommonLib ./build.sh
COMMON=${COMMON_LIB:-common}
if [ ! -f "$COMMON/packets.hpp" ]; then
    echo "packets.hpp not found in $COMMON"
    exit 1
fi

FLAGS="--target=$TARGET -Os -Wall -Wextra -I. -I$COMMON $INC"
CXXFLAGS="$FLAGS -std=gnu++17 -fno-exceptions -fno-rtti"

rm -rf build
mkdir -p build
OBJ=""
for f in *.cpp $MORE; do
    o=build/$(echo "$f" | tr '/.' '__').o
    case "$f" in
        *.c) $CC $FLAGS -c "$f" -o "$o" ;;
        *) $CXX $CXXFLAGS -c "$f" -o "$o" ;;
    esac
    OBJ="$OBJ $o"
done

$CXX --target=$TARGET -mexec-model=reactor -Wl,--strip-all $OBJ -lc++abi \
    -o logic.wasm
rm -rf build

# base64 so that index.html still opens with a double click
{
    printf '// genere par emulator/build.sh\nBackend.example = "'
    base64 < logic.wasm | tr -d '\n'
    printf '";\n'
} > ../js/data/logic.js
echo "logic.wasm: $(wc -c < logic.wasm) bytes"
