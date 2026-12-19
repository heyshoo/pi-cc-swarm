# pi-cc-swarm: icon directions

## 1. Engine Telegraph
**Big idea:** A ship's engine-order telegraph. The bridge sets an order on the dial, and the engine room answers on the same dial with a second pointer. That is the pi-cc-swarm loop: send a command, message mid-run, get an acknowledgement back.

**Visual:** A large round dial fills about 78% of the canvas. The top 60% of the face is split into 5 wedge segments that alternate between two creams. A thick brass rim runs around the dial. Two pointers come out of a solid hub just below center. One is a long black "order" pointer aimed up and left. The other is a shorter red "reply" pointer aimed up and right. A pi glyph is knocked out of the hub in the background color. The lower 40% of the face is plain.

**Palette:** background #0E2A30 (deep sea teal), rim #E3A82B (brass), face #F3EAD7, alternate wedges #DCCDB0, order pointer #15191B, reply pointer #E2432A.

**Why ownable:** Nobody in dev tooling uses maritime command hardware. It's the only metaphor on this list where messages go both ways on one object, which is the product's core difference from fire-and-forget subagents. It also gives you a brand system for free: "full ahead" for spawn, "stop" for abort.

**At 64px:** It reads as a brass ring, a cream face and two contrasting needles in a V. The red needle stays visible. The pi in the hub drops out, and the icon doesn't need it.

## 2. Service Bell
**Big idea:** The hotel desk bell, the "ring when ready" object. Workers ring it when they report, and Claude wakes up. It is the product's wake-on-report feature as one object.

**Visual:** A wide, heavy dome sits on a flat oval base that is wider than the dome. The plunger is a short thick stem with a flat cap, not a dot. A pi is knocked out of the dome face in the background color. Two short angled strike marks sit at the dome's left and right shoulders, never above it.

**Palette:** background #1C1F3A (ink indigo), dome #F2B705 (bell gold), base #F5F1E8, plunger #F5F1E8, strike marks #F5F1E8, pi cutout #1C1F3A.

**Why ownable:** Everyone knows what a desk bell means, and nobody in dev tools uses one. "Ding" also works as a sound or UI moment when a worker finishes. The wide base, the flat-capped plunger and having no marks above the dome keep it well clear of the rejected fermata.

**At 64px:** Gold dome, white base, dark field. This is the boldest silhouette in the set and holds up at 32px.

## 3. The Pass (ticket rail)
**Big idea:** The restaurant kitchen's order rail, the steel bar where the head chef clips tickets for the line cooks. Every ticket is a job in progress, and "order up" is the report.

**Visual:** A thick horizontal steel bar runs across the top third. Three paper tickets hang from it at even spacing and equal length, each with a zigzag torn bottom edge. The middle ticket is lime, meaning "done". The other two are white with three short dark rule lines each.

**Palette:** background #232323 (charcoal), rail #9BA4AE (steel), tickets #FAF7F0, done ticket #C6F432, rule lines #232323.

**Why ownable:** It's the real working metaphor for orchestration: one coordinator, parallel cooks, visible progress. Equal ticket lengths and torn edges keep it away from the rejected "pi with uneven legs".

**At 64px:** It reads as a bar with three cards and one bright one. The rule lines blur away, but the zigzag edges hold.

## 4. On Call (pager)
**Big idea:** A 90s pager. Developers know being paged, and here the workers page Claude.

**Visual:** A chunky rounded-rectangle pager tilted 8°, with a belt clip tab on top. Its wide screen shows a large pi in a dark color. A single circular button sits below the screen. Two vibration ticks sit on the right edge only.

**Palette:** background #FF5A1F (signal orange), body #1A1A1A, screen #B8F06A (LCD green), pi on screen #1A1A1A, button #FF5A1F, vibration ticks #1A1A1A.

**Why ownable:** "Pager" is on-call culture, which developers relate to. The pi on an LCD screen is a natural place for the glyph, not a forced mashup.

**At 64px:** A black slab with a green window on orange. The pi on the screen survives, because it's large, dark on bright, and has no outline.

## 5. Wind-Up
**Big idea:** A clockwork wind-up key. You wind a worker and let it go, and it runs long on its own. That covers spawn and long-running work in one object.

**Visual:** A large key turned 45°. The bow (handle) is two wide rounded lobes, and the shaft ends in a stubby bit. Three short motion strokes trail off the bit end.

**Palette:** background #2B2D6E (clockwork blue), key #F4C430 (brass yellow), motion strokes #F4C430, small accent ring at the shaft base #FF6B5B.

**Why ownable:** It stands for autonomy rather than connection, which is a rare angle among agent tools. It has a toy-like warmth without being a mascot.

**At 64px:** A yellow diagonal on blue, with the two lobes clearly visible. It's very legible, but it carries less meaning than #1 or #2.

