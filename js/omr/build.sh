#!/bin/sh
# Compila lector.c a WebAssembly. Només cal si es toca lector.c o pesos.h: lector.wasm ja és al repositori.
# Requereix clang amb el backend wasm32 i lld (a Debian o Ubuntu: apt install clang lld).
set -e
cd "$(dirname "$0")"
clang --target=wasm32 -O3 -msimd128 -nostdlib -ffast-math -fvisibility=hidden \
  -Wl,--no-entry -Wl,--export-dynamic -Wl,-z,stack-size=1048576 -Wl,--strip-all \
  -o lector.wasm lector.c
ls -l lector.wasm
