# Style bible — "Maestría" reels (numbers, not adjectives)

Canvas 1080×1920, 30 fps. Reference reel: an in-house reel (studied frame by frame).

## Layout (split mode — default)
| Element | Position |
|---|---|
| Progress bar | x 110–970, y 262, 8 px, accent fill, grows over the whole reel |
| Card (white) | x 110–970, y 300–990, radius 26, shadow 0 22 50 rgba(0,0,0,.14), blue selection outline + 4 handles |
| Browser window | x 40–1040, header text y 296, window y 370, viewport 574 px tall |
| Captions | centered, top 1012, Inter 900 86 px, 1–3 words |
| Presenter box | x 110–970, y 1140–1920, blue 3 px frame with 2 handles, full head inside |
| Teaser pill | top-left of presenter box: blue, white text, white 3 px border |

## Full-screen page cut (like the reference)
Presenter box drops out (0.2 s), window grows to viewport 880 px (y 370–1296), captions move to top 1330.
Use for 2–4 s showcases (product site, list of models). Presenter comes back with the next scene.

## CTA (last ~3 s)
Presenter full screen, punch-in 1.0→1.15 with a small shake on the keyword; white comment box at y 300
typing "Comenta: [KEYWORD]"; blue DM pill with white text, white ring, two shine sweeps, pulse;
bouncing arrow bottom-right; captions white 96 px with black shadow at top 1170.

## Background (moves all the time)
Drafting paper #ECECEA: 30 px fine grid (.045), major lines (.11), numbered edge rulers, two big
protractor arcs (ticks every 2°, labels every 30°, "R10"/"R8"). Paper scrolls up 560 px over the reel,
arcs rotate +16° / −12°, a soft light blob drifts, light vignette.

## Motion
- Card enter: y 70→0, scale .92→1, 0.30 s power3.out. Window enter: y 50→0, scale .9→1, 0.28 s back.out(1.6).
- Window camera: zoom to a rect in 0.45 s power3.inOut, then the selection box (blue 4 px + handles +
  3000 px dim shadow) pops in 0.2 s; continuous push-in 1.00→1.08 over the window's life.
- Captions: group pops scale .8→1 in 0.09 s; each next word rises 14 px in 0.08 s; keyword in blue box
  (green for money/free words) bounces scale .7→1 back.out(3).
- Chips/badges/checks: back.out(2.2) 0.26 s, timed on the spoken word.
- Cursor: black arrow with white outline, moves 0.15–0.45 s, click = squish + blue ring.
- Presenter: jump-cut zoom (1.0 ↔ 1.12–1.2) on emphasis words; scenes reset to 1.0.
- Hook: title types in (steps), rows slide in, total counts up, strike-through, new price pops with
  confetti + tiny shake.

## Sound
- Whoosh on every scene cut (5 rotating files), soft whoosh on each new window, pops on chips,
  rising pop ladder on lists, click on cursor clicks, typing on terminals, coin when the price lands,
  sparkle + pop on the reveal, **ding** on the CTA keyword. All SFX ×0.7.
- Voice ≈ −17.6 LUFS. Music bed ≈ −32 LUFS (15 dB under), high-pass 110 Hz, −5 dB @2.5 kHz,
  −2.5 dB @400 Hz, intro louder before the first word, dip to near-silence 0.3 s before the reveal.
- Final mix ≈ −17 LUFS, true peak ≤ −1 dB.

## Banned
Cutting/cut-out of the presenter · black DM pill · riser+impact on CTA · loud SFX · content above
y 300 · big empty areas · fake/redrawn product pages · claims that contradict the official page.
