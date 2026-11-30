---
'@camp-dev/shaders-cli': patch
---

`poster` now resolves the harness's `@camp-dev/shaders` import from the scene's folder, so the harness and the scene share one copy of the engine. Before, a scene that reached the package through a tsconfig path mapping got a second copy. The harness paused the other copy, so the poster was captured with time running.
