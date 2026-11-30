#!/usr/bin/env bash
# Regenerate every committed poster image from its docs scene module.
# Each poster's --source is the SAME scene the live docs page renders, so the
# poster cannot drift from the demo. Runs one at a time: the poster dev server
# binds a fixed port and concurrent runs collide.
#
# After each capture, build-thumbnail.mjs cuts the component's card thumbnail
# for the components index from the new poster. Pass --thumbnails-only to
# re-cut every thumbnail from the committed posters without capturing any.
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

# name:format[:background][:WxH][:crop][:delay] entries (png for the flat shaders, jpg
# for the busy ones; background is optional and only needed for shaders with a
# transparent base layer, e.g. aurora, so they flatten onto a sensible color;
# WxH overrides the default capture size and is only needed for pixel-sized
# shaders like dot-field, whose posters render pixel-locked in the demo — see
# DemoPoster's pixelSize prop — and so must be captured at least as large as
# any demo box they'll be cropped into)
#
# fluted-glass is captured at the widest demo box: the 4xl column's 896px at
# 3:2, rounded up to 598. Its flutes are sized in CSS pixels, so its poster
# renders pixel-locked too. The scene fits the photo under the glass to this
# size in every box, so a narrower box shows the middle of the poster's
# framing at the poster's scale, and nothing zooms at the handoff. Keep this
# size in step with POSTER_SIZE in the demo's poster-size.ts. The scene
# imports the photo, and the CLI inlines it into the poster's bundle.
#
# crop is the side, in poster pixels, of the center square the card thumbnail
# is cut from. Without it the thumbnail keeps the poster's full height. Only a
# pixel-sized shader needs one, because its poster keeps the pattern at its
# real on-screen size and a full-height cut shrinks the pattern out of sight
# (build-thumbnail.mjs works through DotField's numbers). DotField's 360 is
# six of its 60-pixel cells across.
#
# delay is how many seconds to wait after the first frame before the capture.
# Only a component whose opening frames differ from its usual look needs one.
# Swells' intro raises the surface out of thick haze over 3 seconds, and the
# harness's paused policy doesn't reach docs scenes yet (SHA-342), so its
# poster waits 4 seconds to show the finished surface.
#
# radial-gradient is the exception to "flat means png": PNG's row filters
# predict each pixel from its left and upper neighbours, which crushes a linear
# gradient (every row identical, 35 KB) but does almost nothing for a radial one
# (every row different, 1.3 MB). JPEG lands at 36 KB with no banding visible at
# poster size.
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
  "swells:jpg:#0b0f0d:::4"; do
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

# Each composition's poster is captured from the file Copy React hands out
# for its default preset, compositions/<slug>/generated/default.tsx, which
# golden.test.ts keeps current, so the poster cannot drift from what a
# visitor copies. The file's named export is the composition's title in
# PascalCase. The composition page and the Gallery card read the poster
# from posters/gallery/. Entries are slug:ExportName[:background].
mkdir -p "${OUT_DIR}/gallery"
for entry in \
  "reeded-glass:ReededGlass" \
  "bit-comet:BitComet"; do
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

# The homepage hero gets its own Aurora poster at the hero's 1636 by 696.
# Aurora always fits the sky band to the canvas height and widens it at the
# sides, so the 3:2 poster, cover-cropped into the wider hero, showed a
# zoomed-in slice that jumped when the live scene replaced it. A poster at
# least as wide as the box crops only its sides, the way the shader does.
echo "==> aurora-hero (jpg, 1636x696)"
$CLI \
  --source "${COMPONENTS_DIR}/aurora/scene.tsx" \
  --output "${OUT_DIR}/aurora-hero.jpg" \
  --format jpg \
  --width 1636 \
  --height 696 \
  --background "#0b0f1a"

# The homepage favorites render every live scene at 320 by 233, the card
# window's size at the grid's full 1440px (SCENE_SIZE in
# apps/docs/src/components/favorites/favorites-list.tsx), and scale it with
# the card. Each favorite's card poster is captured at that size, over the
# ground its scene sits on there, so the poster frames and crops the scene
# the way the live canvas does. A 3:2 poster cropped into the card drifted
# from shaders that stretch to the canvas, such as Simplex Noise, and from
# ones that size their cells in CSS pixels, such as Dither and LED Wall.
# Entries are name:format[:background]; the backgrounds are the demos'
# backdrops, and the page color for LED Wall's gaps.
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

# The Components banner is captured from its own scene at the mock's width,
# 1728 by the 200px header block, and shown at that size, center-cropped, by
# banner-shader.tsx. Past 864px either side of center the glow has already
# reached page black, so a wider viewport shows the page past the poster's
# edges with no seam.
echo "==> banner (jpg, 1728x200)"
$CLI \
  --source apps/docs/src/components/section-banner/banner-scene.tsx \
  --output "${OUT_DIR}/banner.jpg" \
  --format jpg \
  --width 1728 \
  --height 200 \
  --background "#0b0f0d"

echo "All posters regenerated."
