// Animated thin-line ESA-style editorial infographics for Acts 2, 3, 4, and 5.
// Every figure is sourced strictly from Zenodo release v1.0.0 (stage 1, pk1896c)
// README.md, docs/METHODS.md, and docs/HIGHLIGHTS.md.

import { STATS, fmtInt } from './config.js';
import { clamp, smooth } from '/saltkit/engine/math.js';
import { buildTributeCardHtml } from './esa-tribute.js';

const SOLAR_STOPS = [
  { title: 'Neptune',       au: '30.1 AU', color: '#6ca0ff' },
  { title: 'Uranus',        au: '19.2 AU', color: '#9ee4ec' },
  { title: 'Saturn',        au: '9.5 AU',  color: '#e8c47a' },
  { title: 'Jupiter',       au: '5.2 AU',  color: '#e2a87c' },
  { title: 'Asteroid Belt', au: '2.7 AU',  color: '#b4bcc8' },
  { title: 'Mars',          au: '1.5 AU',  color: '#de7f58' },
  { title: 'Earth & Moon',  au: '1.0 AU',  color: '#8ec8f6' }
];

// Funnel bar widths in percent: log10(n) / log10(reference), so the visual ratios are honest and labelled.
const LOG_PCT = (n, ref) => (100 * Math.log10(n)) / Math.log10(ref);
const LOG_W = {
  det: LOG_PCT(41722, 2000033276),
  delta: LOG_PCT(3437 + 1162 + 16, 2000033276),
  run: LOG_PCT(46337, 2000033276),
  tierB: LOG_PCT(13628, 46337),
  tierA: LOG_PCT(714, 46337),
  notListed: LOG_PCT(27, 46337)
};

/** The film tells numbers of the search while it shows other sets of stars. This line says which stars are on screen.
 * told: the number on the card. stars: `drawn` of star-sets.js. A set that is not on screen or has no file is left out. */
export function starNote(told, { gaia = 0, study = 0, placed = 0 } = {}) {
  const lines = [];
  if (placed && study > placed && told.startsWith(fmtInt(study))) {
    lines.push(`${fmtInt(placed)} of the ${fmtInt(study)} stars are drawn. The other ${fmtInt(study - placed)} have no reliable distance.`);
  }
  if (gaia) {
    lines.push(`The picture shows ${fmtInt(gaia)} real Gaia stars, luminous ones with a well known distance.`);
    const other = told.startsWith('~67M') ? '67 million' : told.startsWith('41,722') ? '41,722' : '';
    if (other) lines.push(`They are not a selection from the ${other}.`);
  }
  if (lines.length) lines.push('The galaxy and its small points are a model.');
  return lines.join(' ');
}

