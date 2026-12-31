---
'@camp-dev/shaders': patch
---

A parked scene now redraws when a `LinearGradient`, `Voronoi`, or `DotField` unmounts, or when `stops`, `colorSpace`, or `hueInterpolation` changes on `LinearGradient` or `Voronoi`. Before, the old image stayed on screen until something else asked for a frame. A scene frozen with `paused` still holds its frame.
