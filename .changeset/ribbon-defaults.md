---
'@camp-dev/shaders': patch
---

Remove the temporary `tuning` prop and the `RibbonTuning` type from `<Ribbon>`. The values the prop exposed are now constants, and the prop defaults stay as they were.

To spread the light of a glow-mode Ribbon's knots, stack `<Bloom />` above it. Bloom's default `threshold` of 0.3 is set for that stack.