## 6. Slice (the pie pun)
**Big idea:** A baked pie, for pi. One wedge is lifted out and pulled away, the way a task is carved off and handed to a worker.

**Visual:** A top-down pie with a scalloped crimped crust and a 3×3 lattice. One 60° wedge is shifted out toward the top right, with a background gap around it.

**Palette:** background #7A1E2C (cherry), crust #E9B872, lattice #C98B3E, filling visible in the gap #B3203A.

**Why ownable:** It's the obvious pun, and nobody has shipped it, which makes it memorable on npm. The weakness is that it can read as a pie chart or analytics.

**At 64px:** The crimped edge saves it from looking like a pie chart. Even so, it's the weakest of the six for explaining the product.

## Top 2

**Pick 1: Engine Telegraph.** It's the only direction that shows two-way messaging, which is what sets the product apart, and it stays distinctive in a marketplace full of generic glyphs.

**Pick 2: Service Bell.** It has the best silhouette and reads at any size, and it owns the wake-on-report moment.

### Prompt 1: Engine Telegraph
```
Flat vector app icon, 512x512 square, full-bleed solid background color #0E2A30 filling the entire canvas edge to edge, no white margin, no border, no rounded-corner frame.

Centered subject: a ship's engine-order telegraph dial seen straight-on, simplified into bold geometric shapes. A perfect circle about 400px in diameter, centered. Outer ring is a thick solid brass rim, color #E3A82B, about 34px wide. Inside the rim, the dial face is solid cream #F3EAD7. The upper 60% of the face is divided into 5 equal wedge segments radiating from the hub, alternating #F3EAD7 and #DCCDB0, with no lines between them, only the color change. The lower 40% of the face is plain #F3EAD7.

Hub: a solid circle about 90px in diameter in #15191B, placed slightly below the dial's center. A bold, simple Greek letter pi is knocked out of the hub as negative space in #0E2A30, with thick strokes.

Two pointers come out of the hub, both thick tapered bars with rounded ends. Pointer 1, the "order" pointer, is #15191B, long (reaching the inner edge of the rim) and angled up and left at about 35 degrees from vertical. Pointer 2, the "reply" pointer, is #E2432A, about 75% as long, angled up and right at about 30 degrees from vertical. The two pointers form a clear V.

Style: flat vector, solid fills only, thick bold shapes, large simple geometry, strong contrast, legible at 64px. Exactly six colors: #0E2A30, #E3A82B, #F3EAD7, #DCCDB0, #15191B, #E2432A.

Avoid: text, letters other than the single pi, numbers, tick marks, labels such as AHEAD/ASTERN, gradients, shadows, highlights, 3D, bevels, metallic sheen, texture, outlines or strokes around shapes, rivets, screws, pedestal or stand, ropes, anchors, waves, ships, compass roses, clock faces, speedometer styling, node graphs, connection lines, dots, hexagons, circuits, robots, sparkles, any Anthropic or Claude logo, and coral/peach brand colors.
```

### Prompt 2: Service Bell
```
Flat vector app icon, 512x512 square, full-bleed solid background color #1C1F3A filling the entire canvas edge to edge, no white margin, no border, no rounded-corner frame.

Centered subject: a hotel front-desk service bell in side view, simplified into bold geometric shapes, filling about 75% of the canvas width and sitting slightly below center.

Base: a wide, flat horizontal oval in #F5F1E8, about 380px wide and 60px tall.

Dome: a heavy, wide half-dome in solid #F2B705 sitting on the base. It is about 320px wide and 170px tall, with a flat bottom edge resting on the base and a slightly flattened top rather than a tall arch. A bold, simple Greek letter pi is knocked out of the center of the dome as negative space in #1C1F3A, with thick strokes, about 90px tall.

Plunger: on top of the dome, a short thick vertical stem in #F5F1E8, about 22px wide and 34px tall, topped by a flat horizontal cap in #F5F1E8 about 70px wide and 18px tall with rounded ends. The plunger must read as a flat-capped button, not a round dot.

Ring marks: on each side of the dome's upper shoulders, two short thick straight strokes in #F5F1E8 angled outward like a "ding" impact mark. They sit only at the left and right sides. Nothing floats directly above the plunger.

Style: flat vector, solid fills only, thick bold shapes, chunky friendly proportions, strong contrast, legible at 64px. Exactly four colors: #1C1F3A, #F2B705, #F5F1E8, plus the pi cutout in #1C1F3A.

Avoid: text, letters other than the single pi, any arc or curved line floating above the bell, a round dot as the plunger (it must not resemble a fermata musical symbol), gradients, shadows, reflections, metallic shine, highlights, 3D, perspective, outlines, a desk or counter, hands, motion blur, musical notes, sparkles, stars, notification badges, node graphs, connection lines, hexagons, circuits, robots, any Anthropic or Claude logo, and coral/peach brand colors.
```
