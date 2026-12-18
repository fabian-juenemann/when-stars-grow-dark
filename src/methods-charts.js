// Compact ESA-style inline SVG charts for the Methods, Limits & Caveats dialog.
// Every figure comes strictly from Zenodo release v1.0.0-stage1-pk1896c
// rule_comparison.json, docs/METHODS.md Sections 4-5, and docs/HIGHLIGHTS.md.

export function buildMethodsChartsHtml() {
  return `
    <div class="mc-grid">
      <div class="mc-card">
        <div class="mc-head"><span>Three-Rule Comparison</span><b>Tier A (of 46,337)</b></div>
        <div class="mc-bars">
          <div class="mc-row">
            <span class="mc-lbl">Historical rule</span>
            <div class="mc-track"><i style="width:0%"></i></div>
            <span class="mc-val">0 <em>(0/200 EB)</em></span>
          </div>
          <div class="mc-row">
            <span class="mc-lbl">Colour descriptive</span>
            <div class="mc-track"><i style="width:30%;background:#8ec8f6"></i></div>
            <span class="mc-val">214 <em>(4/200 EB)</em></span>
          </div>
          <div class="mc-row">
            <span class="mc-lbl">Individual (published)</span>
            <div class="mc-track">
              <i style="width:85.4%;background:#e8c47a"></i><i style="width:14.6%;background:#8ec8f6"></i>
            </div>
            <span class="mc-val">714 <em>(14/200 EB)</em></span>
          </div>
        </div>
        <p class="mc-note">610 complete (gold) + 104 partial (blue). 500/714 (70.0%) enter Tier A only via the individual Test 4 pass outside calibrated Bin 3. Thresholds stayed fixed; 714 stars changed class. Bars are scaled to 714 = full width (714 is 1.5% of the 46,337 run list).</p>
      </div>

      <div class="mc-card">
        <div class="mc-head"><span>Controls (200 Each)</span><b>Individual Rule</b></div>
        <div class="mc-bars">
          <div class="mc-row">
            <span class="mc-lbl">Known EBs (pos.)</span>
            <div class="mc-track">
              <i style="width:7%;background:#e8c47a"></i><i style="width:93%;background:rgba(142,200,246,0.38)"></i>
            </div>
            <span class="mc-val">14 A / 186 B</span>
          </div>
          <div class="mc-row">
            <span class="mc-lbl">Empty windows (neg.)</span>
            <div class="mc-track">
              <i style="width:83%;background:rgba(242,240,234,0.22)"></i><i style="width:17%;background:#d98a4e"></i>
            </div>
            <span class="mc-val">0 A / 200 B</span>
          </div>
        </div>
        <p class="mc-note">166 of 200 empty windows are single-episode (grey) and only 34 are repeated (amber): weak Tier A false-alarm test.</p>
      </div>

      <div class="mc-card">
        <div class="mc-head"><span>Bin 3 Calibration</span><b>15 &lt; G &le; 16</b></div>
        <div class="mc-cal">
          <div><span>1B · Scan angle</span><em>912/1000 · 381/500 · 33/1500</em><b class="is-dim">PENDING</b></div>
          <div><span>4 · Time cluster</span><em>1000/1000 · 0/500 · 0/1500</em><b class="is-ok">PASS</b></div>
          <div><span>5 · AF CCDs</span><em>0/1000 · 0/500 · 0/1000</em><b class="is-dim">INACTIVE</b></div>
          <div><span>6 · BP/RP colour</span><em>661/1000 · 3/500 · 0/1500</em><b class="is-info">DESC.</b></div>
        </div>
        <p class="mc-note">Columns: dips recovered, artefacts passed, clean flagged. Only Test 4 met targets (other G bins uncalibrated).</p>
      </div>

      <div class="mc-card">
        <div class="mc-head"><span>Two-Model Screen (1,914)</span><b>Same PNGs · Visual Filter</b></div>
        <div class="mc-stack">
          <i style="width:21.4%;background:#e8c47a" title="Uncatalogued clean (in_417_clean): 410 (21.4%)"></i>
          <i style="width:45.5%;background:#8ec8f6" title="Other uncatalogued / tag-only: 871 (45.5%)"></i>
          <i style="width:33.1%;background:#5ee6b8" title="Known / published: 633 (33.1%)"></i>
        </div>
        <div class="mc-leg">
          <span><i style="background:#e8c47a"></i>Clean 410</span>
          <span><i style="background:#8ec8f6"></i>Other uncat. 871</span>
          <span><i style="background:#5ee6b8"></i>Known 633</span>
        </div>
        <div class="mc-stack" style="height:7px;margin-top:8px">
          <i style="width:12.4%;background:#5ee6b8" title="Pixel audit CLEAN: 27"></i>
          <i style="width:81.1%;background:#e8c47a" title="Pixel audit CAVEAT: 176"></i>
          <i style="width:6.5%;background:#e06a6a" title="Pixel audit ARTEFACT: 14"></i>
        </div>
        <p class="mc-note">Visual screening filter on the same PNGs (Neon + Opus 5.5; not an independent measurement). 1,281 uncatalogued (410 clean + 871 other) vs 633 known; 575 shortlist (311 + 264); 217 pixel-audited (27 CLEAN / 176 CAVEAT / 14 ARTEFACT).</p>
      </div>
    </div>
  `;
}