export function createInfographics(container) {
  let currentKey = null;
  let refs = {};
  // null = auto default (keep the heartfelt 23-flag Europe/ESA tribute expanded; keep dense data cards compact).
  let userExpanded = null;
  let tributeWrap = null;
  let tributeChips = null;
  let activeSlot = null;

  // Pre-build & rasterize the 23-flag ESA Tribute card in a hidden composited layer while the Start Gate
  // is open so showing it over Europe at t = 45.35 s never triggers an inline-SVG raster spike.
  function ensureTributeSlot() {
    if (tributeWrap) return tributeWrap;
    tributeWrap = document.createElement('div');
    tributeWrap.className = 'ig-tribute-wrap';
    tributeWrap.style.cssText = 'position:absolute;top:0;left:0;right:0;opacity:0;pointer-events:none;will-change:opacity;transition:opacity 0.4s ease;';
    tributeWrap.innerHTML = buildTributeCardHtml();
    tributeChips = Array.from(tributeWrap.querySelectorAll('.esa-chip'));
    container.appendChild(tributeWrap);
    return tributeWrap;
  }
  function ensureActiveSlot() {
    if (activeSlot) return activeSlot;
    activeSlot = document.createElement('div');
    activeSlot.className = 'ig-active-slot';
    container.appendChild(activeSlot);
    return activeSlot;
  }
  setTimeout(() => {
    if (container && container.isConnected) ensureTributeSlot();
  }, 900);

  function isPanelOpen() {
    return userExpanded !== null ? userExpanded : (currentKey === 'tribute');
  }

  function activeHost() {
    return currentKey === 'tribute' ? tributeWrap : activeSlot;
  }

  function applyCollapse() {
    const host = activeHost();
    const panel = host ? host.querySelector('.ig-panel') : null;
    if (!panel) return;
    const open = isPanelOpen();
    panel.classList.toggle('is-collapsed', !open);
    container.classList.toggle('is-collapsed', !open);
    const btn = panel.querySelector('.ig-toggle');
    if (btn) {
      btn.textContent = open ? 'Less ▴' : 'Details ▾';
      btn.setAttribute('aria-expanded', String(open));
      btn.title = open ? 'Collapse info panel' : 'Expand full details';
    }
  }

  function injectToggle() {
    const host = activeHost();
    const head = host ? host.querySelector('.ig-head') : null;
    if (!head || head.querySelector('.ig-toggle')) { applyCollapse(); return; }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ig-toggle';
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      userExpanded = !isPanelOpen();
      applyCollapse();
    });
    head.appendChild(btn);
    applyCollapse();
  }

  function setNote(told, stars) {
    const text = starNote(told, stars);
    if (!refs.note || refs.note._t === text) return;
    refs.note._t = text;
    refs.note.textContent = text;
    refs.note.hidden = !text;
  }

  function mount(key) {
    if (currentKey === key) return;
    currentKey = key;
    refs = {};
    if (!key) {
      container.classList.remove('is-visible');
      if (tributeWrap) { tributeWrap.style.opacity = '0'; tributeWrap.style.pointerEvents = 'none'; }
      return;
    }
    const slot = ensureActiveSlot();
    if (key === 'tribute') {
      slot.style.display = 'none';
      const tw = ensureTributeSlot();
      tw.style.opacity = '1';
      tw.style.pointerEvents = 'auto';
      refs.tributeChips = tributeChips;
      injectToggle();
      requestAnimationFrame(() => { if (currentKey === key) container.classList.add('is-visible'); });
      return;
    }
    slot.style.display = '';
    if (tributeWrap) { tributeWrap.style.opacity = '0'; tributeWrap.style.pointerEvents = 'none'; }
    if (key === 'solar') {
      const rows = SOLAR_STOPS.map((s, i) => `
        <div class="ig-sol-row" data-idx="${i}">
          <span class="ig-sol-dot" style="--dot:${s.color}"></span>
          <span class="ig-sol-name">${s.title}</span>
          <span class="ig-sol-au">${s.au}</span>
        </div>
      `).join('');
      slot.innerHTML = `
        <div class="ig-panel ig-solar">
          <div class="ig-head">
            <span class="ig-kicker">Inward Approach</span>
            <span class="ig-tag">Solar System</span>
          </div>
          <div class="ig-sol-track">
            <div class="ig-sol-line"><i id="igSolFill"></i></div>
            ${rows}
          </div>
          <div class="ig-sol-sun"><span>Sun ahead</span><b>0.0 AU</b></div>
          <p class="ig-subline" style="font-size:9.2px;margin:5px 0 0;color:rgba(242,240,234,0.48)">Planets &amp; Pluto: exact 1:1 NASA equatorial ratio. Sun (109× Earth) &amp; orbits compressed.</p>
          <a class="ig-credit-link" href="#m-credits" data-open-credits aria-haspopup="dialog" aria-controls="methodsDialog">Solar System image credits</a>
        </div>
      `;
      refs.solRows = Array.from(slot.querySelectorAll('.ig-sol-row'));
      refs.solFill = slot.querySelector('#igSolFill');
    } else if (key === 'gaia') {
      slot.innerHTML = `
        <div class="ig-panel">
          <div class="ig-head">
            <span class="ig-kicker">ESA Gaia · DR4</span>
            <span class="ig-tag">Epoch Photometry</span>
          </div>
          <div class="ig-big-row ig-compact-only">
            <div class="ig-big">1.5M km<span>Sun-Earth L2</span></div>
          </div>
          <div class="ig-donut-row">
            <svg viewBox="0 0 80 80" aria-hidden="true">
              <circle cx="40" cy="40" r="32" fill="none" stroke="rgba(242,240,234,0.14)" stroke-width="1"/>
              <circle cx="40" cy="40" r="14" fill="none" stroke="rgba(232,196,122,0.4)" stroke-width="1"/>
              <g id="igGaiaSpin" transform="rotate(0 40 40)">
                <path d="M40 40 L40 6 A34 34 0 0 1 72.6 49.7 Z" fill="rgba(232,196,122,0.14)"/>
                <line x1="40" y1="40" x2="40" y2="5" stroke="#e8c47a" stroke-width="1.4"/>
                <line x1="40" y1="40" x2="73.5" y2="49.9" stroke="#8ec8f6" stroke-width="1.4"/>
              </g>
              <circle cx="40" cy="40" r="2.6" fill="#f2f0ea"/>
            </svg>
            <div class="ig-d-leg">
              <div><i style="background:#e8c47a"></i>Twin-FoV spacing <b>106.5 min</b></div>
              <div><i style="background:#7ec4a8"></i>Spin period <b>~6 h (360 min)</b></div>
              <div><i style="background:#8ec8f6"></i>Scan group <b>0.20 d (max 2 transits)</b></div>
              <div><i style="background:#f2f0ea"></i>Bands <b>G · BP · RP</b></div>
            </div>
          </div>
          <div class="ig-grid">
            <div class="ig-stat"><b>Lissajous · L2</b><span>~1.5M km anti-Sun · ~180 d</span></div>
            <div class="ig-stat"><b>~340k × 90k km</b><span>Clears Earth's shadow</span></div>
            <div class="ig-stat"><b>Jul 2014</b><span>to Jan 2020 (d1666 to 3672)</span></div>
            <div class="ig-stat"><b>27 Mar 2025</b><span>Solar retirement orbit</span></div>
          </div>
          <a class="ig-credit-link" href="#m-credits" data-open-credits aria-haspopup="dialog" aria-controls="methodsDialog">Sky image credits</a>
        </div>
      `;
      refs.spin = slot.querySelector('#igGaiaSpin');
    } else if (key === 'machine') {
      const lanes = Array.from({ length: STATS.cloudShardsParallel }, () => '<div class="ig-lane"><i></i></div>').join('');
      slot.innerHTML = `
        <div class="ig-panel">
          <div class="ig-head">
            <span class="ig-kicker">The Machine</span>
            <span class="ig-tag">Parallel Compute</span>
          </div>
          <div class="ig-big-row">
            <div class="ig-big" id="igRunBig">0<span>/ 46,337 run list</span></div>
          </div>
          <p class="ig-note" hidden></p>
          <p class="ig-subline">20 parallel Spot shards plus control machines across <b>1,788 adaptive HEALPix sky regions</b>. Independent personal project designed and architected by one person, from the search pipeline to this 3D experience.</p>
          <div class="ig-lanes" id="igLanes">${lanes}</div>
          <div class="ig-funnel">
            <div class="ig-f-scale" style="font-size:9.5px;letter-spacing:0.04em;color:var(--ivory-70);opacity:0.8;text-align:right;margin-bottom:3px">Bar length: log10 scale (1 to 2.0 billion)</div>
            <div class="ig-f-row">
              <div class="ig-f-meta"><span>GaiaSource rows (~2.0B · 2,813 files)</span><b>2,000,033,276</b></div>
              <div class="ig-f-track"><div class="ig-f-bar" id="igBar0" style="background:rgba(242,240,234,0.42)"></div></div>
            </div>
            <div class="ig-f-row">
              <div class="ig-f-meta"><span>Detector v2.1 (boosted trees + 1D neural net)</span><b>41,722</b></div>
              <div class="ig-f-track"><div class="ig-f-bar" id="igBar1" style="background:#8ec8f6"></div></div>
            </div>
            <div class="ig-f-row">
              <div class="ig-f-meta"><span>v1 delta / fixed roster only</span><b>3,437 / 1,162 + 16</b></div>
              <div class="ig-f-track"><div class="ig-f-bar" id="igBar2" style="background:#7ec4a8"></div></div>
            </div>
            <div class="ig-f-row">
              <div class="ig-f-meta"><span>Release run list (v1.0.0)</span><b>46,337</b></div>
              <div class="ig-f-track"><div class="ig-f-bar" id="igBar3" style="background:#e8c47a"></div></div>
            </div>
          </div>
          <div class="ig-grid">
            <div class="ig-stat"><b>33,470 files · 7.075 TB</b><span>EpochPhotometry (MD5-verified)</span></div>
            <div class="ig-stat"><b>10,790 passed</b><span>Core tests (0 failed)</span></div>
            <div class="ig-stat"><b>1,788 regions</b><span>Adaptive HEALPix sky regions</span></div>
            <div class="ig-stat"><b>155,610</b><span>Marked Gaia transits</span></div>
          </div>
        </div>
      `;
      refs.runBig = slot.querySelector('#igRunBig');
      refs.lanes = Array.from(slot.querySelectorAll('#igLanes .ig-lane'));
      refs.bars = [
        slot.querySelector('#igBar0'),
        slot.querySelector('#igBar1'),
        slot.querySelector('#igBar2'),
        slot.querySelector('#igBar3')
      ];
    } else if (key === 'sieve') {
      const r = 27, C = (2 * Math.PI * r).toFixed(2);
      slot.innerHTML = `
        <div class="ig-panel">
          <div class="ig-head">
            <span class="ig-kicker">The Sieve · Stage 1</span>
            <span class="ig-tag">v1.0.0 · Rules</span>
          </div>
          <div class="ig-big-row ig-compact-only">
            <div class="ig-big" id="igSieveBig">46,337<span>run list</span></div>
          </div>
          <p class="ig-note" hidden></p>
          <div class="ig-funnel">
            <div class="ig-f-scale" style="font-size:9.5px;letter-spacing:0.04em;color:var(--ivory-70);opacity:0.8;text-align:right;margin-bottom:3px">Bar length: log10 scale (1 to 46,337)</div>
            <div class="ig-f-row">
              <div class="ig-f-meta"><span>Checked run list</span><b>46,337</b></div>
              <div class="ig-f-track"><div class="ig-f-bar" style="width:100%;background:rgba(242,240,234,0.42)"></div></div>
            </div>
            <div class="ig-f-row">
              <div class="ig-f-meta"><span>Tier B (1+ miss)</span><b>13,628</b></div>
              <div class="ig-f-track"><div class="ig-f-bar" id="igSbB" style="background:#8ec8f6"></div></div>
            </div>
            <div class="ig-f-row">
              <div class="ig-f-meta"><span>Tier A (610 + 104)</span><b>714</b></div>
              <div class="ig-f-track"><div class="ig-f-bar" id="igSbA" style="background:#e8c47a"></div></div>
            </div>
            <div class="ig-f-row">
              <div class="ig-f-meta"><span>Not in compared lists</span><b style="color:#e8c47a">27</b></div>
              <div class="ig-f-track"><div class="ig-f-bar" id="igSbU" style="background:#f6e2a8"></div></div>
            </div>
          </div>
          <div class="ig-checks" id="igChecks">
            <div class="ig-chk"><i></i>1A · Scan angle</div>
            <div class="ig-chk"><i></i>2 · Neighbour</div>
            <div class="ig-chk"><i></i>3 · Moving objects</div>
            <div class="ig-chk"><i></i>4 · Time cluster</div>
            <div class="ig-chk is-off"><i></i>5 · AF CCDs (inactive)</div>
            <div class="ig-chk is-info"><i></i>6 · BP/RP colour</div>
          </div>
          <div class="ig-donut-row" id="igDonutWrap" style="opacity:0.25;transition:opacity 0.5s">
            <svg viewBox="0 0 72 72" aria-hidden="true">
              <circle cx="36" cy="36" r="${r}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="6"/>
              <circle cx="36" cy="36" r="${r}" fill="none" stroke="#8ec8f6" stroke-width="6"
                stroke-dasharray="${C}" stroke-dashoffset="${(C * (1 - 675 / 714)).toFixed(2)}" transform="rotate(-90 36 36)"/>
              <circle cx="36" cy="36" r="${r}" fill="none" stroke="#d98a4e" stroke-width="6"
                stroke-dasharray="${C}" stroke-dashoffset="${(C * (1 - 12 / 714)).toFixed(2)}" transform="rotate(${(-90 + (675 / 714) * 360).toFixed(1)} 36 36)"/>
              <circle cx="36" cy="36" r="${r}" fill="none" stroke="#e8c47a" stroke-width="6.5"
                stroke-dasharray="${C}" stroke-dashoffset="${(C * (1 - 27 / 714)).toFixed(2)}" transform="rotate(${(-90 + (687 / 714) * 360).toFixed(1)} 36 36)"/>
              <text x="36" y="39" text-anchor="middle" fill="#f2f0ea" font-family="monospace" font-size="11">714</text>
            </svg>
            <div class="ig-d-leg">
              <div><i style="background:#8ec8f6"></i>Gaia binaries <b>675</b></div>
              <div><i style="background:#d98a4e"></i>VSX only <b>12</b></div>
              <div><i style="background:#e8c47a"></i>Not in lists <b>27</b></div>
            </div>
          </div>
          <div class="ig-grid">
            <div class="ig-stat"><b>278,022</b><span>Artefact-test rows</span></div>
            <div class="ig-stat"><b>17,929</b><span>Main-table rows</span></div>
            <div class="ig-stat"><b>18,322</b><span>In-phase known binaries</span></div>
            <div class="ig-stat"><b>14 / 200</b><span>EB controls in Tier A</span></div>
          </div>
          <p class="ig-subline" style="font-size:10px;margin:7px 0 0;color:rgba(242,240,234,0.58)">500 of 714 (70.0%) Tier A stars enter via the individual Test 4 pass outside calibrated Bin 3. Run list includes +16 fixed-roster stars outside the campaign.</p>
        </div>
      `;
      refs.bars = {
        b: slot.querySelector('#igSbB'),
        a: slot.querySelector('#igSbA'),
        u: slot.querySelector('#igSbU')
      };
      refs.checks = Array.from(slot.querySelectorAll('#igChecks .ig-chk'));
      refs.donut = slot.querySelector('#igDonutWrap');
      refs.sieveBig = slot.querySelector('#igSieveBig');
    } else if (key === 'deep') {
      slot.innerHTML = `
        <div class="ig-panel">
          <div class="ig-head">
            <span class="ig-kicker">Two-Model Visual Screen</span>
            <span class="ig-tag">After-data · Same PNGs</span>
          </div>
          <div class="ig-big-row">
            <div class="ig-big" id="igDeepNum">1,535<span>core list</span></div>
          </div>
          <p class="ig-note" hidden></p>
          <div class="ig-deep-steps" id="igDeepSteps" aria-label="Deep-dive filter steps">
            <span data-s="0">1,914<small>screened</small></span>
            <span data-s="1">1,281<small>uncat.</small></span>
            <span data-s="2">575<small>shortlist</small></span>
            <span data-s="3">410<small>clean</small></span>
            <span data-s="4">50<small>featured</small></span>
          </div>
          <div class="ig-stack">
            <span id="igStWorth" style="width:0%;background:#e8c47a"></span>
            <span id="igStUnc" style="width:0%;background:#8ec8f6"></span>
            <span id="igStNone" style="width:0%;background:#7ec4a8"></span>
          </div>
          <div class="ig-d-leg" style="margin-bottom:6px">
            <div><i style="background:#e8c47a"></i>Default clean (of 1,281 uncat.) <b>410</b></div>
            <div><i style="background:#8ec8f6"></i>Other uncatalogued / tag-only <b>871</b></div>
            <div><i style="background:#7ec4a8"></i>Known / published <b>633</b></div>
          </div>
          <div class="ig-subline" style="font-size:10px;margin-bottom:6px;color:rgba(242,240,234,0.62)">
            Visual screening filter: two model families (Neon + Opus 5.5) reading the same 1,914 PNGs (1,281 uncatalogued + 633 known).
          </div>
          <div class="ig-pipe">
            <div class="ig-pipe-step is-sage"><b>Core + SIMBAD batches</b><span>1,535 to 1,914 AI-screened</span></div>
            <div class="ig-pipe-step is-ice"><b>Neon + Opus 5.5 (same PNGs)</b><span>1,281 uncatalogued · 633 known</span></div>
            <div class="ig-pipe-step is-gold"><b>Shortlist &amp; pixel audit</b><span>575 (311 + 264) · 217 audited</span></div>
          </div>
          <div class="ig-grid" style="margin-top:8px">
            <div class="ig-stat"><b>575</b><span>Shortlist (311 + 264)</span></div>
            <div class="ig-stat"><b style="color:#e8c47a">410</b><span>Default clean (426 w/ 50)</span></div>
            <div class="ig-stat"><b style="color:#7ec4a8">217</b><span>Pixel-audited (27/176/14)</span></div>
            <div class="ig-stat"><b>50</b><span>Featured stories</span></div>
          </div>
        </div>
      `;
      refs.num = slot.querySelector('#igDeepNum');
      refs.deepStepsWrap = slot.querySelector('#igDeepSteps');
      refs.deepSteps = Array.from(slot.querySelectorAll('#igDeepSteps > span'));
      refs.stWorth = slot.querySelector('#igStWorth');
      refs.stUnc = slot.querySelector('#igStUnc');
      refs.stNone = slot.querySelector('#igStNone');
    } else if (key === 'finale') {
      slot.innerHTML = `
        <div class="ig-panel ig-finale">
          <div class="ig-head">
            <span class="ig-kicker">Gaia DR4</span>
            <button type="button" class="ig-credit-link" data-open-credits aria-haspopup="dialog" aria-controls="methodsDialog">Image credits</button>
          </div>
          <h3 class="esa-title">The stars we studied</h3>
          <div class="ig-tag">Open dataset · CC BY-NC 4.0 · v1.0.0-stage1-pk1896c</div>
          <p class="esa-lead">50 featured stories are highlighted here inside 1,914 AI-screened (+ 1 benchmark) walkable stars. One person cannot inspect tens of thousands of flagged objects. The real value of this release is that it stays open, curated, and pre-screened for research into our galactic home.</p>
          <div class="ig-grid">
            <div class="ig-stat"><b>46,337</b><span>Curated run list</span></div>
            <div class="ig-stat"><b>27,032</b><span>Single-event stars</span></div>
            <div class="ig-stat"><b>13,628</b><span>Tier B (1+ miss)</span></div>
            <div class="ig-stat"><b>10,059</b><span>Excluded outside list (no hit)</span></div>
            <div class="ig-stat"><b style="color:#e8c47a">1,914 + 1</b><span>AI-screened (+ 1 benchmark)</span></div>
            <div class="ig-stat"><b>50</b><span>Featured stories (30 in 575 · of 1,915)</span></div>
          </div>
          <p class="ig-finale-note">Built as a tribute to ESA/Gaia/DPAC. Free Flight opens next. <button type="button" class="ig-link-btn" data-open-projects="1">Salt Engine &amp; more projects &#8594;</button></p>
        </div>
      `;
    }
    refs.note = slot.querySelector('.ig-note');
    injectToggle();
    requestAnimationFrame(() => container.classList.add('is-visible'));
  }

  return {
    update({ key, u = 0, time = 0, waypoint = 0, edition = 'story', stars }) {
      const isStory = edition !== 'deep';
      if (!key) {
        mount(null);
        return;
      }
      mount(key);
      if (key === 'solar' && refs.solRows) {
        for (let i = 0; i < refs.solRows.length; i++) {
          const row = refs.solRows[i];
          row.classList.toggle('is-active', i === waypoint);
          row.classList.toggle('is-passed', i < waypoint);
        }
        if (refs.solFill) {
          refs.solFill.style.height = `${(clamp(u, 0, 1) * 100).toFixed(1)}%`;
        }
      } else if (key === 'tribute' && refs.tributeChips) {
        // Gentle staggered light-up of all 23 member-state flags across the opening 1.6 s.
        for (let i = 0; i < refs.tributeChips.length; i++) {
          const on = u >= (i / 23) * 0.14;
          refs.tributeChips[i].classList.toggle('is-lit', on);
        }
      } else if (key === 'gaia' && refs.spin) {
        refs.spin.setAttribute('transform', `rotate(${(time * 24) % 360} 40 40)`);
      } else if (key === 'machine' && refs.lanes) {
        const setHtml = (n, h) => { if (n && n._h !== h) { n._h = h; n.innerHTML = h; } };
        const scan = isStory ? clamp((u - 0.54) / 0.36, 0, 1) : clamp((u - 0.22) / 0.36, 0, 1);
        const bigH = isStory
          ? (u < 0.09 ? '~2.0B<span>main catalogue sources</span>'
            : u < 0.29 ? '~426 TB<span>all Gaia DR4 data products</span>'
            : u < 0.33 ? '7.075 TB<span>33,470 brightness files</span>'
            : u < 0.54 ? '1,788<span>HEALPix sky tiles</span>'
            : u < 0.67 ? '20<span>parallel cloud shards</span>'
            : u < 0.95 ? '~67M<span>brighter stars · net + trees</span>'
            : `${fmtInt(STATS.runlist)}<span>stars on run list</span>`)
          : (u < 0.24 ? '7.075 TB<span>33,470 brightness files</span>'
            : u < 0.48 ? '1,788<span>HEALPix sky regions</span>'
            : u < 0.71 ? '41,722<span>boosted trees + 1D neural net</span>'
            : `${fmtInt(STATS.runlist)}<span>release run list</span>`);
        setHtml(refs.runBig, bigH);
        setNote(bigH, stars);
        for (let i = 0; i < refs.lanes.length; i++) {
          const lane = refs.lanes[i];
          const lp = clamp(scan * 1.15 - ((i * 0.37) % 1) * 0.14, 0, 1);
          lane.firstElementChild.style.height = `${(lp * 100).toFixed(1)}%`;
          lane.classList.toggle('is-done', lp >= 0.99);
        }
        // True log10 widths (labelled in the panel), animated on Story vs Deep Dive narration cues:
        // log10(n) / log10(2,000,033,276) -> 41,722: 49.7%, 3,437 + 1,162 + 16 = 4,615: 39.4%, 46,337: 50.2%
        refs.bars[0].style.width = `${(smooth(isStory ? 0.12 : 0.04, isStory ? 0.42 : 0.24, u) * 100).toFixed(1)}%`;
        refs.bars[1].style.width = `${(smooth(isStory ? 0.67 : 0.46, isStory ? 0.86 : 0.68, u) * LOG_W.det).toFixed(1)}%`;
        refs.bars[2].style.width = `${(smooth(isStory ? 0.84 : 0.70, isStory ? 0.93 : 0.84, u) * LOG_W.delta).toFixed(1)}%`;
        refs.bars[3].style.width = `${(smooth(isStory ? 0.91 : 0.80, isStory ? 0.98 : 0.96, u) * LOG_W.run).toFixed(1)}%`;
      } else if (key === 'sieve' && refs.bars) {
        // True log10 widths relative to the 46,337 run list (13,628: 88.6%, 714: 61.2%, 27: 30.7%)
        const bW = smooth(isStory ? 0.50 : 0.40, isStory ? 0.66 : 0.62, u) * LOG_W.tierB;
        const aW = smooth(isStory ? 0.76 : 0.64, isStory ? 0.83 : 0.76, u) * LOG_W.tierA;
        const uW = smooth(isStory ? 0.84 : 0.80, isStory ? 0.92 : 0.93, u) * LOG_W.notListed;
        refs.bars.b.style.width = `${bW.toFixed(1)}%`;
        refs.bars.a.style.width = `${aW.toFixed(1)}%`;
        refs.bars.u.style.width = `${uW.toFixed(1)}%`;
        const chkStart = isStory ? 0.29 : 0.23;
        const chkStep = isStory ? 0.042 : 0.058;
        for (let i = 0; i < 4; i++) {
          const t0 = chkStart + i * chkStep;
          const el = refs.checks[i];
          el.classList.toggle('is-active', u >= t0 && u < t0 + chkStep);
          el.classList.toggle('is-pass', u >= t0 + chkStep);
        }
        refs.donut.style.opacity = u > (isStory ? 0.80 : 0.64) ? '1' : '0.28';
        if (refs.sieveBig) {
          const h = isStory
            ? (u < 0.15 ? '46,337<span>run list</span>'
              : u < 0.27 ? '10,790<span>automated core tests</span>'
              : u < 0.47 ? '6<span>strict artefact checks</span>'
              : u < 0.84 ? '18,322<span>known eclipsing pairs (&gt; 1/3)</span>'
              : '<b style="color:#f5c451;font-weight:400">27</b><span>not in compared lists</span>')
            : (u < 0.46 ? '46,337<span>run list</span>'
              : u < 0.67 ? '13,628<span>Tier B (1+ miss)</span>'
              : u < 0.82 ? '714<span>Tier A</span>'
              : '<b style="color:#e8c47a;font-weight:400">27</b><span>not in compared lists</span>');
          if (refs.sieveBig._h !== h) { refs.sieveBig._h = h; refs.sieveBig.innerHTML = h; }
          setNote(h, stars);
        }
      } else if (key === 'deep' && refs.num) {
        // Discrete verified milestones aligned with Story (measured s05_01 pauses) vs Deep Dive narration
        let stepIdx = 0;
        let numH = '';
        if (isStory) {
          if (u < 0.062) {
            numH = `<b style="color:#f5c451;font-weight:400">27</b><span>after rigid rules</span>`;
            stepIdx = 0;
          } else if (u < 0.124) {
            numH = `${fmtInt(STATS.runlist)}<span>full run list</span>`;
            stepIdx = 0;
          } else if (u < 0.147) {
            numH = `<b style="color:#9edbff;font-weight:400">${fmtInt(STATS.singleEvent)}</b><span>single-event stars</span>`;
            stepIdx = 0;
          } else if (u < 0.178) {
            numH = `<b style="color:#ffc76b;font-weight:400">${fmtInt(STATS.notADip)}</b><span>not a dip</span>`;
            stepIdx = 0;
          } else if (u < 0.229) {
            numH = `<b style="color:#a3e6cc;font-weight:400">${fmtInt(STATS.tierB + STATS.unclassified)}</b><span>Tier B &amp; unclassified</span>`;
            stepIdx = 0;
          } else if (u < 0.455) {
            numH = `${fmtInt(STATS.runlist)}<span>wider pool</span>`;
            stepIdx = 0;
          } else if (u < 0.555) {
            numH = `${fmtInt(STATS.twoModelScreened)}<span>charts sorted · visitable</span>`;
            stepIdx = 1;
          } else if (u < 0.605) {
            numH = `<b style="color:#7ec4a8;font-weight:400">${fmtInt(STATS.pixelAudited)}</b><span>pixel-audited</span>`;
            stepIdx = 3;
          } else if (u < 0.755) {
            numH = `<b style="color:#fbe399;font-weight:400">${fmtInt(STATS.showcase50)}</b><span>47 Milky Way · 3 LMC</span>`;
            stepIdx = 4;
          } else if (u < 0.930) {
            numH = `<b style="color:#fbe399;font-weight:400">${fmtInt(STATS.showcase50)}</b><span>more in next release</span>`;
            stepIdx = 4;
          } else {
            numH = `<b style="color:#fbe399;font-weight:400">${fmtInt(STATS.showcase50)}</b><span>featured stars</span>`;
            stepIdx = 4;
          }
        } else {
          const t1914 = 0.12, t1281 = 0.25, t575 = 0.57, t410 = 0.64, t50 = 0.72;
          if (u < t1914) {
            numH = `${fmtInt(STATS.tiefCore)}<span>core list -> 1,914 screened</span>`;
            stepIdx = 0;
          } else if (u < t1281) {
            numH = `${fmtInt(STATS.twoModelScreened)}<span>AI-screened (Neon + Opus 5.5)</span>`;
            stepIdx = 0;
          } else if (u < t575) {
            numH = `${fmtInt(STATS.unpub1281)}<span>uncatalogued (633 known apart)</span>`;
            stepIdx = 1;
          } else if (u < t410) {
            numH = `${fmtInt(STATS.shortlist575)}<span>shortlist · 217 pixel-audited</span>`;
            stepIdx = 2;
          } else if (u < t50) {
            numH = `${fmtInt(STATS.clean410)}<span>default cleaner picks (426 w/ 50)</span>`;
            stepIdx = 3;
          } else {
            numH = `<b style="color:#ffe28a;font-weight:400">${fmtInt(STATS.showcase50)}</b><span>featured stories (all voiced)</span>`;
            stepIdx = 4;
          }
        }
        if (refs.num._h !== numH) { refs.num._h = numH; refs.num.innerHTML = numH; }
        setNote(numH, stars);
        if (refs.deepStepsWrap) {
          const disp = isStory ? 'none' : '';
          if (refs.deepStepsWrap._d !== disp) { refs.deepStepsWrap._d = disp; refs.deepStepsWrap.style.display = disp; }
        }
        if (refs.deepSteps && !isStory) {
          refs.deepSteps.forEach((sp, idx) => {
            sp.classList.toggle('is-active', idx === stepIdx);
            sp.classList.toggle('is-done', idx < stepIdx);
          });
        }
        const f = smooth(0.18, 0.56, u);
        refs.stWorth.style.width = `${(f * (STATS.clean410 / STATS.twoModelScreened) * 100).toFixed(1)}%`;
        refs.stUnc.style.width = `${(f * ((STATS.unpub1281 - STATS.clean410) / STATS.twoModelScreened) * 100).toFixed(1)}%`;
        refs.stNone.style.width = `${(f * (STATS.known633 / STATS.twoModelScreened) * 100).toFixed(1)}%`;
      }
    },
    hide() { mount(null); },
    setExpanded(flag) { userExpanded = !!flag; applyCollapse(); },
    get expanded() { return isPanelOpen(); }
  };
}
