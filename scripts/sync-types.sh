#!/usr/bin/env bash
set -e
DEST="../ems-frontend/src/shared/types-backend"
mkdir -p "$DEST"
cp -r src/shared/types/. "$DEST/"
echo "Types synced to $DEST"
