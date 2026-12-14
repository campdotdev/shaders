# Benchmark a composition

Use this check for a new composition or a change to a Source or Effect that could affect its cost. [ADR 0011](../adr/0011-measure-gpu-time-power-and-headroom-separately.md) explains which readings affect review. CI tests the calculations. Run the GPU measurements locally.

## Prepare the Mac

1. Use the same machine, power source, browser and display settings for both revisions. Record the chip, GPU core count, OS, power mode and commit. Close other GPU workloads.
2. Run `pnpm install --frozen-lockfile` at the repo root. Install full Chromium with `pnpm --filter @shaders/docs-tests exec playwright install chromium`. For power measurements, put [macmon](https://github.com/vladkens/macmon) on your path. We tested version 0.12.2.
3. Start the docs server with `PORT=3374 pnpm dev:docs`. If another worktree uses that port, choose a free one. In a second terminal at the same root, run `export PORT=3374` with the same number.
4. To find preset names, open `/dev/composition-benchmark?composition=drift&dpr=2` on that server. Use the slug in each preset link, including the first one. Close the tab before measuring.

## Measure one preset

Run each command separately. Each prints a JSON report. Change `drift dusk` to the composition and preset you want. Each run opens a new browser and waits five seconds after the first draw. Check that the intro has finished. Leave the pointer still.

```sh
	pnpm bench:gpu time drift dusk
	pnpm bench:gpu idle drift dusk
	pnpm bench:gpu power drift dusk
	pnpm bench:gpu idle drift dusk
	pnpm bench:gpu stress drift dusk
	pnpm bench:gpu stress drift dusk --size full
```

Repeat the timing and power checks with `--size full`. For the Gallery card, use `--size card` with the default preset. The Gallery shows a poster at rest. The card measurement covers the live preview. Repeat the hero and full-screen checks for every preset.

| Size | CSS pixels | Default drawing buffer at 2× | Balanced at 1.5× |
| --- | --- | --- | --- |
| `card` | 360 × 240 | 720 × 480 | 540 × 360 |
| `hero` (default) | 1636 × 696 | 3272 × 1392 | 2454 × 1044 |
| `full` | 1728 × 1117 | 3456 × 2234 | 2592 × 1675 |

- **Timing.** Use the median and 95th percentile of 192 consecutive uncapped frames. The runner disables vsync and the browser frame rate limit. It uses ShaderMonitor's timestamp writes and reads all the pass intervals in one batch. If the pass order changes or timestamps are invalid, investigate and repeat the capture. Check for work outside the output stage, such as a wave simulation. Its time falls outside these intervals.
- **Power.** Compare the active run with the paused runs on either side. Each takes ten one-second samples with ShaderMonitor off. Use `--seconds 60` for a longer check. Record whole-GPU activity, clock speed and watts. A parked scene can draw zero frames. The paused control must draw zero. Repeat noisy runs. Power includes other processes.
- **Stress.** Stress sets the frame cap to 60 even if the preset calls for less. The default run draws one stack and replays its render passes twice on the same WebGPU queue for 60 seconds. It checks four pixel regions on each output before measuring. Compare `drawsPerSecond` with `completionsPerSecond`. Both should round to 60 at Balanced. The rates include stalls at either end of the sample. Completions also include the wait for the last draw to finish. Inspect gaps over 25 ms and the 95th percentile of queue delay. If delay exceeds a 16.7 ms frame interval or cadence falls short, repeat the run and check for a sustained backlog before shipping. The command reports measurements. Reviewers decide whether they show a regression.
- **Diagnosis.** Use `--copies 1` through `--copies 4` with `stress` to vary the total number of stacks. Override the pixel ratio with `--dpr 1`, `--dpr 1.5` or `--dpr 2`. Timing and stress force a parked scene to keep drawing. Power follows the scene's normal idle votes.

Queue delay starts after the visible submission and ends at the callback after all copies finish. It includes replay encoding and browser scheduling. Headless Chromium cannot verify physical presentation. Replays share resources and assume three 0.170's render commands. Recheck the recorded commands, pass counts and pixels after a backend change. Never use replay power to estimate battery use.

Report the measurements for each preset in the PR. Include the drawing buffer, adapter, browser version and any missing readings. Repeat the comparison in reverse order if the difference could change the decision. Keep hardware claims limited to the devices tested.

## Drift baseline

We measured the approved stack at `c3f105f9` on a 32-core M1 Max MacBook Pro on AC power, macOS 26.6.2, Chromium 147.0.7727.15 and WebGPU on Metal. The original harness used the same presets and sizes. The table averages two uncapped run medians. The last three columns come from separate single-scene runs with a 60 fps frame cap and ten one-second samples each.

| Preset | Size | GPU ms | ms per million pixels | Active | MHz | GPU W |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Ember | Card | 2.25 | 6.52 | 25.2% | 396 | 0.47 |
| Ember | Hero | 3.89 | 0.85 | 42.7% | 640 | 3.22 |
| Silk | Hero | 3.82 | 0.84 | 42.8% | 616 | 3.07 |
| Dusk | Hero | 6.56 | 1.44 | 64.7% | 601 | 5.19 |
| White sands | Hero | 6.89 | 1.51 | 64.1% | 620 | 5.35 |
| Dusk | Full | 11.04 | 1.43 | 69.9% | 854 | 10.33 |

The two paused controls recorded zero draws and zero GPU watts. Dusk's uncapped hero capture reached 1296 MHz. A separate capped timing run sampled 393 to 550 MHz. The cap also changed how frames overlapped, so the clock alone cannot explain the timing difference.

At triple load and Balanced, the four presets averaged 59.83 to 60.02 completions per second across the hero and full-screen sizes in three-second trials. The original harness timed the interval from the first completion to the last. The one-minute full-screen checks measured 60.00 for Dusk and 59.95 for White sands. Their 95th-percentile queue delays were 14.6 and 13.6 ms. At 2× resolution, Dusk dropped to 57.56 completions per second with a 70.7 ms delay in the short full-screen trial. These are M1 Max measurements. The base M1 Air remains untested.
