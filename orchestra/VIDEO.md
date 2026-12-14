# Video renders

`tools/record.ts` renders the stage page offline, one frame at a time, so every frame is complete at any resolution.

- The page is opened at `index.html?render&ts=2` (render mode). A virtual clock is stepped by the recorder with `__orchestra.renderStep(k, fps, pre)`.
- Every edge tile, 3D card and guest plate is redrawn every frame, with no throttles.
- Canvases are drawn at `ts`× resolution; the 3D cards at 1.5× that.
- The 30 fps traces are interpolated to 60 fps, and CSS transitions are stepped on the same clock.
- There is no audio element. The pill reads AUDIO SYNC, every slot is on standby for the `--pre` lead-in, and the play state flips on at t = 0.
- Desktop (16:9) uses the full-width U-frame without the footer, so credits go in the video description.
- Portrait (≤560 px) uses a phone layout: title, stage, lyrics and transport, then all 11 slots in a 3×4 grid. The 12th cell holds the site address.
- Telemetry "dignity" follows the overpressure curve without history. Chunks pre-run `--warm` seconds of the clock before capturing, so chunked renders join seamlessly; joins are placed at section starts.

```
# 4K / 60 (3840x2160): CSS 1920x1080 at DPR 2
bun orchestra/tools/record.ts --out uhd.mkv --w 1920 --h 1080 --dpr 2 --ts 2 [--from F --to F]
# phone / 60 (1080x1920): CSS 432x768 at DPR 2.5
bun orchestra/tools/record.ts --out ph.mkv --w 432 --h 768 --dpr 2.5 --ts 2 [--from F --to F]
```

Add `--song cant-flush-this` to record the second song. Use its mix from `web/media/cant-flush-this/` when muxing. The equivalent page query is `?render&song=cant-flush-this`.

Add `--stage-only` to fill the frame with the 3D stage and leave out the header, plates, lyrics and controls. For the DragonForce show, use `--song through-the-fire-and-flames --stage-only` or open `?render&song=through-the-fire-and-flames&stage=1` and step the clock. Set `--pre 0 --tail 0` to match the master directly.

- Video frame `k` is at t = k/60 − 1.5 s; the lead-in is 1.5 s and the tail 3 s.
- Mux the master mix delayed by 1.5 s: `-af "adelay=1500:all=1,apad" -shortest`.
- Headless Chromium runs on the GPU through ANGLE/Vulkan. It manages about 4 fps per process at 4K, bound by the browser rather than the CPU, so chunks run in parallel.
