---
'@camp-dev/shaders': patch
---

A position prop set to `"cursor"` now follows the pointer only while it is over the canvas. When the pointer leaves, the point eases back to its rest point over about a quarter second, and moving the pointer off the canvas no longer moves it. The rest point is the `cursorInitial` option of `useAnimatablePoint`, which defaults to the canvas center. Before, `parallaxCenter="cursor"` on Swells and `center="cursor"` on Vignette kept tracking the pointer anywhere on the page.
