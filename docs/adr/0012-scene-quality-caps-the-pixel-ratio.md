# Scene quality caps the pixel ratio

Status: Accepted in SHA-364.

On a 2× display, the author saw little difference between Drift at 1.5× and 2×. At 1.5× the canvas has 44% fewer pixels. The saving in GPU time varies because some work costs the same at either size. See the [Drift measurements](../development/gpu.md).

## Decision

The app picks a `quality` on `<ShaderScene>`. High caps the pixel ratio at 2, Balanced at 1.5, and Eco at 1. High keeps the previous default. An explicit `maxDPR` overrides the setting. Removing it restores the cap for the current quality.

Every Source and Effect in the stack shares one canvas. The cap changes the resolution for the whole stack. It leaves shader step counts and animation speed alone. The scene draws at the lower of the display ratio and the cap, so all three levels draw at 1× on a 1× display. The app can still set `maxDPR` below 1. The library never changes quality on its own.

Changing the cap resizes the drawing buffer on the existing renderer. The scene keeps its animation time and cursor strokes. A paused scene redraws its held frame. The Source's [intro](0007-a-source-owns-its-intro.md) plays once.

## Where the choice lives

The app knows how much of the page the scene fills and what else needs the GPU. Leave quality out of composition presets, Copy React, and individual component panels. The development demo lets us compare settings on the same frame of Drift.

Keep the [GPU review procedure](0011-measure-gpu-time-power-and-headroom-separately.md). Compare shader cost at High and check headroom at Balanced. Lowering quality cannot stand in for investigating a regression at the same resolution.
