/* Cropping a photo to the polaroid's square: drag to move, slide, scroll or pinch to zoom. Resolves to a JPEG, or null when cancelled. */
window.Crop = (() => {
  const VIEW = 640, OUT = 1000; // canvas pixels on screen, and the most a saved side can have
  let box, cv, g, zoom, img, done, s = 1, x = 0, y = 0; // s: picture pixels per view pixel at zoom 1; x, y: the middle of the crop in the picture
  const touch = new Map(), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const side = () => s * VIEW / zoom.value;
  function draw() {
    const d = side(); x = clamp(x, d / 2, img.width - d / 2); y = clamp(y, d / 2, img.height - d / 2);
    g.fillStyle = '#fff'; g.fillRect(0, 0, VIEW, VIEW); g.drawImage(img, x - d / 2, y - d / 2, d, d, 0, 0, VIEW, VIEW);
    g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1.5; g.beginPath(); for (const t of [1, 2]) { g.moveTo(VIEW * t / 3, 0); g.lineTo(VIEW * t / 3, VIEW); g.moveTo(0, VIEW * t / 3); g.lineTo(VIEW, VIEW * t / 3); } g.stroke();
  }
  function build() {
    box = document.createElement('dialog'); box.className = 'crop'; box.setAttribute('aria-labelledby', 'crop-h');
    box.innerHTML = `<h2 id="crop-h">Crop the photo</h2><canvas width="${VIEW}" height="${VIEW}" tabindex="0" role="img" aria-label="The part that will be kept. Arrow keys move it."></canvas>
      <label for="crop-z">Zoom</label><input id="crop-z" type="range" min="1" max="5" step=".01"><div><button class="pill ghost">Cancel</button><button class="pill">Use photo</button></div>`;
    document.body.append(box); cv = box.querySelector('canvas'); g = cv.getContext('2d'); zoom = box.querySelector('input');
    const by = () => side() / cv.clientWidth, gap = () => { const [a, b] = [...touch.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); touch.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
    cv.addEventListener('pointermove', e => {
      const p = touch.get(e.pointerId); if (!p) return;
      const was = touch.size == 2 && gap(), n = touch.size; x -= (e.clientX - p.x) * by() / n; y -= (e.clientY - p.y) * by() / n; p.x = e.clientX; p.y = e.clientY;
      if (was) zoom.value *= gap() / was; draw();
    });
    for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, e => touch.delete(e.pointerId));
    cv.addEventListener('wheel', e => { e.preventDefault(); zoom.value *= Math.exp(-e.deltaY * .001); draw(); }, { passive: false });
    cv.addEventListener('keydown', e => { const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!m) return; e.preventDefault(); e.stopPropagation(); x += m[0] * side() * .04; y += m[1] * side() * .04; draw(); });
    zoom.addEventListener('input', draw);
    const [no, yes] = box.querySelectorAll('button'); no.onclick = () => box.close();
    yes.onclick = () => {
      const d = side(), c = document.createElement('canvas'), n = c.width = c.height = Math.max(1, Math.round(Math.min(OUT, d))), q = c.getContext('2d'), ok = done;
      q.fillStyle = '#fff'; q.fillRect(0, 0, n, n); q.drawImage(img, x - d / 2, y - d / 2, d, d, 0, 0, n, n); // redrawn, which also drops the location a phone writes into its photos
      done = null; box.close(); c.toBlob(b => { c.width = 0; b ? ok.yes(b) : ok.no(new Error('no blob')); }, 'image/jpeg', .87);
    };
    box.addEventListener('close', () => { touch.clear(); done?.yes(null); done = null; });
  }
  return bitmap => new Promise((yes, no) => { if (!box) build(); img = bitmap; done = { yes, no }; s = Math.min(img.width, img.height) / VIEW; x = img.width / 2; y = img.height / 2; zoom.value = 1; draw(); box.showModal(); });
})();
