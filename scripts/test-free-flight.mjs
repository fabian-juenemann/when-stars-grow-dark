// The quiet edges of the free flight: levels without flicker, a picture and a real destination behind every place, groups only from the table of the study.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
registerHooks({ resolve(name, context, next) { return name.startsWith('/saltkit/') ? { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true } : next(name, context); } });
globalThis.window ??= {};
const { STOPS, levelAt, levelOf } = await import('../src/free-flight.js');
const { CRAFT, LEVEL_PLACES, NEBULAE, PLANETS, SMALL, VIEWS, homeOf, nameOf, pictureOf, reach } = await import('../src/free-places.js');
const { DEEP_SKY_NEBULAE } = await import('../src/scene-nebulae.js');
const { SOLAR_INFO } = await import('../src/solar-info.js');
const { STAGE_LABELS, MODEL_LABELS } = await import('../src/pk1895-data.js');
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8').replace(/\r/g, '');
const picture = name => existsSync(new URL(`../assets/places/${name}.webp`, import.meta.url));

test('The level follows the distance and holds a little beyond its edge', () => {
  assert.deepEqual([1, 7, 100, 900].map(r => levelAt(r)), ['galaxy', 'local_group', 'web', 'observable']);
  assert.equal(levelAt(6.3, 'galaxy'), 'galaxy');
  assert.equal(levelAt(6.6, 'galaxy'), 'local_group');
  assert.equal(levelAt(5.7, 'local_group'), 'local_group');
  assert.equal(levelAt(5.4, 'local_group'), 'galaxy');
  // A jump over a whole level is no flicker.
  assert.equal(levelAt(420.5, 'galaxy'), 'observable');
  for (const was of ['solar', 'earth', undefined]) assert.equal(levelAt(6.1, was), 'local_group');
});
test('A destination names its level where it can', () => {
  assert.deepEqual(['M31', 'CL_COMA', 'cmb', 'nebula:M1_CRAB', 'galaxy_edge', 'LMC'].map(levelOf), ['local_group', 'web', 'observable', 'galaxy', 'galaxy', 'galaxy']);
  for (const key of ['giants', 'jupiter', 'toString', 'constructor']) assert.equal(levelOf(key), null);
});
test('Every place has a name, a picture and somewhere to go', () => {
  const engine = read('src/engine.js'), places = [...Object.values(LEVEL_PLACES).flat(), ...VIEWS.map(([key]) => key), 'solar', 'SGR_A', 'alpha_cen'];
  const bodies = [...PLANETS, ...SMALL, ...CRAFT, ...Object.keys(SOLAR_INFO).filter(key => homeOf(key))];
  for (const key of [...places, ...bodies]) {
    assert.ok(picture(pictureOf(key)), 'no picture for ' + key);
    assert.ok(nameOf(key) && nameOf(key) !== key || key === 'solar_sky' || key.startsWith('galaxy_'), 'no name for ' + key);
  }
  for (const key of bodies) assert.ok(SOLAR_INFO[key], 'unknown body ' + key);
  for (const [key] of STOPS) assert.ok(picture(pictureOf(key === 'earth' ? 'earth_solar' : key)), key);
  assert.deepEqual(NEBULAE.map(([id]) => id).sort(), DEEP_SKY_NEBULAE.map(n => n.id).sort());
  for (const [, , name] of NEBULAE) assert.ok(picture('neb_' + name), name);
  for (const key of ['observable', 'cmb', 'web', 'local_group', 'galaxy_arm', 'solar_sky']) assert.ok(engine.includes(`'${key}'`), key);
});
test('A moon and a spacecraft belong to their planet', () => {
  assert.deepEqual(['io', 'jupiter', 'jwst', 'rosetta', 'charon', 'mercury', 'voyager'].map(homeOf), ['jupiter', 'jupiter', 'earth_solar', 'comet67p', 'pluto', null, null]);
});
test('The moons stay in reach at their planet, everything else has the picture for itself', () => {
  // Arrivals stand between 2.6 radii (Mars) and 6 (Uranus).
  for (const key of ['earth_solar', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'moon', 'phobos', 'io', 'titan', 'charon']) assert.ok(reach(key) * 1.125 < 2.5, key);
  for (const key of ['sun', 'mercury', 'venus', 'ceres', 'iss', 'juno', 'rosetta', 'comet67p', null]) assert.equal(reach(key), 8, String(key));
});
test('One circle leads to the stars of the study: the walk through their stories, or the list where none has a voice', () => {
  const code = read('src/free-places.js');
  assert.match(code, /orb\('stars', \{ name: 'Dimming stars'[^\n]*go: \(\) => hud\.storyCount \? hud\.startStories\(\) : \$\('btnExploreStars'\)\?\.click\(\) \}\)/);
  assert.ok(picture('kind_eclipsing-binary'));
  assert.doesNotMatch(code, /kind:/, 'nobody has to choose from a row of forty stars');
});
test('The page holds the containers, and what the full bar can do stays in reach', () => {
  const html = read('index.html'), code = read('src/free-flight.js') + read('src/free-places.js');
  for (const id of ['qDepth', 'qRow', 'qAsk', 'qHint', 'qTools', 'qMenu', 'qPhoto']) assert.equal(html.split(`id="${id}"`).length, 2, id);
  const buttons = [...code.matchAll(/(?:(?:press|isOn)\(|for: )'(\w+)'/g)].map(([, id]) => id);
  for (const id of ['btnCc', 'btnExploreStars', 'btnFreeLabels', 'btnFreeSurvey', 'apMaster', 'btnFull', 'modeFilm', 'btnMethods', 'chooseStop', 'btnHideHud']) assert.ok(buttons.includes(id), id + ' is out of reach');
  for (const id of buttons) assert.ok(html.includes(`id="${id}"`) || read('src/destinations.js').includes(`id="${id}"`), id);
  // What nobody can press from the list has to leave the hidden bar.
  for (const id of ['chartActions', 'surveyLegend']) assert.match(code, new RegExp(`photo\\.before\\(.*'${id}'`), id);
  assert.match(html, /href="\.\/free-flight\.css"/);
  assert.match(read('scripts/build-dist.mjs'), /'free-flight\.css'/);
});
test('A name beside the line of levels flies there like its point, but only while it can be seen', () => {
  const css = read('free-flight.css'), code = read('src/free-flight.js');
  // The name stands inside the button, so its click is the click of the button.
  assert.match(code, /button\.append\(element\('span', '', name\)\);\n\s*button\.addEventListener\('click', event => \{ travel\(key\);/);
  assert.match(css, /#qDepth span \{[^}]*opacity: 0;[^}]*pointer-events: none;/);
  assert.match(css, /#qDepth:is\(:hover, :focus-within, \.told\) span \{ opacity: 1; pointer-events: auto; \}/);
  // Name follows name without a gap: the step of the line divided by the distances between its points.
  assert.match(css, new RegExp('--step: calc\\(min\\(300px, 46vh\\) / ' + (STOPS.length - 1) + '\\)'));
  assert.match(read('controls.css'), /#app\.practising #qDepth \.flight-target span \{[^}]*pointer-events: auto !important/, 'also in the first flight');
});
test('The first flight asks after the film and at the start of Explore, with every load of the page, and only then the short lines come', () => {
  const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8').replaceAll('\r\n', '\n'), main = read('src/main.js'), guide = read('src/explore-guide.js'), engine = read('src/engine.js');
  assert.match(main, /offerGuide: stop === 'discover' && \(quiet \|\| 'start'\)/);
  assert.match(main, /onSetMode: m => m === 'free' \? enterExplore\(\) : engine\?\.setMode\(m\)/, 'also from a star or from the film');
  assert.match(main, /goFreeStop\('discover', \{ offerGuide: 'film' \}\)/);
  assert.match(engine, /hud\.enableExploreTips\?\.\(opts\.offerGuide\);/);
  assert.equal(engine.match(/hud\.enableExploreTips\?\.\('film'\);/g).length, 2, 'the film that ran to its end asks as well');
  assert.doesNotMatch(engine, /enableExploreTips\?\.\(true\)/);
  assert.match(guide, /lessonDue = from === 'film' \|\| from === 'start';/);
  assert.match(guide, /lessonDue = false;\n    if \(asked\) return;/, 'once with every load, whatever an earlier visit left in the browser');
  assert.match(guide, /if \(current === 'discover' && document\.body\.classList\.contains\('stars-open'\)\) \{ setTimeout\(ask, 1000\); return; \}/, 'it waits until the list of stars is closed');
  assert.match(read('src/free-flight.js'), /if \(has\('film-ends'\) \|\| \(hud\.flightAsks && \(has\('stars-open'\) \|\| \+\+waits < 20\)\)\)/, 'nor do the short lines come over the open list or the last sentence of the film');
  assert.match(engine, /if \(audio\.voiceKind === 'guide'\) audio\.stopVoice\(\);\n      if \(time >= duration - 0\.1\) rewind\(\);/, 'back in the film nobody hears the sentence that belongs to Explore');
  assert.match(engine, /hud\.setMode\('film'\);\n      if \(audio\.voiceKind === 'guide'\) audio\.stopVoice\(\);[^\n]*\n    \}\n    if \(jumpSeconds > 1\.5\)/, 'nor after a jump into the film');
  assert.match(engine, /audio\.activeCueId === narration\.handover\?\.id\) audio\.stopVoice\(\);/, 'nor at a star');
  assert.match(read('src/free-flight.js'), /if \(was\) \{ clearTimeout\(lesson\.wait\); hint\.classList\.add\('gone'\);/, 'and in the film nothing is taught');
  assert.match(read('src/hud.js'), /if \(!document\.hidden\) gone \+= /, 'and its caption rests with the voice while the page is hidden');
});

test('The wheel flies over the names of the stars, and at a mark a neighbour galaxy answers first', () => {
  const code = read('src/free-flight.js');
  assert.match(code, /levels\.contains\(event\.target\) \|\| event\.target\.closest\?\.\('\.story-name'\)\) wheeled\(event\); \}, \{ capture: true, passive: false, signal \}\)/);
  assert.match(code, /if \(!event\.defaultPrevented && event\.target\.closest\?\.\('\.sky-pin'\)\) wheeled\(event\); \}, \{ passive: false, signal \}\)/, 'not in the capture phase');
});

