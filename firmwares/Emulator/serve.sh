#!/bin/sh
# serves the firmwares folder, then open http://localhost:8000/Emulator/web/
cd "$(dirname "$0")/.."
python3 -m http.server "${1:-8000}"
