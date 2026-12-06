---
'@camp-dev/shaders': minor
---

Add `intro` to `<Ribbon>`. When the Ribbon first appears, each strand draws in along its length behind a bright head, over about 1.5 seconds. The strands start a little apart in time, so their tips form a ragged edge.

- `intro` defaults to `true`. `intro={false}` starts on the finished ribbon.
- The intro plays once per mount. A prop change doesn't replay it.
- Under reduced motion the intro skips to the finished ribbon.
- A still Ribbon draws its intro and then stops drawing.
- A hover pulse launched during the intro lights only the part of a strand that has drawn in.
