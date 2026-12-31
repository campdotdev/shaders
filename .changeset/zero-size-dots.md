---
'@camp-dev/shaders': patch
---

`DotField` now draws nothing when `dotSize` is 0 or less. Before, a mark could still show where a grid point landed on or near the center of a pixel.
