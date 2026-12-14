# Measure GPU time, power and headroom separately

Status: Accepted in SHA-369.

A Drift hero took 6.56 ms of GPU time per frame on a 32-core M1 Max. The GPU finished successive frames 3.60 ms apart because their passes overlapped. The same preset took 11.16 ms per frame with a frame cap of 60. The GPU ran at a lower clock speed between draws. Depending on the measurement, the same shader could pass or fail our old 4 ms limit.

## Decision

Review a change against the same preset, drawing buffer, browser and hardware on the base branch. Measure the whole composition with one scene drawing. The [benchmark procedure and Drift baseline](../development/gpu.md) define the sizes and the readings to report.

- **Shader cost.** Use uncapped WebGPU timestamps for 192 consecutive frames after the intro. Count overlapping passes once within each frame. Keep 4 ms as a reference for the median at 3272 × 1392 pixels on the M1 Max. Investigate regressions even below 4 ms. A preset above it can ship if the review accounts for the cost, power and headroom.
- **Visitor cost.** Cap live docs scenes at 60 frames per second and respect lower caps. Leave the library default uncapped. Keep this site policy out of the presets and copied code. Measure one scene at its normal resolution with a paused control. Record GPU activity, frequency and watts alongside draw cadence. Defer limits on watts and activity until we have measurements from more compositions and devices.
- **Headroom.** Require animated presets to sustain 60 fps at the hero and full-screen sizes under triple load on the 32-core M1 Max. For this provisional check, cap the pixel ratio at 1.5 on a 2× display. We call this setting Balanced in the benchmark. Keep the usual 2× reference for quality comparisons. SHA-364 owns the public quality setting.

We aim to support a base M1 MacBook Air at 60 fps on Balanced. The stress test replays two extra copies on the same GPU. It cannot reproduce the Air's memory bandwidth, power limits or cooling. Confirm sustained performance on a real Air before promising support. Phones and other integrated GPUs need their own measurements.

## Why measure each size

Dusk took 1.44 ms per million pixels at the hero size. That rate predicts 0.50 ms for a Gallery card. We measured 2.32 ms. Each pass has setup costs, and Bloom changes its pass count with canvas height. Report milliseconds per million pixels alongside the actual time at each size. A single rate cannot predict every canvas.

## Why measure power

At 60 fps, Dusk used 65% of the GPU's time at the hero size and 70% at full screen. GPU power nearly doubled from 5.19 W to 10.33 W as the clock rose. A 30% activity limit would have rejected every Drift hero on this machine. A short whole-GPU power sample can flag a regression. Battery life and fan noise need longer tests on the target device.
