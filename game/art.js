// The picture of the start screen: a cabinet of servers whose drive lights form a slashed zero.
// Draws it into the box { left, top, width, height } of a 2D canvas. The app icons use the same zero.
(() => {
  function draw(g, box, now = 0, motion = false) {
    const units = 7;
    const rowsPerUnit = 4;
    const pitch = Math.min(box.height / (units * (rowsPerUnit + 1)), box.width / 34);
    const cols = Math.floor(box.width / pitch);
    const rows = units * (rowsPerUnit + 1) - 1;
    const top = box.top + (box.height - rows * pitch) / 2;
    const dot = pitch * 0.62;
    const mid = cols / 2;
    for (let row = 0; row < rows; row++) {
      // An empty row is the gap between two servers.
      if (row % (rowsPerUnit + 1) === rowsPerUnit) continue;
      for (let col = 0; col < cols; col++) {
        const x = (col + 0.5 - mid) / 11;
        const y = (row + 0.5 - rows / 2) / (rows / 2);
        const r = Math.abs(x) ** 2.6 + Math.abs(y) ** 2.6;
        const inner = Math.abs(x / 0.62) ** 2.6 + Math.abs(y / 0.76) ** 2.6;
        const lit = (r <= 1 && inner >= 1) || (inner < 1 && Math.abs(x + y * 0.62) < 0.13);
        const seed = Math.abs(Math.sin(row * 91.7 + col * 47.3) * 43758.5) % 1;
        if (lit) {
          const wave = motion ? Math.sin(now / 700 + seed * 40) : seed * 2 - 1;
          g.fillStyle = wave > 0.985 ? '#ffd9b8' : wave < -0.86 ? '#b3540d' : '#ff7a14';
        } else {
          g.fillStyle = seed > 0.985 ? '#35e07f' : '#242422';
        }
        g.fillRect(box.left + col * pitch, top + row * pitch, dot, dot);
      }
    }
  }

  window.RackArt = { draw };
})();
