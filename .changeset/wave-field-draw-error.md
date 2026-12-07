---
'@camp-dev/shaders': patch
---

`CursorRipple` now logs an error to the console when its water simulation fails to draw while the GPU device is intact. Before, the ripple went flat and the error never reached the console. In development, a warning blamed the render target or a lost device instead. A lost device does not log this error, because three already reports the loss.
