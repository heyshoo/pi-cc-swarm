## 1. Why the earlier attempts failed

- **They drew the wiring instead of the experience.** Node graphs, plugs, sockets and route lines show how the system is connected, and every orchestration, MCP and DevOps tool already uses that imagery. Nobody scrolling a marketplace feels anything about wiring. The product's real story is that you run many workers at once and step in mid-run, and none of the attempts showed that.
- **They were single metaphors with no twist.** A bare π, a fermata, or a π with a plug reads as math, music notation or hardware. None of them answers "what is this thing?" in half a second, and none has a twist that makes someone look twice. A good dev-tool mark takes one familiar shape and changes one thing about it.
- **They fell apart at 64px and borrowed someone else's identity.** Ribbons, fine arcs and thin cables turn to mush at small sizes. The coral reads as a Claude knockoff, which is both a legal risk and a sign the brand has no identity of its own.

## 2. Five directions

### A. Many-Legged π
- **Big idea:** One π with too many legs. The swarm *is* pi, multiplied. Each leg is a worker, and the legs are different lengths because each worker has made different progress.
- **Visual:** A thick horizontal top bar with a small downward hook on its left end, the classic π serif. Five thick vertical legs with rounded ends hang from it, evenly spaced, at deliberately uneven lengths: 100%, 62%, 85%, 40%, 72%. The second-longest leg ends in a lime circle, a foot that has "lit up" because that worker just reported. Background `#14110F` (warm black). Bar and legs `#F2E8D5` (bone). Lit foot `#C6F432` (acid lime).
- **Why ownable:** It's a typographic joke nobody else can make, because it only works if your name has π in it. It also shows spawning (many legs), progress tracking (lengths) and wake-on-report (the lit foot) in one glyph.
- **At 64px:** It reads as a comb or π shape with a lime dot. Five 6px bars at 64px are crisp, and the lime dot on near-black is the strongest contrast available.

### B. Spinning Plates
- **Big idea:** Every developer knows the phrase "I've got a lot of plates spinning." pi-cc-swarm is the tool that keeps the plates spinning while you're away.
- **Visual:** Three thick vertical poles of different heights rising from the bottom edge. On top of each sits a wide, flat, slightly tilted ellipse (a plate). Beside each plate is one short curved motion tick. The poles are spaced so their tops and bottoms roughly trace a π: the outer two poles are tall, the middle one is shorter. The tallest plate is yellow because it's the one that needs attention. Background `#1D3BFF` (electric cobalt). Poles and plates `#FFF4DE` (cream). Attention plate `#FFD23F` (signal yellow).
- **Why ownable:** No dev tool uses spinning plates. It's a human, slightly funny metaphor, and it's exactly the anxiety the product removes.
- **At 64px:** Three sticks with discs on cobalt. The yellow plate pops, and the motion ticks can disappear at small sizes without losing the idea.

### C. Murmuration π
- **Big idea:** A swarm that holds a shape: about fourteen birds in flight arranged so the flock forms a π, with one bird peeling off to report back.
- **Visual:** Bold, identical chevron "birds" (thick V shapes) packed to form a π: six across the top bar and four down each leg. One red chevron breaks away from the upper right toward the corner. Background `#F4EFE6` (paper). Flock `#121212`. Breakaway bird `#E4002B` (signal red).
- **Why ownable:** "Swarm" without bees, hexagons or dots. The loose shape suggests the flock is coordinated, but not by a rigid graph.
- **At 64px:** This is the weakest at small sizes. Fourteen chevrons become texture, so you see a dotted π plus a red fleck. It survives, but barely. Better as a hero or banner mark than as the favicon.

### D. Kite Line
- **Big idea:** Workers are kites already in the air, and you steer them mid-flight without reeling them in. That is the steer / follow-up feature as an image.
- **Visual:** Three diamond kites at different heights and angles in the upper two-thirds. Thick, slightly slack strings run from each kite down to a single point near the bottom-left corner. The highest kite is pink. Background `#FFCF3F` (mustard). Kites and strings `#111111`. Lead kite `#FF4F9A` (hot pink).
- **Why ownable:** It's a playful, outdoorsy image in a category full of grey technical marks, and steering mid-flight is a direct mapping of the feature.
- **At 64px:** The diamonds read well. The strings must be at least 5% of canvas width or they vanish. Converging lines also risk drifting back toward "graph," so the curves have to look slack.

