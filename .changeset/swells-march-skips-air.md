---
'@camp-dev/shaders': minor
---

`Swells` draws about 30% faster. Its ray march now skips the air above the tallest crest, works out the ripples only near the camera where they show, and decides once per ray whether it stays inside its field texture. Far rays reach ground they used to stop short of, so the far swells sit a little lower and the band at the horizon is thinner.

`marchHeightMap` takes a new `maxHeight` option: a height the ground never rises above. With it, a ray heading down starts where it drops to that height, and a ray heading level or up stops where it climbs past it. Ground that does rise above `maxHeight` is cut off there.
