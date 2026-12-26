// Foldable phones: tells the page where the crease is, so that nothing important lies on it.
// The Android app reports the crease. A browser with the Viewport Segments API does it too.
//   data-fold="book"   the crease runs top to bottom, as on an open Galaxy Z Fold
//   data-fold="table"  the crease runs left to right and the phone is half open, like a small laptop
// --fold-start and --fold-end are the two edges of the crease in CSS pixels, --fold-rest is the size after it.
(() => {
  'use strict';

  const root = document.documentElement;
  const MIN_BOOK = 300;
  const MIN_TABLE = 200;

  // { vertical, half, start, end } in CSS pixels, or null.
  function read() {
    if (window.RackZeroApp?.fold) return JSON.parse(window.RackZeroApp.fold() || 'null');
    const s = window.viewport?.segments;
    if (s?.length !== 2) return null;
    const vertical = s[0].top === s[1].top;
    return { vertical, half: true, start: vertical ? s[0].right : s[0].bottom, end: vertical ? s[1].left : s[1].top };
  }

  // Both sides must be big enough to use. An open keyboard can leave too little below the crease.
  function layout(fold, width, height) {
    if (!fold) return null;
    const size = fold.vertical ? width : height;
    const min = fold.vertical ? MIN_BOOK : MIN_TABLE;
    if ((!fold.vertical && !fold.half) || fold.start < min || size - fold.end < min) return null;
    return { mode: fold.vertical ? 'book' : 'table', start: fold.start, end: fold.end, rest: size - fold.end };
  }

  let now = null;
  function update() {
    const next = layout(read(), innerWidth, innerHeight);
    if (JSON.stringify(next) === JSON.stringify(now)) return;
    now = next;
    if (now) root.dataset.fold = now.mode;
    else delete root.dataset.fold;
    for (const key of ['start', 'end', 'rest']) {
      if (now) root.style.setProperty(`--fold-${key}`, `${now[key]}px`);
      else root.style.removeProperty(`--fold-${key}`);
    }
    window.dispatchEvent(new Event('rackfold'));
  }

  window.RackFold = { layout, update, now: () => now };
  window.addEventListener('resize', update);
  update();
})();
