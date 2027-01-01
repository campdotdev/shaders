---
'@camp-dev/shaders': patch
---

Changing a color no longer compiles a new shader, so colors can change on every frame without freezing the page. This covers every component that takes colors. Adding, removing, or moving a stop still compiles a new one.

`ConicGradient` and `RadialGradient` now repaint a still scene when a stop moves, or when `colorSpace` or `hueInterpolation` changes.
