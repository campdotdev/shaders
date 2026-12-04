---
'@camp-dev/shaders': minor
---

Add `hoverPulse` to `<Ribbon>`. With it on, sweeping the pointer across the ribbon lights the strands under the pointer's path. The light runs both ways along those strands and fades, and a longer sweep lights a longer run. A touch that scrolls the page and a `strokeAt` point on the scene launch pulses the same way.

- `hoverPulse` defaults to `false`. While it is off, the Ribbon attaches no pointer listener.
- A still Ribbon redraws only while a pulse is alive.
- Under the `paused` reduced-motion policy the Ribbon launches no pulse.

Add `travelingPulse`, a Tier 2 primitive. `travelingPulse(behind, age, { tail, life })` returns the brightness of a pulse of light at a point `behind` its front: brightest at the front, fading over `tail` behind it, and fading out as `age` nears `life`.
