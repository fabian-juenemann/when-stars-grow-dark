// Interactive observed Colour-Magnitude (HR) Diagram (BP-RP vs M_G).
// Plots all walkable 1,915 stars with finite un-dereddened bp_rp, abs_g, and reliable parallax (plx/err >= 5).
// Explicitly labelled un-dereddened (interstellar dust shifts points down and right).

export function createHrDiagram({ canvas, tipEl, countEl, stars, onSelect }) {
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return { draw() {}, setActive() {}, resize() {} };

  const plotted = stars.filter(s => !s.isContext && !s.distUncertain && Number.isFinite(s.bp_rp) && Number.isFinite(s.abs_g));
  const missing = stars.filter(s => !s.isContext).length - plotted.length;
  if (countEl) countEl.textContent = `${plotted.length.toLocaleString('en-US')} plotted · ${missing} no/weak plx`;

  const X0 = -0.5, X1 = 3.6;
  const Y0 = -4.5, Y1 = 12.5; // inverted: brighter (negative M_G) at top
  let activeId = null;
  let hovered = null;
  let W = 380, H = 260;
  const padL = 34, padR = 12, padT = 14, padB = 30;

  const xOf = c => padL + ((c - X0) / (X1 - X0)) * (W - padL - padR);
  const yOf = m => padT + ((m - Y0) / (Y1 - Y0)) * (H - padT - padB);

  function colorOf(s) {
    if (s.is_artefact) return '#e06a6a';
    if (s.is_known_633 || s.showcase_group === 'known_ref') return '#5ee6b8';
    if (s.event_sign === 'brightening') return '#7cc8ff';
    if (s.isShowcase) return '#ffe28a';
    if (s.in_417_clean) return '#e8c47a';
    return 'rgba(210,218,232,0.52)';
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(260, Math.round(rect.width || 380));
    H = Math.max(180, Math.round(rect.height || 260));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function draw() {
    resize();
    ctx.clearRect(0, 0, W, H);
    const pw = W - padL - padR;
    const ph = H - padT - padB;

    // Subtle spectral colour strip along the X axis
    const grad = ctx.createLinearGradient(padL, 0, padL + pw, 0);
    grad.addColorStop(0.00, 'rgba(130,180,255,0.45)');
    grad.addColorStop(0.24, 'rgba(225,238,255,0.45)');
    grad.addColorStop(0.45, 'rgba(255,228,175,0.45)');
    grad.addColorStop(0.72, 'rgba(255,165,92,0.45)');
    grad.addColorStop(1.00, 'rgba(235,92,52,0.45)');
    ctx.fillStyle = grad;
    ctx.fillRect(padL, padT + ph + 1, pw, 2.5);

    // Grid lines & labels
    ctx.font = '10px "JetBrains Mono", ui-monospace, monospace';
    ctx.strokeStyle = 'rgba(242,240,234,0.10)';
    ctx.lineWidth = 0.75;
    ctx.fillStyle = 'rgba(242,240,234,0.72)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let x = 0; x <= 3.5; x += 0.5) {
      const px = xOf(x);
      ctx.beginPath(); ctx.moveTo(px, padT); ctx.lineTo(px, padT + ph); ctx.stroke();
      if (x % 1 === 0) ctx.fillText(x.toFixed(0), px, padT + ph + 6);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let y = -4; y <= 12; y += 2) {
      const py = yOf(y);
      ctx.beginPath(); ctx.moveTo(padL, py); ctx.lineTo(padL + pw, py); ctx.stroke();
      if (y % 4 === 0) ctx.fillText(y > 0 ? `+${y}` : String(y), padL - 5, py);
    }
    ctx.fillStyle = 'rgba(242,240,234,0.68)';
    ctx.textAlign = 'center';
    ctx.fillText('Observed BP - RP (mag, un-dereddened)', padL + pw * 0.5, H - 5);
    ctx.save();
    ctx.translate(9, padT + ph * 0.5);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('M_G (obs.)', 0, 0);
    ctx.restore();

    // Orientation labels (approximate regions, NOT strict spectral cuts!)
    ctx.font = 'italic 10px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(242,240,234,0.50)';
    ctx.textAlign = 'left';
    ctx.fillText('Luminous / hot', xOf(-0.35), yOf(-2.8));
    ctx.fillText('Giants', xOf(2.05), yOf(-0.2));
    ctx.fillText('Main sequence', xOf(0.85), yOf(6.8));
    ctx.fillText('Faint dwarfs', xOf(2.25), yOf(10.8));

    // Subtle reddening direction arrow (dust shifts down-right)
    const rx0 = xOf(2.55), ry0 = yOf(-3.2), rx1 = rx0 + 28, ry1 = ry0 + 18;
    ctx.strokeStyle = 'rgba(217,138,78,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(rx0, ry0); ctx.lineTo(rx1, ry1); ctx.stroke();
    ctx.fillStyle = 'rgba(232,162,102,0.82)';
    ctx.font = '9.5px "JetBrains Mono", monospace';
    ctx.fillText('dust', rx1 - 2, ry1 + 2);

    ctx.save();
    ctx.beginPath(); ctx.rect(padL, padT, pw, ph); ctx.clip();

    // Batch non-showcase walkable stars by colour so 1,915 stars stay crisp and fast
    const mutedColor = 'rgba(210,218,232,0.52)';
    const buckets = new Map();
    for (const s of plotted) {
      if (s.isShowcase) continue;
      const c = colorOf(s);
      let list = buckets.get(c);
      if (!list) { list = []; buckets.set(c, list); }
      list.push(s);
    }
    const drawOrder = [mutedColor, ...[...buckets.keys()].filter(c => c !== mutedColor)];
    for (const c of drawOrder) {
      const list = buckets.get(c);
      if (!list || !list.length) continue;
      const isMuted = c === mutedColor;
      const r = isMuted ? 1.45 : 1.9;
      ctx.fillStyle = c;
      ctx.globalAlpha = isMuted ? 0.65 : 0.78;
      ctx.beginPath();
      for (const s of list) {
        const px = xOf(s.bp_rp), py = yOf(s.abs_g);
        ctx.moveTo(px + r, py);
        ctx.arc(px, py, r, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const s of plotted) {
      if (!s.isShowcase) continue;
      const px = xOf(s.bp_rp), py = yOf(s.abs_g);
      ctx.fillStyle = colorOf(s);
      ctx.beginPath(); ctx.arc(px, py, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(242,240,234,0.92)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Highlight hovered or active star
    for (const target of [plotted.find(s => s.id === activeId || s.source_id === activeId), hovered]) {
      if (!target) continue;
      const px = xOf(target.bp_rp), py = yOf(target.abs_g);
      ctx.strokeStyle = target === hovered ? '#ffffff' : '#e8c47a';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(px, py, 6.2, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  function pick(ev) {
    const rect = canvas.getBoundingClientRect();
    const mx = ev.clientX - rect.left, my = ev.clientY - rect.top;
    let best = null, bestD = 12;
    for (const s of plotted) {
      const d = Math.hypot(xOf(s.bp_rp) - mx, yOf(s.abs_g) - my) - (s.isShowcase ? 1.5 : 0);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  canvas.addEventListener('pointermove', ev => {
    const hit = pick(ev);
    if (hit !== hovered) { hovered = hit; draw(); }
    if (tipEl) {
      if (hit) {
        const label = hit.publicId || hit.shortId || (hit.source_id ? `Gaia DR4 ${hit.source_id}` : '');
        const metric = hit.headlineMetric ? ` · ${hit.headlineMetric}` : (Number.isFinite(hit.g_mag) ? ` · G ${hit.g_mag.toFixed(1)}` : '');
        const grp = (hit.showcase_group || hit.shape_group_id) ? ` · ${hit.showcase_group || hit.shape_group_id}` : '';
        tipEl.textContent = `${label}${metric}${grp} · BP-RP ${hit.bp_rp.toFixed(2)} · M_G ${hit.abs_g.toFixed(1)}`;
        canvas.style.cursor = 'pointer';
      } else {
        tipEl.textContent = 'Hover to inspect · Click any star to warp';
        canvas.style.cursor = 'crosshair';
      }
    }
  });
  canvas.addEventListener('pointerleave', () => {
    if (hovered) { hovered = null; draw(); }
    if (tipEl) tipEl.textContent = 'Hover to inspect · Click any star to warp';
  });
  canvas.addEventListener('click', ev => {
    const hit = pick(ev);
    if (hit) onSelect?.(hit.id);
  });

  return {
    draw,
    resize,
    setActive(id) { activeId = id; draw(); }
  };
}
