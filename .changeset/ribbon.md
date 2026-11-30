---
'@camp-dev/shaders': minor
---

Add `<Ribbon>`, a Source that draws a band of fine strands of light. The band waves along its length and turns over on itself, and where it turns edge-on its strands crowd into a bright knot. The Ribbon emits violet light over a transparent background, so stack it above a dark Source or put it on a dark page.

- `strandCount` and `strandWidth` set how many strands the ribbon has and how thick each one is, in CSS pixels.
- `width`, `swing`, `wavelength`, and `angle` set the ribbon's shape and where it runs. One unit is the canvas height.
- `twist` is how many times the ribbon turns over per unit of its length, and `curl` bends it across its width.
- `depthContrast` sets how much wider and brighter the near side draws than the far side.
- `speed` drifts the ribbon's waves, and `twistRoll` rolls the knots along it. With both at 0 the scene stops redrawing.

Add `ribbonPath`, the fifth strand primitive, for Mode 2. It is the path `<Ribbon>` draws: `ribbonPath(along, across, seed, time, options)` returns a 3D `position` to hand to `extrudeStrand`, and `nearSide`, which says how far the strand is turned toward the viewer.
