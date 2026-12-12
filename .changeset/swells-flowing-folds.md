---
'@camp-dev/shaders': minor
---

`Swells` can now draw long folds that lift and settle in place. Use `stretch`, `bend`, and `gather` to shape the folds. `sheenFocus` narrows the highlights, and `sheenStretch` extends them perpendicular to the wind, even where the crests curve.

Set `glideSpeed` and `swellSpeed` to 0 to keep the camera and crests from traveling. Raise `billow` to lift the folds and adjust `billowSpeed` to change how often a gust passes. The new props preserve the original look and motion by default.
