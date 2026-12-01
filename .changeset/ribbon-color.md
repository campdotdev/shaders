---
'@camp-dev/shaders': minor
---

Add color and a second drawing mode to `<Ribbon>`.

- `colors` takes the ribbon's two colors. Stripes of the first color, the second color, and a deep shade of the first run down the strands. The Ribbon blends them in OKLab. A color change recompiles nothing.
- `stripeCount` sets how many times the three stripes repeat across the ribbon's width. `stripeCount={0}` draws every strand in the first color.
- `stripeDrift` sets how fast the stripes drift sideways across the strands. A negative value reverses the drift. The scene stops redrawing only when `speed`, `twistRoll`, and `stripeDrift` are all 0.
- `mode` picks how the ribbon draws over what is beneath it. `'glow'`, the default, adds its colors as light, for a dark Source or page. `'ink'` lays its colors over what is beneath, so the ribbon shows on a light Source, where added light would vanish. The Ribbon can't see what is beneath it, so it never picks the mode itself.
