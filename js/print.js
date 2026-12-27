/* The year calendar on paper: drawn at 600 dots per inch in light colours, and wrapped in a one-page landscape PDF. */
window.Print = (() => {
  const DPI = 600, SIZES = { A3: 420, A4: 297 }, W = 420, H = 297, M = 9, NAME = 17, TOP = 24, HEAD = 6; // laid out in A3 millimetres, A4 is the same page scaled
  const INKS = { rest: '#d3d6e2', life: '#f8b4cf', study: '#cabdf8', exam: '#2b2752', research: '#a3dbf7', video: '#ffc9a6', sport: '#b5e6b9' }, INK = '#15132b', SERIF = '"Instrument Serif",serif', TEXT = 'Newsreader,Georgia,serif';
  const COL = (W - 2 * M - NAME) / 37, ROW = (H - M - TOP - HEAD) / 12;

  function draw(g, months, kinds) {
    const text = (s, x, y, size, o = {}) => { g.font = `${o.italic ? 'italic ' : ''}${o.weight || 400} ${size}px ${o.face || TEXT}`; g.fillStyle = o.ink || INK; g.textAlign = o.align || 'left'; g.fillText(s, x, y); };
    const fit = (s, size, room) => { g.font = `400 ${size}px ${TEXT}`; if (g.measureText(s).width <= room) return s; while (s && g.measureText(s + '…').width > room) s = s.slice(0, -1).trimEnd(); return s && s + '…'; };
    const line = (x1, y1, x2, y2, w = .14) => { g.strokeStyle = '#b9b3d0'; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic';
    text('2027', M, 20, 16, { face: SERIF });
    let x = W - M; for (const [k, n] of [...kinds].reverse()) { g.font = `400 4px ${TEXT}`; x -= g.measureText(n).width; text(n, x, 19, 4); x -= 5; g.fillStyle = INKS[k]; g.fillRect(x, 16, 3.4, 3.4); x -= 5; }
    const left = M + NAME, y0 = TOP + HEAD;
    for (let c = 0; c < 37; c++) { if (c % 7 > 4) { g.fillStyle = '#f1eefb'; g.fillRect(left + c * COL, TOP, COL, H - M - TOP); } text('MTWTFSS'[c % 7], left + (c + .5) * COL, TOP + 4.3, 3.6, { align: 'center' }); }
    for (let c = 0; c <= 37; c++) line(left + c * COL, TOP, left + c * COL, H - M, .1);
    months.forEach(({ name, off, days, items, n }, r) => {
      const y = y0 + r * ROW, lh = Math.min(3.9, (ROW - 5.4) / Math.max(1, n)), size = lh * .74;
      line(M, y, W - M, y, .25); text(name, M + 1, y + ROW / 2 + 2, 7, { face: SERIF, italic: true });
      for (let d = 1; d <= days; d++) text(d, left + (off + d + .5) * COL, y + 3.9, 3.5, { align: 'center' });
      for (const e of items) {
        const ey = y + 5 + e.lane * lh, a = left + e.from * COL + (e.l ? 0 : .5), b = left + (e.to + 1) * COL - (e.r ? 0 : .5), base = ey + lh * .7;
        if (e.one) { const at = left + ((e.flip ? e.to : e.from) + .5) * COL, s = lh * .62; g.fillStyle = INKS[e.k]; g.fillRect(at - s / 2, ey + (lh - s) / 2, s, s); e.flip ? text(fit(e.t, size, at - s - a), at - s, base, size, { align: 'right' }) : text(fit(e.t, size, b - at - s), at + s, base, size); }
        else { g.fillStyle = INKS[e.k]; g.beginPath(); g.roundRect(a, ey + .15, b - a, lh - .3, [e.l ? 0 : .9, e.r ? 0 : .9, e.r ? 0 : .9, e.l ? 0 : .9]); g.fill(); text(fit(e.t, size, b - a - 2), a + 1.2, base, size, { ink: e.k == 'exam' ? '#fff' : INK }); }
      }
    });
    line(M, H - M, W - M, H - M, .25); line(M, TOP, W - M, TOP, .25);
  }

  // Drawn in strips, since one sheet at this size is more than some browsers allow a canvas to hold. Each reaches a little into the next, so no seam shows.
  async function pdf(size, months, kinds) {
    await Promise.all([`16px ${SERIF}`, `italic 16px ${SERIF}`, `16px ${TEXT}`].map(f => document.fonts.load(f, '2027 Jan')));
    const mm = SIZES[size], w = Math.round(mm / 25.4 * DPI), h = Math.round(w * H / W), N = 5, step = Math.ceil(h / N), strips = [];
    for (let i = 0; i < N; i++) {
      const top = i * step, tall = Math.min(step + (i < N - 1 ? 4 : 0), h - top), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = w; c.height = tall;
      g.setTransform(w / W, 0, 0, w / W, 0, -top); draw(g, months, kinds);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .96)); c.width = c.height = 0; if (!blob) throw new Error('canvas too large'); strips.push({ blob, top, tall });
    }
    const pw = mm / 25.4 * 72, ph = pw * H / W, unit = pw / w, parts = ['%PDF-1.4\n'], at = []; let len = parts[0].length;
    const put = (...p) => { for (const x of p) { parts.push(x); len += x.size ?? x.length; } }, obj = (...p) => { at.push(len); put(`${at.length} 0 obj\n`, ...p, '\nendobj\n'); };
    const page = strips.map((s, i) => `q ${pw.toFixed(3)} 0 0 ${(s.tall * unit).toFixed(3)} 0 ${(ph - (s.top + s.tall) * unit).toFixed(3)} cm /S${i} Do Q`).reverse().join('\n');
    obj('<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>'); obj('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw.toFixed(3)} ${ph.toFixed(3)}] /Contents 4 0 R /Resources << /XObject << ${strips.map((_, i) => `/S${i} ${i + 5} 0 R`).join(' ')} >> >> >>`);
    obj(`<< /Length ${page.length} >>\nstream\n`, page, '\nendstream');
    for (const s of strips) obj(`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${s.tall} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${s.blob.size} >>\nstream\n`, s.blob, '\nendstream');
    const x = len; put(`xref\n0 ${at.length + 1}\n0000000000 65535 f \n`, ...at.map(n => String(n).padStart(10, '0') + ' 00000 n \n'), `trailer\n<< /Size ${at.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  async function save(blob, filename) {
    if (window.claude?.use) { const d = await claude.use('downloads'); if (!d) throw new Error('downloads unavailable'); return d.save({ filename, data: blob }); }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
  }
  return { pdf, save };
})();
