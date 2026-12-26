#!/bin/sh
# builds web/tco.wasm from TcoLib/src. The stub fills every function the
# library does not define yet. "./build.sh stub" ignores TcoLib/src
# needs get-wasi-sdk.sh, or clang + lld + the wasi packages (see README.md)

set -e
cd "$(dirname "$0")"

# local wasi-sdk (get-wasi-sdk.sh) first, then the system clang
SDK=${WASI_SDK_PATH:-.wasi-sdk}
if [ -z "$CXX" ] && [ -x "$SDK/bin/clang++" ]; then
    CC=$SDK/bin/clang
    CXX=$SDK/bin/clang++
fi
CC=${CC:-clang}
CXX=${CXX:-clang++}
OUT=build

# wasi-sdk names the target wasm32-wasip1, Ubuntu's packages wasm32-wasi
TARGET=wasm32-wasi
if [ -d "$(dirname "$(command -v "$CXX")")/../share/wasi-sysroot/lib/wasm32-wasip1" ]; then
    TARGET=wasm32-wasip1
fi
echo "compiler: $CXX ($TARGET)"

LIB_SRC=""
if [ "$1" != "stub" ]; then
    LIB_SRC=$(find ../TcoLib/src ../TcoLib/third_party -name '*.c' -o -name '*.cpp' 2>/dev/null || true)
fi
if [ -z "$LIB_SRC" ]; then
    echo "library: stub only"
else
    echo "library: TcoLib/src, the stub fills the rest"
fi

# the stub needs cJSON: the library's copy if it has one, else the stub's
STUB_SRC="stub/tco_stub.cpp"
if ! echo "$LIB_SRC" | grep -q 'cJSON\.c'; then
    STUB_SRC="$STUB_SRC stub/cJSON.c"
fi

# every TcoLib folder holding headers, then the stub's cJSON.h last
INC="-I../TcoLib/include -I../CommonLib"
for d in $(find ../TcoLib -name '*.h' -o -name '*.hpp' 2>/dev/null | xargs -r -n1 dirname | sort -u); do
    INC="$INC -I$d"
done
INC="$INC -Istub"

FLAGS="--target=$TARGET -Os -Wall -Wextra"
CXXFLAGS="$FLAGS -std=gnu++17 -fno-exceptions -fno-rtti"

rm -rf $OUT
mkdir -p $OUT
OBJ=""
for f in $LIB_SRC $STUB_SRC src/emulator.cpp src/wasm_runtime.cpp; do
    o=$OUT/$(echo "$f" | tr '/.' '__').o
    case "$f" in
        *.c) $CC $FLAGS $INC -c "$f" -o "$o" ;;
        *) $CXX $CXXFLAGS $INC -c "$f" -o "$o" ;;
    esac
    OBJ="$OBJ $o"
done

$CXX --target=$TARGET -mexec-model=reactor -Wl,--strip-all $OBJ -lc++abi -o web/tco.wasm
echo "web/tco.wasm: $(wc -c < web/tco.wasm) bytes"
