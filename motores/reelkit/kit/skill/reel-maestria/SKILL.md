---
name: reel-maestria
description: Make a vertical sales reel (Instagram/TikTok, 1080x1920) from a talking-head MP4 in the "Maestría" style: drafting-paper animated background, presenter in a framed box, real official web pages in browser windows with camera zoom + Figma-style selection, full-screen page cuts, word-by-word captions with blue keyword boxes, soft SFX, ducked music and a "Comenta X" CTA. Use when someone gives a recorded video and asks for a viral / dopaminic / sales reel in this style, or mentions ReelKit.
---

# Reel Maestría (ReelKit)

ReelKit turns **one talking-head MP4 + one `spec.json`** into a HyperFrames project and an MP4.
The engine lives in the ReelKit folder (path in `$REELKIT`, default `~/reelkit`). Read
`references/style.md` (the look, by numbers) and `references/spec.md` (every field) before writing a spec.

## Work loop (do every step, in order)

1. **Setup check**: `node -v`, `ffmpeg -version`, `python3 --version`. If missing, point to `$REELKIT/INSTALL.md`.
   Want to see a finished example first? `python3 $REELKIT/reelkit.py example <carpeta>` sets up the APInex reel
   (`examples/apinex/`) and `render` reproduces `examples/apinex/reel_apinex_final.mp4`. Use its `spec.json` as the model.
2. **New project**: `python3 $REELKIT/reelkit.py init <carpeta>` then `cd <carpeta>`.
3. **Prep the footage**: `python3 $REELKIT/reelkit.py prep <video.mp4>` → cuts silences, 1.08x speed,
   1080x1920, writes `segments.json`, `transcript.json`, `assets/talk_tight.mp4`.
4. **Read the words**: `python3 $REELKIT/reelkit.py words`. Fix mis-heard brand names in `captions.fix`.
5. **Research what is said.** For every product, model, tool or brand named in the video, find its
   OFFICIAL page (web search) and capture it: `python3 $REELKIT/reelkit.py shot <nombre> <url>`.
   Open `captures/_grids/<nombre>.jpg` (ruler labels are full-size px) to pick the rects to zoom on.
   - Verify claims (prices, free tiers, limits) against the official page. If the video says
     something the page contradicts, tell the user before publishing; on-screen text follows the page.
   - If a capture fails, try another official URL (docs, pricing). Never draw a fake page.
6. **Write `spec.json`**: one scene per idea/sentence; a layer per thing shown. Hook = `invoice`
   (pain → $0 reveal). Use `window` with `"full": true` for 2–4 s showcase moments (like the original),
   at most ~40% of the runtime. End with `cta`. Times are ORIGINAL-clock seconds from `words`.
7. **Build + check**: `python3 $REELKIT/reelkit.py build` then `npx --yes hyperframes@0.10.10 check --json`.
   Fix every error.
8. **Look**: `python3 $REELKIT/reelkit.py qa` → open `qa_sheet.jpg` (1 frame / 0.5 s). Check: no empty
   gaps, nothing over the top 250 px (Instagram UI), captions not over windows, highlights land on the
   right element, every named thing appears when it is said.
9. **Render**: `python3 $REELKIT/reelkit.py render <nombre>` → `renders/<nombre>.mp4` (~-17 LUFS).
10. Send the MP4 and list: claims you could not verify, names you corrected, music copyright note.

## Hard rules (from the client)

- **Never cut the presenter's video frame**: no background removal, no head popping out of the box.
  The talking head is always a complete rectangle.
- Content stays below y=300 (Instagram top UI) — the engine already does this; don't move it up.
- No long empty areas: when the presenter is shown, a card/window must fill y 300–1000.
- SFX are soft (engine default `sfx_gain` 0.7). CTA moment uses a **ding**, not a riser/impact.
- Music: one continuous bed, ducked ~15 dB under the voice, carved EQ (engine does it). Warn that
  commercial songs may be muted by Instagram.
- DM pill and teaser are **blue with white text**, never black.
- Real pages only, from the official site of what is mentioned.

## When the user asks for changes

Edit `spec.json` (texts, times, rects, colors in `brand`) and rebuild. Only edit
`$REELKIT/engine/*.py` for a new layer type or a new global behaviour, and keep it data-driven.
For 3D objects (e.g. a spinning key), see `$REELKIT/blender/key_render.py` (Blender headless,
transparent PNG → VP9 alpha WebM into `assets/3d/`).