### E. Flag Up
- **Big idea:** The mailbox flag. You walk away, and when a worker reports, the flag goes up. It's built around the wake-on-report moment, which is the part of the product people love most.
- **Visual:** A chunky rural mailbox in side profile: a rounded-top body on a short post. The flag is raised and its arm is a small π shape. Background `#0F3D2E` (forest). Mailbox `#F1E9DA` (cream). Flag `#FF6A3D` (vermilion).
- **Why ownable:** It's warm, instantly recognisable, and about the human workflow rather than the technical one. Nobody in AI tooling uses it.
- **At 64px:** Very legible as a silhouette. But it only tells part of the story: it says "notifications," not "swarm."

## 3. Top 2

**Winner: A, Many-Legged π.** It's the only direction that holds the name, the swarm, progress tracking and wake-on-report in one glyph that survives 64px.
**Runner-up: B, Spinning Plates.** It has the most charm and the most human metaphor, and it's the best choice if you want the brand to feel witty rather than typographic.

### Prompt: Many-Legged π

```
A 512x512 square app icon, flat vector graphic, full-bleed solid background color #14110F (warm near-black) filling the entire canvas edge to edge, no white margin, no border, no rounded-corner frame.

Centered in the canvas: a bold, geometric, custom Greek letter pi glyph with FIVE legs instead of two. Construction:
- A thick horizontal top bar, color #F2E8D5 (bone), spanning about 70% of the canvas width, height about 11% of the canvas, with fully rounded ends. The left end has a short, thick downward hook (the classic pi serif).
- Five thick vertical legs, color #F2E8D5, each about 9% of the canvas width, evenly spaced, hanging straight down from the underside of the top bar, all with rounded bottom ends.
- The legs have deliberately different lengths, left to right: leg 1 is longest (reaching about 82% of canvas height), leg 2 is 62% of leg 1, leg 3 is 85%, leg 4 is 40%, leg 5 is 72%. The uneven lengths read like progress bars.
- At the bottom tip of leg 3 sits a solid circle, color #C6F432 (acid lime), slightly wider than the leg, like a lit-up foot.
The whole glyph is optically centered, with generous equal padding of about 14% on all sides.

Style: flat vector, solid fills only, thick bold shapes, crisp geometric edges, minimal, modern developer-tool logo, Swiss poster sensibility. Exactly three colors: #14110F, #F2E8D5, #C6F432.

Strictly avoid: any text, letters other than the pi shape, numbers, gradients, shadows, glows, 3D, bevels, textures, noise, outlines, strokes around shapes, white margins, frames, sparkles, stars, nodes, connecting lines, circuit traces, hexagons, robots, brains, cables, plugs, orange or coral colors, Anthropic or Claude logos, audio equalizer styling, a standard two-legged pi.
```

### Prompt: Spinning Plates

```
A 512x512 square app icon, flat vector graphic, full-bleed solid background color #1D3BFF (electric cobalt blue) filling the entire canvas edge to edge, no white margin, no border, no rounded-corner frame.

Centered composition: three thick vertical poles rising from the bottom edge of the canvas, color #FFF4DE (cream), each pole about 6% of the canvas width with a rounded top. The poles are evenly spaced across the middle 60% of the canvas. Heights: left pole reaches 72% of canvas height, middle pole 55%, right pole 80%.
Balanced on top of each pole is a wide, flat, solid elliptical plate seen at a slight angle (an ellipse about 26% of canvas width and 7% tall, tilted a few degrees). The left and middle plates are #FFF4DE (cream). The right, tallest plate is #FFD23F (signal yellow).
Beside each plate is one short, thick, curved motion tick in the plate's own color, suggesting spin.
Plates must not overlap each other. Keep about 12% padding at the top and sides.

Style: flat vector, solid fills only, thick bold shapes, crisp geometric edges, playful but minimal, modern developer-tool logo. Exactly three colors: #1D3BFF, #FFF4DE, #FFD23F.

Strictly avoid: any text, letters, numbers, hands, people, figures, jugglers, faces, gradients, shadows, glows, 3D, perspective rendering, realistic ceramics, patterns on the plates, textures, outlines, white margins, frames, sparkles, stars, nodes, connecting lines, circuit traces, hexagons, robots, brains, orange or coral colors, Anthropic or Claude logos.
```
