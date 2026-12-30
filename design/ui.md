# UI design

The rules behind `game/base.css`, `game/style.css` and `game/exam.css`. All colours, type and controls are defined once, in `base.css`.

- **Black, white and warm greys carry the page.** Vivid colour always means something: orange needs you, green is healthy or right, red is harm or wrong. Do not use these three for decoration. The one exception is the picture on the start screen.
- **Colour is never the only sign.** A state also has a word, a mark or a shape.
- **One white button per view** is the next step (`.is-main`). Other buttons are grey shapes without an outline. Minor ones have no shape until the pointer is on them.
- **Size and weight show what matters first**, then surfaces. The ticket is the headline of a shift, the question the headline of an exam. Lines only separate things in a list.
- **Contrast:** text at least 7:1 on its background. Fields, answer choices and the selected choice have an outline of at least 4.5:1. Text is at least 14 px, touch targets at least 44 px.
- **Type:** Geist for the interface, Geist Mono for everything that belongs to a machine. Both are in `game/fonts` (SIL Open Font License), so nothing is loaded from a network.
- **Motion** is short (140 to 200 ms), and stops when the system asks for reduced motion.
- **Layout:** on a computer the rack is a column on the left, and ticket and terminal take the rest. Below 1040 px the rack is a row, on a phone a two by two grid. On an open foldable nothing lies on the crease. On a phone the start screen shows Exam Mode and Drills before the shift.

References read in December 2026: [Linear's design refresh](https://linear.app/now/behind-the-latest-design-refresh), [Vercel's design rules](https://vercel.com/design.md), [Google's research on Material 3 Expressive](https://design.google/library/expressive-material-design-google-research).
