---
'@camp-dev/shaders': minor
---

Add `pressPulse` to `<Ribbon>`. Hold anywhere on the canvas to charge an orb, then release to send a pulse both ways along every strand. A scripted press from `usePressController()` launches the pulse immediately.

`pressPulse` defaults to `false` and works alongside `hoverPulse`. The `paused` reduced-motion policy disables both.
