
#!/usr/bin/env bash
set -euo pipefail

BASE_URL="https://raw.communitydragon.org/15.9/plugins/rcp-fe-lol-static-assets/global/default/sounds"
# Always write to <project>/public/sounds, whatever directory the script is run from.
OUTPUT_DIR="$(cd "$(dirname "$0")/.." && pwd)/public/sounds"

mkdir -p "$OUTPUT_DIR"

declare -A FILES=(
  ["roll.ogg"]="sfx-uikit-button-generic-click.ogg"
  ["buy.ogg"]="sfx-uikit-click-generic.ogg"
  ["sell.ogg"]="sfx-uikit-button-generic-click.ogg"
  ["drag.ogg"]="sfx-uikit-drag.ogg"
  ["drop.ogg"]="sfx-uikit-drop.ogg"
  ["hover.ogg"]="sfx-uikit-button-generic-hover.ogg"
  ["click.ogg"]="sfx-uikit-grid-click.ogg"
)

for TARGET in "${!FILES[@]}"; do
    SOURCE="${FILES[$TARGET]}"
    DEST="$OUTPUT_DIR/$TARGET"

    echo "Downloading: $SOURCE"

    if curl -fLsS --retry 3 \
        "$BASE_URL/$SOURCE" \
        -o "$DEST"; then

        if file "$DEST" | grep -qiE 'audio|ogg'; then
            echo "  OK: $DEST"
        else
            echo "  ERROR: Invalid audio file"
            rm -f "$DEST"
        fi
    else
        echo "  FAILED: $SOURCE"
        rm -f "$DEST"
    fi
done

echo ""
echo "Downloaded files:"
find "$OUTPUT_DIR" -type f -name '*.ogg' -printf '%f (%s bytes)\n'
