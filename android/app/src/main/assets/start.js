// The start page of the Android app.
(() => {
  const progress = window.RackProgressUI();
  const canvas = document.getElementById('art');

  function draw() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    canvas.width = Math.round(width * devicePixelRatio);
    canvas.height = Math.round(height * devicePixelRatio);
    const g = canvas.getContext('2d');
    g.scale(devicePixelRatio, devicePixelRatio);
    window.RackArt.draw(g, { left: 0, top: 0, width, height });
  }

  new ResizeObserver(draw).observe(canvas);
  progress.sync();
  // What is due changes overnight while the app stays in the background.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) progress.sync(); });
})();
