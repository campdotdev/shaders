# A pulse reads its Input itself, behind a prop that is off by default

Status: Accepted. SHA-335 builds the first case, the Ribbon's hover pulse.

ADR 0002 keeps the cursor explicit in the JSX. A reaction takes a position prop, and the caller feeds it the cursor, as in `swellCenter="cursor"`. A pulse can't follow that rule. The glossary gives a pulse no center prop, because nothing holds a pulse toward a point: the component launches it from an event, and it travels on its own. The Ribbon's hover pulse also needs the strokes the cursor Input works out each tick, not one position, so no position prop could carry what it reads.

We chose to let a component that sends pulses read the scene's Input directly, and to make every such pulse a prop that is off by default. `<Ribbon />` ignores the cursor. A composition that wants hover pulses sets the prop, so the JSX still says that the component is interactive, which is the property ADR 0002 protects.

## Considered options

- **Hover pulses on by default.** Rejected because a still-looking component would turn interactive with nothing in the JSX saying so, the case ADR 0002 rejected for an ambient cursor. A parked Ribbon would also wake whenever the cursor crossed it.
- **A position prop fed `'cursor'`.** Rejected because a hover pulse launches from a stroke, with a minimum spacing between launches, and a position has no stroke. The glossary also says a pulse has no center prop.
- **A standalone cursor effect.** Rejected because only the Ribbon knows where its strands are. The hit test runs the Ribbon's own path in its vertex stage (ADR 0008).

## Consequences

- A component with its pulse prop off never reads the Input, so the prop decides its idle vote: the component votes animated only while a pulse is alive.
- The Ribbon's press pulse (SHA-336) follows the same rule: a prop of its own, off by default.
- Pulse props need a scene's Inputs, so they are Mode 1 only. In Mode 2, users wire the cursor themselves through r3f's `useThree()`, as the Mode 2 guide describes.
