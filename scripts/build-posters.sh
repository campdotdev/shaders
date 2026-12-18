#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

CLI="node packages/shaders-cli/dist/index.js poster"
COMPONENTS_DIR="apps/docs/src/app/components"
OUT_DIR="apps/docs/public/posters"
WIDTH=1080
HEIGHT=720

THUMBNAILS_ONLY=0
case "${1:-}" in
  "") ;;
  --thumbnails-only) THUMBNAILS_ONLY=1 ;;
  *)
    echo "error: unknown argument $1. The only option is --thumbnails-only." >&2
    exit 1
    ;;
esac

if [ "$THUMBNAILS_ONLY" = 0 ] && [ ! -f packages/shaders-cli/dist/index.js ]; then
  echo "error: CLI not built. Run: pnpm --filter @camp-dev/shaders-cli build" >&2
  exit 1
fi

for pair in \
  "linear-gradient:png" \
  "simplex-noise:png" \
  "aurora:jpg:#0b0f1a" \
  "grain:jpg" \
  "mesh-gradient:jpg" \
  "wave-lines:jpg" \
  "vignette:jpg" \
  "dot-field:png:#0a0a14:2048x1280:360" \
  "radial-gradient:jpg" \
  "god-rays:jpg:#0b0f1a" \
  "conic-gradient:jpg" \
  "liquid-gradient:jpg" \
  "dither:jpg" \
  "voronoi:jpg" \
  "fractal-noise:jpg" \
  "blobs:jpg" \
  "led-wall:jpg:#0b0f0d" \
  "cursor-ripple:jpg" \
  "cursor-smudge:jpg" \
  "cursor-spotlight:jpg" \
  "cursor-trail:jpg" \
  "fluted-glass:jpg::896x598" \
  "heat-shimmer:jpg" \
  "bloom:jpg" \
  "radial-wipe:jpg:#0b0f0d" \
  "dissolve:jpg:#0b0f0d" \
  "palette-map:jpg" \
  "ribbon:jpg:#0b0915" \
  "swells:jpg:#0b0f0d"; do
  IFS=':' read -r name format background size crop delay <<< "$pair"
  width="$WIDTH"
  height="$HEIGHT"
  if [ -n "${size:-}" ]; then
    width="${size%x*}"
    height="${size#*x}"
  fi
  poster="${OUT_DIR}/${name}.${format}"
  if [ "$THUMBNAILS_ONLY" = 0 ]; then
    echo "==> $name ($format, ${width}x${height})"
    args=(
      --source "${COMPONENTS_DIR}/${name}/scene.tsx"
      --output "$poster"
      --format "${format}"
      --width "$width"
      --height "$height"
    )
    if [ -n "$background" ]; then
      args+=(--background "$background")
    fi
    if [ -n "${delay:-}" ]; then
      args+=(--capture-delay "$delay")
    fi
    $CLI "${args[@]}"
  fi
  thumbnail_args=("$poster")
  if [ -n "${crop:-}" ]; then
    thumbnail_args+=(--crop "$crop")
  fi
  node scripts/build-thumbnail.mjs "${thumbnail_args[@]}"
done

if [ "$THUMBNAILS_ONLY" = 1 ]; then
  echo "All thumbnails regenerated."
  exit 0
fi

mkdir -p "${OUT_DIR}/gallery"
for entry in \
  "reeded-glass:ReededGlass" \
  "bit-comet:BitComet" \
  "drift:Drift" \
  "slipstream:Slipstream"; do
  IFS=':' read -r slug export_name background <<< "$entry"
  echo "==> gallery/${slug} (jpg, ${WIDTH}x${HEIGHT})"
  gallery_args=(
    --source "apps/docs/src/compositions/${slug}/generated/default.tsx"
    --export-name "$export_name"
    --output "${OUT_DIR}/gallery/${slug}.jpg"
    --format jpg
    --width "$WIDTH"
    --height "$HEIGHT"
  )
  if [ -n "${background:-}" ]; then
    gallery_args+=(--background "$background")
  fi
  $CLI "${gallery_args[@]}"
done

echo "==> aurora-hero (jpg, 1636x696)"
$CLI \
  --source "${COMPONENTS_DIR}/aurora/scene.tsx" \
  --output "${OUT_DIR}/aurora-hero.jpg" \
  --format jpg \
  --width 1636 \
  --height 696 \
  --background "#0b0f1a"

for pair in \
  "simplex-noise:png" \
  "mesh-gradient:jpg" \
  "wave-lines:jpg:#0a0a14" \
  "voronoi:jpg" \
  "dither:jpg" \
  "god-rays:jpg:linear-gradient(to top, #131b31, #0b0f1a)" \
  "led-wall:jpg:#0b0f0d"; do
  IFS=':' read -r name format background <<< "$pair"
  echo "==> ${name}-card ($format, 320x233)"
  card_args=(
    --source "${COMPONENTS_DIR}/${name}/scene.tsx"
    --output "${OUT_DIR}/${name}-card.${format}"
    --format "$format"
    --width 320
    --height 233
  )
  if [ -n "$background" ]; then
    card_args+=(--background "$background")
  fi
  $CLI "${card_args[@]}"
done

echo "==> banner (jpg, 1728x200)"
$CLI \
  --source apps/docs/src/components/section-banner/banner-scene.tsx \
  --output "${OUT_DIR}/banner.jpg" \
  --format jpg \
  --width 1728 \
  --height 200 \
  --background "#0b0f0d"

echo "All posters regenerated."
