// Compact inline charts for the page "Methods and limits".
// Every number stands in README.md or METHOD.md of release 2.1 of the study catalogue, https://doi.org/10.5281/zenodo.25637048.

const number = n => n.toLocaleString('en-GB');
const LEVELS = [['1 · best supported', 541, '#e8c47a'], ['2 · strong candidate', 825, '#8ec8f6'], ['3 · cause still open', 364, '#7e8aa6'], ['4 · already known, not in this app', 842, '#5ee6b8'], ['5 · no find, or undecided', 77, '#e06a6a']];
const CAUSES = [['Two or more stars cover each other', 2114], ['Dark spots on the star', 192], ['Dust in front of the star', 115], ['A disc of gas around a hot star', 93], ['The measurement itself', 57],
  ['The star swells and shrinks', 30], ['Still open', 20], ['An outburst', 10], ['A small dark body in front', 9], ['Rare causes and one quasar', 9]];
const RHYTHM = [['Confirmed', 1227, '#e8c47a'], ['Seen in two surveys', 157, '#8ec8f6'], ['Seen in one survey', 377, '#7e8aa6'], ['Undecided', 321, '#5b6478'], ['Not confirmed', 3, '#e06a6a'], ['Check not possible', 564, '#353c4c']];
const WAY = [['Searched by programs', 67.5e6, '67.5 million'], ['Changed suddenly', 46337], ['Chosen, with more telescopes', 18585], ['Examined one by one', 2649], ['Told as short stories', 53]];
export const EXAMINED = 2649;
export const sums = { levels: LEVELS, causes: CAUSES, rhythm: RHYTHM };

const row = (label, width, value) => `<div class="mc-row"><span class="mc-lbl">${label}</span><div class="mc-track"><i style="width:${width.toFixed(1)}%;background:#e8c47a"></i></div><span class="mc-val">${value}</span></div>`;
const stack = list => `<div class="mc-stack">${list.map(([label, n, colour]) => `<i style="width:${(100 * n / EXAMINED).toFixed(2)}%;background:${colour}" title="${label}: ${number(n)}"></i>`).join('')}</div>
        <div class="mc-leg">${list.map(([label, n, colour]) => `<span><i style="background:${colour}"></i>${label} ${number(n)}</span>`).join('')}</div>`;
const card = (title, of, body, note) => `
      <div class="mc-card">
        <div class="mc-head"><span>${title}</span><b>${of}</b></div>
        ${body}
        <p class="mc-note">${note}</p>
      </div>`;

export function buildMethodsChartsHtml() {
  const log = n => 100 * Math.log10(n) / Math.log10(WAY[0][1]);
  return `
    <div class="mc-grid">${
  card('From the search to the stories', 'Stars', `<div class="mc-bars is-wide">${WAY.map(([label, n, text]) => row(label, log(n), text ?? number(n))).join('')}</div>`,
    'Each step of a bar stands for ten times as many stars (logarithmic). True to scale, the lower bars would be too short to see.')}${
  card('How well supported', 'Levels of 2,649 stars', stack(LEVELS), 'The level speaks about the measurement, not about the cause. No astronomer has checked the results yet.')}${
  card('What most likely happened', '2,649 stars', `<div class="mc-bars is-wide">${CAUSES.map(([label, n]) => row(label, 100 * n / CAUSES[0][1], number(n))).join('')}</div>`,
    'The cause is an interpretation. The stars were chosen, so this does not show how common a cause is.')}${
  card('Does the rhythm hold?', 'Calculated again for 2,649 stars', stack(RHYTHM), 'One telescope sets the clock. The others show whether the star really gets darker at the predicted times.')}
    </div>
  `;
}