test('A star that the chosen kind leaves out never stands in an empty place', () => {
  const engine = read('src/engine.js').replaceAll('\r\n', '\n');
  assert.match(engine, /if \(getHighlightEntry\(cs\.id\)\) showItsKind\(cs\);/, 'a visit');
  assert.match(engine, /locatedStar=chosen;\n    if\(chosen\)showItsKind\(chosen\.caseObj\);/, 'a look from afar');
  assert.match(engine, /if\(locatedStar\)showItsKind\(locatedStar\.caseObj\);/, 'the way back');
  assert.match(engine, /locatedStar && leftOut\(locatedStar\.caseObj\)\) void goFreeStop\('discover'\);/, 'another kind chosen before the star');
});

test('The photo mode and the whole screen are in reach in every view, there and back', () => {
  const css = read('free-flight.css'), code = read('src/free-flight.js'), html = read('index.html'), main = read('src/main.js');
  // One bar for all views. It holds a picture, the whole screen and the way back.
  assert.match(css, /, body\.hud-hidden #qPhoto \{ display: flex; \}/);
  assert.match(code, /photo\.append\(save, whole, done\)/);
  assert.match(code, /whole\.addEventListener\('click', event => \{ press\('btnFull'\);/);
  assert.match(code, /if \(!has\('hud-hidden'\) \|\| event\.target !== view/, 'a click in the bare picture starts no journey in any view');
  // Outside the free flight the button stands in the bar at the top, on a phone below it. No rule takes it away.
  assert.match(html, /id="btnHideHud"[^>]*aria-label="Photo mode"/);
  for (const file of ['style.css', 'controls.css']) assert.doesNotMatch(read(file), /#btnHideHud[^{]*\{[^}]*display: none/);
  assert.match(read('src/controls-ui.js'), /if \(narrow\.matches\) tools\.append\(screenshot\);/);
  assert.match(main, /if \(k === 'h'\) toggleHudVisibility\(\);/); assert.match(main, /if \(k === 'f' && !ev\.repeat\)/);
  // The first flight waits behind the picture and goes on afterwards.
  assert.match(read('src/flight-tutorial.js'), /if \(k === 'f' \|\| k === 'h' \|\| photo\(\) && !\(travel && /);
  assert.match(read('controls.css'), /body:is\(\.hud-hidden, \.cinema-view\) #flightTutorial \{ visibility: hidden; \}/);
  assert.match(read('controls.css'), /body:is\(\.hud-hidden, \.cinema-view\) #app\.practising > #view,/, 'and the picture answers meanwhile');
});
test('A star shows its keys, and no rule hides them there', () => {
  const css = read('free-flight.css'), code = read('src/free-flight.js');
  assert.match(css, /body\.in-case:not\(\.from-film[^{]*#qHint\.star \{ display: block; \}/);
  assert.match(css, /body\.in-case #qHint:not\(\.star\) \{ display: none !important; \}/, 'a line about flying stays away');
  // The keys named there are the ones the engine reads at a star.
  assert.match(read('index.html'), /id="flightMoves"[\s\S]{0,600}<kbd[^>]*>W<\/kbd>[\s\S]{0,300}<kbd[^>]*>D<\/kbd>/);
  assert.match(code, /!card\.hidden && \(name !== 'keys' \|\| !card\.classList\.contains\('hushed'\)\)/, 'in the first flight only the keys, before its card');
  // Then come the possible causes and the way on, at every star anew, and the thing that a line is about glows.
  assert.match(code, /engine\.openStar \|\| null;\n    if \(star !== atStar\)/, 'also from one star straight to the next');
  assert.match(read('src/engine.js'), /get openStar\(\) \{ return mode === 'case' \? activeCaseObj\?\.id/);
  for (const id of ['morphDock', 'btnNextCase']) assert.match(read('index.html'), new RegExp('id="' + id + '"'));
  assert.match(read('stories.css'), /:is\(#morphDock, \.drawer-foot #btnNextCase\)\.is-meant \{ animation/);
  assert.match(read('src/engine.js'), /keySide = keys\.r - keys\.l;[\s\S]{0,900}caseOrbit\.tYaw \+= keySide/);
});

test('At the first star the drawing of keys and mouse stands alone, once and by itself', () => {
  const code = read('src/free-flight.js'), css = read('controls.css');
  assert.match(code, /if \(name === 'keys'\) draw\(\); else undraw\(\);/, 'it is the first thing said at a star');
  assert.match(code, /function draw\(\) \{\s+way\('depth'\);[\s\S]*?way\('side'\); draw\.wait = setTimeout\(\(\) => \{ known\.add\('keys'\); hush\(\); \}, 3200\)/, 'closer and away, then around, then gone for good');
  assert.match(code, /hint\.classList\.toggle\('gone', input !== 'touch'\);/, 'the line does not say the same beside it');
  assert.match(css, /body:has\(#starMoves\.on, #starGesture\.on, #qHint\.star:not\(\.gone\)\) \.drawer-hint > span \{ opacity: 0; \}/, 'and neither does the foot of the card');
  assert.match(css, /#starMoves, #starGesture \{[^}]*pointer-events: none;/, 'nothing of it has to be pressed');
  assert.match(css, /body:is\(:not\(\.in-case\), \.from-film, \.hud-hidden, \.cinema-view, \.star-first\) :is\(#starMoves, #starGesture\) \{ display: none; \}/);
  // A browser drops the whole rule when repeat() stands behind named areas, and then all four keys lie on top of each other.
  assert.doesNotMatch(css, /grid-template:[^;]*"[^;]*repeat\(/);
});
