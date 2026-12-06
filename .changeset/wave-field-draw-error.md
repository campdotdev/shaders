---
'@camp-dev/shaders': patch
---

`CursorRipple` now logs an error to the console when its water simulation fails to draw while the GPU device is intact. Before, the ripple went flat and the console stayed empty. A lost device adds no second message, because three already logs one.
