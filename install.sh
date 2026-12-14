#!/usr/bin/env bash
set -euo pipefail

source_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
app_home=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
paths=(layouts/retropet.json layouts/retropet.png themes/retropet.json)
for mod in "$source_dir"/mods/retropet-*; do
  paths+=("mods/${mod##*/}")
done

for path in "${paths[@]}"; do
  target="$app_home/$path"
  if [[ -L "$target" && $(readlink "$target") == "$source_dir/$path" ]]; then
    continue
  fi
  if [[ -e "$target" || -L "$target" ]]; then
    printf 'Existing installation at %s. Move it aside before linking RetroPet.\n' "$target" >&2
    exit 1
  fi
done

mkdir -p -- "$app_home"/{layouts,themes,mods}
for path in "${paths[@]}"; do
  target="$app_home/$path"
  [[ -L "$target" ]] || ln -s -- "$source_dir/$path" "$target"
done
