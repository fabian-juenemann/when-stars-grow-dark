import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { PerspectiveCamera, Vector3 } from 'three';

registerHooks({
  resolve(specifier, context, next) {
    const match = specifier.match(/^\/saltkit\/engine\/(.+)$/);
    return next(match ? new URL(`../../salt-engine/engine/${match[1]}`, import.meta.url).href : specifier, context);
  }
});
const { CENTRE_STARS, S301_MIRROR, CENTRE_MASS, CENTRE_DISTANCE, HORIZON_AU, orbitState, eccentricAnomaly } =
  await import('../src/galactic-centre-orbits.js');
const star = name => CENTRE_STARS.find(s => s.name === name);
const near = (value, expected, tolerance, note) =>
  assert.ok(Math.abs(value - expected) <= tolerance, `${note ?? ''} ${value} is not ${expected} +- ${tolerance}`);

test('Kepler\'s third law links the published sizes and periods', () => {
  // Periods in the figures of GRAVITY 2024 and the table for S301 are independent of the sizes used here.
  near(star('S2').period, 16.05, 0.03, 'S2');
  near(star('S301').period, 8.68, 0.11, 'S301');
  near(star('S29').period, 89.85, 1.6, 'S29');
  // Sizes of the young stars as printed, in arcseconds.
  for (const [name, size, error] of [['S1', 0.61, 0.012], ['S4', 0.35, 0.008], ['S9', 0.27, 0.008], ['S14', 0.30, 0.008],
    ['S67', 1.16, 0.015], ['S175', 0.37, 0.012], ['S22', 1.06, 0.02], ['S83', 1.18, 0.008]]) {
    near(star(name).a / CENTRE_DISTANCE, size, error, name);
  }
});

test('The closest passages match the published distances and speeds', () => {
  const closest = name => orbitState(star(name), star(name).pericentre);
  near(closest('S2').distance, 120, 1.5, 'S2 in au');
  near(closest('S2').speed, 7700, 100, 'S2 in km/s');
  near(closest('S301').speed, 25000, 1200, 'S301 in km/s');
  // GRAVITY 2024 gives 1,200 to 2,800 Schwarzschild radii for S29, S38 and S55 and 1,400 for S2.
  for (const [name, radii] of [['S2', 1400], ['S29', 1200], ['S55', 2750]]) near(closest(name).distance / HORIZON_AU / radii, 1, 0.05, name);
  near(HORIZON_AU, 0.0849, 0.0002);
});

test('Tracks on the sky fit the published figure of the orbits', () => {
  // Extents of the curves in the orbit figure of arXiv:2409.12261, read from its vector paths in arcseconds.
  // Smallest and largest offset to the east, then to the north. These three curves show a full revolution.
  const curves = {
    S2: [-0.0676, 0.0390, -0.0137, 0.1791, 0.0003],
    S38: [-0.2554, 0.0260, -0.0962, 0.0678, 0.0003],
    S55: [-0.0569, 0.0829, -0.1748, 0.0275, 0.0003]
  };
  for (const [name, [w, e, s, n, tolerance]] of Object.entries(curves)) {
    const orbit = star(name), box = [Infinity, -Infinity, Infinity, -Infinity];
    for (let k = 0; k < 4000; k++) {
      const { east, north } = orbitState(orbit, orbit.pericentre + orbit.period * k / 4000);
      box[0] = Math.min(box[0], east);
      box[1] = Math.max(box[1], east);
      box[2] = Math.min(box[2], north);
      box[3] = Math.max(box[3], north);
    }
    [w, e, s, n].forEach((v, k) => near(box[k] / CENTRE_DISTANCE, v, tolerance, name));
  }
  // Points on partial curves of the same figure, in the same units. The rounded elements stay within 0.004.
  const passes = { S29: [[0.0287, null], [null, -0.0129]], S9: [[0.1835, null], [null, -0.3707]], S13: [[-0.1772, null], [null, 0.1554]] };
  for (const [name, points] of Object.entries(passes)) for (const [east, north] of points) {
    let best = Infinity;
    for (let k = 0; k < 20000; k++) {
      const s = orbitState(star(name), 1990 + star(name).period * k / 20000);
      best = Math.min(best, Math.abs((east === null ? s.north / CENTRE_DISTANCE - north : s.east / CENTRE_DISTANCE - east)));
    }
    assert.ok(best < 0.004, name);
  }
});

test('The orbit equation is solved for every star and every year', () => {
  for (const s of [...CENTRE_STARS, S301_MIRROR]) {
    let last = null;
    for (let k = 0; k <= 4000; k++) {
      const year = 1992 + k * 0.017, E = eccentricAnomaly(s, year);
      const M = (year - s.pericentre) / s.period, m = (E - s.e * Math.sin(E)) / (2 * Math.PI);
      near(Math.abs(M - m - Math.round(M - m)), 0, 1e-9, s.name);
      const { distance, east, north, away, speed } = orbitState(s, year);
      near(Math.hypot(east, north, away) / distance, 1, 1e-9, s.name);
      assert.ok(distance >= s.a * (1 - s.e) * 0.999999 && distance <= s.a * (1 + s.e) * 1.000001);
      if (last) {
        // The path between two close times is as long as the speed says.
        const step = Math.hypot(east - last.east, north - last.north, away - last.away) / 0.017 * 4.74047;
        if (Math.abs(speed / last.speed - 1) < 0.02) near(step / speed, 1, 0.02, s.name + ' ' + year);
      }
      last = { east, north, away, speed };
    }
  }
});

test('S2 recedes before its closest passage and approaches after it', () => {
  // GRAVITY 2018 measured about +4,000 km/s shortly before May 2018 and about -2,000 km/s after it.
  const away = year => orbitState(star('S2'), year).away;
  const radial = year => (away(year + 1e-4) - away(year - 1e-4)) / 2e-4 * 4.74047;
  let high = -Infinity, low = Infinity;
  for (let y = 2017.5; y < 2019.5; y += 0.004) { high = Math.max(high, radial(y)); low = Math.min(low, radial(y)); }
  near(high, 4000, 150);
  near(low, -1900, 150);
  assert.ok(radial(2018.3) > 3000 && radial(2018.6) < -1500);
});

test('The two solutions for S301 agree on the sky and mirror each other in depth', () => {
  const s = star('S301');
  for (const year of [2017.239, 2021.576, 2023.4298, 2024.4756, 2025.4393]) {
    const a = orbitState(s, year), b = orbitState(S301_MIRROR, year);
    const mas = v => v / CENTRE_DISTANCE * 1000;
    near(mas(a.east - b.east), 0, 3.5, 'east');
    near(mas(a.north - b.north), 0, 3.5, 'north');
    if (Math.abs(a.away) > 100) assert.ok(a.away * b.away < 0);
  }
});

test('The figures for S2 are rounded and later positions are marked as a forecast', async () => {
  const { centreFigures, sunDistances } = await import('../src/centre-view.js');
  assert.equal(sunDistances(1.314), '1.3×');
  assert.equal(sunDistances(119.6), '120×');
  assert.equal(sunDistances(4304), '4,300×');
  const figures = year => {
    const { speed, distance } = orbitState(star('S2'), year);
    return centreFigures({ view: 'orbits', span: 4304, year, speed, distance });
  };
  assert.deepEqual(figures(star('S2').pericentre), { span: '4,300×', year: '2018.4', speed: '7,750 km/s', distance: '120×', ahead: false });
  assert.equal(figures(2030).ahead, true);
  assert.equal(centreFigures({ view: 'close', span: 1.3 }).speed, '');
});

test('A saved picture credits the paper behind every orbit that is drawn', async () => {
  const { buildBlackHoleStage } = await import('../src/black-hole-stage.js');
  const owned = [], layers = [];
  buildBlackHoleStage(true, item => { owned.push(item); return item; }).group.traverse(o => { if (o.userData.shows) layers.push(o.userData.shows()); });
  const makers = layers.flatMap(layer => layer.data ?? []);
  assert.deepEqual(layers.map(layer => layer.place), ['Sagittarius A*'], 'the picture has a title');
  const papers = { g24: 'GRAVITY Collaboration (2024)', vf22: 'S. von Fellenberg and colleagues (2022)', s301: 'K. Abd El Dayem and colleagues (2026)' };
  for (const { name, source } of [...CENTRE_STARS, S301_MIRROR]) assert.ok(makers.some(maker => maker.startsWith(papers[source] + ', arxiv.org/abs/') && maker.endsWith(', CC BY 4.0')), name + ' comes from ' + source);
  assert.equal(makers.length, 3);
  for (const item of owned) item.dispose?.();
});

test('The clock waits for the visitor and stands still with reduced motion', async () => {
  const { buildBlackHoleStage } = await import('../src/black-hole-stage.js');
  const owned = [];
  const stage = buildBlackHoleStage(true, item => { owned.push(item); return item; });
  const camera = new PerspectiveCamera(stage.cam.fov, 1.6);
  let time = 10;
  const run = seconds => {
    for (const end = time + seconds; time < end; time += 1 / 30) {
      stage.prepareCamera(time, 1600, 1000);
      stage.update(0, time, 1, camera, 1000, 1600, 0, { yaw: 0, pitch: 0, zoom: 1 });
    }
    return stage.getClock();
  };
  stage.configure({ raw: { id: 'SGR_A', bhMode: 'accreting' } });
  const first = run(5).year;
  assert.equal(stage.getClock().view, 'close');
  assert.equal(stage.setFocus('orbits'), 'orbits');
  assert.equal(run(4).year, first, 'no year may pass during the dive');
  const passage = 2018.3789;
  let wait = 0;
  while (stage.isMoving()) run(1 / 60);
  for (; stage.getClock().year < passage && wait < 9; wait += 1 / 30) run(1 / 60);
  assert(wait > 2.6 && wait < 3.4, `S2 passes closest ${wait} s after the arrival`);
  stage.setPaused(true);
  const held = stage.getClock().year;
  assert.equal(run(2).year, held);

  // Another case and back: everything starts afresh. An instant change belongs to reduced motion.
  stage.configure({ raw: { id: 'SGR_A', bhMode: 'accreting' } });
  assert.equal(stage.getClock().playing, true);
  stage.setFocus('orbits', { instant: true });
  assert.equal(stage.isPaused(), true);
  assert.equal(run(2).year, first);
  // Only here every frame is the same, so only here may the view rest.
  assert.equal(stage.isStill(), false, 'the camera sways without reduced motion');
  const quiet = () => { stage.update(0, time += 1 / 30, 1, camera, 1000, 1600, 0, { yaw: 0, pitch: 0, zoom: 1, still: true }); return stage.isStill(); };
  assert.equal(quiet(), true);
  stage.setPaused(false);
  assert.equal(quiet(), false, 'the stars move');
  stage.setPaused(true);
  // The gas rests with reduced motion, and flows on from the same place without it.
  stage.setFocus('close', { instant: true });
  const swirl = () => stage.group.children[0].material.uniforms.uSwirl.value.toArray();
  assert.equal(quiet(), true);
  const resting = swirl();
  time += 40;
  quiet();
  swirl().forEach((v, i) => near(v, resting[i], 1e-9, 'resting gas'));
  run(1 / 60);
  assert(swirl().some((v, i) => v !== resting[i]) && swirl().every((v, i) => Math.abs(v - resting[i]) < 0.02), 'the gas flows on');
  stage.setFocus('orbits', { instant: true });
  assert.equal(quiet(), true);
  stage.setPaused(false);
  assert(run(2).year > first + 1);

  // A year set by hand stays, also at the end of the clock. Only running time starts it again.
  const { FIRST_YEAR, LAST_YEAR } = await import('../src/galactic-centre-orbits.js');
  stage.setYear(LAST_YEAR);
  assert.equal(run(1).year, LAST_YEAR);
  const again = run(2.5).year;
  assert(again >= FIRST_YEAR && again < FIRST_YEAR + 2, `after the end came ${again}`);
  for (let k = 0; k < 90; k++) { stage.setYear(LAST_YEAR); assert.equal(run(1 / 30).year, LAST_YEAR); }

  stage.configure({ raw: { id: 'GAIA_BH1' } });
  assert.equal(stage.setFocus('orbits'), null);
  assert.equal(stage.getClock(), null);
  assert.equal(quiet(), false);
  for (const item of owned) item.dispose?.();
});

test('The orbits open on the line of sight from Earth and the picture moves instead of the camera', async () => {
  const { buildBlackHoleStage } = await import('../src/black-hole-stage.js');
  const owned = [];
  const stage = buildBlackHoleStage(true, item => { owned.push(item); return item; });
  const camera = new PerspectiveCamera(stage.cam.fov, 1.6);
  let time = 10, widest = 0;
  const run = (seconds, still = false, width = 1600, wide = 1) => {
    for (const end = time + seconds; time < end; time += 1 / 30) {
      const orbit = { yaw: 0, pitch: 0, zoom: 1, still };
      stage.prepareCamera(time, width, 1000, wide, orbit);
      stage.update(0, time, 1, camera, 1000, width, wide, orbit);
      widest = Math.max(widest, Math.abs(stage.cam.az));
    }
  };
  stage.configure({ raw: { id: 'SGR_A', bhMode: 'accreting' } });
  run(5);
  assert.equal(stage.isMoving(), false);
  stage.setFocus('orbits');
  assert.equal(stage.isMoving(), true);
  let arrival = 0;
  for (; stage.isMoving() && arrival < 20; arrival += 1 / 30) run(1 / 60);
  assert(arrival > 5 && arrival < 8, `${arrival} s`);
  assert.deepEqual([stage.cam.az, stage.cam.elev].map(a => Math.abs(a) < 1e-3), [true, true]);
  assert.equal(stage.cam.shiftX, 0);
  // The close view draws the black hole at the same place.
  near(stage.getFrame().x, 0.38, 1e-9, 'x');
  near(stage.getFrame().y, 0.5, 1e-9, 'y');
  run(20);
  assert(widest > 0.3, 'the view sways later');
  run(0.1, true);
  assert.deepEqual([Math.abs(stage.cam.az), Math.abs(stage.cam.elev)], [0, 0], 'reduced motion');
  run(2, false, 460, 0);
  assert(stage.getFrame().y < 0.36, 'above the card on a phone');
  // The picture takes the middle of the space that the card and the bar leave free, and glides there.
  const draw = (seconds, width, height, open, still = false) => {
    time += seconds;
    const orbit = { yaw: 0, pitch: 0, zoom: 1, still, open };
    stage.prepareCamera(time, width, height, 0, orbit);
    stage.update(0, time, 1, camera, height, width, 0, orbit);
    return { ...stage.getFrame() };
  };
  const beside = { x: 0.29, y: 0.5, width: 0.58, height: 1 };
  near(draw(0.02, 900, 800, beside, true).x, 0.29, 1e-9, 'beside the card');
  near(draw(0.02, 900, 800, beside, true).scale, 1, 1e-9, 'full size');
  const low = { x: 0.5, y: 0.52, width: 1, height: 0.26 };
  const first = draw(0.02, 600, 280, low);
  assert(first.x > 0.29 && first.x < 0.36, `${first.x} glides`);
  for (let i = 0; i < 60; i++) draw(0.05, 600, 280, low);
  const settled = draw(0.05, 600, 280, low);
  near(settled.x, 0.5, 1e-6, 'x of the band');
  near(settled.y, 0.52, 1e-6, 'y of the band');
  assert(settled.scale < 0.6, `${settled.scale} fits the band`);
  near(draw(0.02, 900, 800, beside, true).x, 0.29, 1e-9, 'reduced motion does not glide');
  for (const item of owned) item.dispose?.();
});

test('Pulled back, all stars stand in the free part of every window', async () => {
  const { buildBlackHoleStage } = await import('../src/black-hole-stage.js');
  const { fitVerticalFov } = await import('../../salt-engine/engine/viewport.js');
  const owned = [];
  const stage = buildBlackHoleStage(true, item => { owned.push(item); return item; });
  assert.equal(stage.starless, true, 'the corona filter of a star does not change the distance');
  const UNIT = 1250, spot = new Vector3();
  let zoom = 2.9;
  for (const [width, height, open] of [
    [1280, 960, { x: 0.29, y: 0.47, width: 0.58, height: 0.84 }], [1920, 1080, { x: 0.36, y: 0.47, width: 0.72, height: 0.86 }],
    [1280, 800, null], [390, 844, { x: 0.5, y: 0.32, width: 1, height: 0.42 }], [844, 390, { x: 0.3, y: 0.5, width: 0.6, height: 0.7 }]]) {
    const aspect = width / height, camera = new PerspectiveCamera(fitVerticalFov(stage.cam.fov, aspect), aspect);
    stage.configure({ raw: { id: 'SGR_A', bhMode: 'accreting' } });
    stage.setFocus('orbits', { instant: true });
    let time = 10;
    const turn = { yaw: 0, pitch: 0 };
    const draw = still => {
      const orbit = { ...turn, zoom, still, open };
      stage.prepareCamera(time, width, height, 1, orbit);
      stage.update(0, time, 1, camera, height, width, 1, orbit);
      time += 1 / 20;
    };
    const check = () => {
      const { x, y, scale } = stage.getFrame(), { az, elev, dist } = stage.cam;
      let widest = 0;
      camera.position.setFromSphericalCoords(dist * zoom, Math.PI / 2 - Math.max(-1.18, Math.min(1.18, elev + turn.pitch)), az + turn.yaw);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      const free = open ?? { x: 0.38, y: 0.5, width: 0.76, height: 1 };
      const inside = (east, north, away, name) => {
        spot.set(-east, north, -away).divideScalar(UNIT).project(camera);
        const left = Math.abs(x + spot.x * scale / 2 - free.x) * 2 / free.width, down = Math.abs(y - spot.y * scale / 2 - free.y) * 2 / free.height;
        widest = Math.max(widest, left, down);
        assert(left < 1 && down < 1, `${name} in ${width} x ${height}`);
      };
      for (const star of CENTRE_STARS) for (const year of [1992, 2005.3, 2015.9, 2030, 2045, 2060]) {
        const at = orbitState(star, year);
        inside(at.east, at.north, at.away, star.name + ' ' + year);
      }
      // From the greatest distance the orbits themselves are whole.
      if (zoom > 4) for (const { name, e, P, Q } of CENTRE_STARS) for (let k = 0; k < 48; k++) {
        const c = Math.cos(k * Math.PI / 24) - e, s = Math.sin(k * Math.PI / 24);
        inside(...[0, 1, 2].map(j => P[j] * c + Q[j] * s), name + ' orbit');
      }
      return widest;
    };
    draw(true);
    check();
    // A visitor can turn the view to any side, also so that a far star comes close to the camera.
    for (const pitch of [-1.4, -0.3, 0, 0.5, 1.4]) for (let yaw = -3.1; yaw < 3.2; yaw += 0.28) { Object.assign(turn, { yaw, pitch }); draw(true); check(); }
    Object.assign(turn, { yaw: 0, pitch: 0 });
    // Without reduced motion the view sways around the line of sight.
    let widest = 0;
    for (let i = 0; i < 900; i++) { draw(false); widest = Math.max(widest, Math.abs(stage.cam.az)); if (i > 60 && i % 60 === 0) check(); }
    assert(widest > 0.12, `${widest} sways`);
    zoom = 4.2;
    let fullest = 0;
    for (const pitch of [-1.4, -0.3, 0, 0.192, 0.5, 1.4]) for (let yaw = -3.1; yaw < 3.2; yaw += 0.28) { Object.assign(turn, { yaw, pitch }); draw(true); fullest = Math.max(fullest, check()); }
    assert(fullest > 0.9, `${fullest} is no smaller than it has to be`);
    // On the way there the picture changes without a step.
    let last = 0;
    for (zoom = 2.7; zoom <= 4.2; zoom += 0.02) { draw(true); const { scale } = stage.getFrame(); assert(!last || Math.abs(scale / last - 1) < 0.04, `${scale} after ${last}`); last = scale; }
    zoom = 2.9;
  }
  for (const item of owned) item.dispose?.();
});

test('A dive takes over the zoom and never turns round', async () => {
  const { buildBlackHoleStage } = await import('../src/black-hole-stage.js');
  const owned = [];
  const stage = buildBlackHoleStage(true, item => { owned.push(item); return item; });
  const camera = new PerspectiveCamera(stage.cam.fov, 1.6);
  let time = 10, own = 1;
  const frame = () => {
    time += 1 / 60;
    const orbit = { yaw: 0, pitch: 0, zoom: own * stage.getZoom() };
    stage.prepareCamera(time, 1600, 1000, 1, orbit);
    stage.update(0, time, 1, camera, 1000, 1600, 1, orbit);
    return stage.getClock().span;
  };
  // As the engine does it: the dive gets the zoom of the last picture and the visitor's own zoom starts afresh.
  const dive = view => { stage.setFocus(view, { zoom: own * stage.getZoom() }); own = 1; };
  stage.configure({ raw: { id: 'SGR_A', bhMode: 'accreting' } });
  for (const [view, zoom, sign] of [['orbits', 1.9, 1], ['close', 0.55, -1]]) {
    own = zoom;
    let last = frame();
    dive(view);
    for (let k = 0; k < 3 || stage.isMoving(); k++) {
      const span = frame();
      assert(sign * (span / last - 1) > -1e-4, `${view} ${k}: ${last} to ${span}`);
      assert(Math.abs(Math.log(span / last)) < 0.06, `${view} jumps from ${last} to ${span}`);
      last = span;
    }
    assert.equal(stage.getZoom(), 1);
  }
  // Turning back half way keeps the size of the picture.
  own = 1.8;
  frame();
  dive('orbits');
  for (let k = 0; k < 120; k++) frame();
  const before = frame();
  dive('close');
  near(frame() / before, 1, 0.06, 'turned back');
  for (const item of owned) item.dispose?.();
});

test('Stepping back brings every star into the picture', () => {
  // The stage camera stands five units away for a zoom of one, with a unit of 1,250 au and a field of 38 degrees.
  const zoom = 3, half = Math.tan(19 * Math.PI / 180);
  const seen = (s, year) => { const p = orbitState(s, year), z = 5 * 1250 * zoom + p.away; return z > 0 && Math.abs(p.north) < z * half && Math.abs(p.east) < z * half * 1.6; };
  for (const s of CENTRE_STARS) assert(seen(s, 2016), s.name);
});

test('Only Sagittarius A* moves aside for the card', async () => {
  const { buildBlackHoleStage } = await import('../src/black-hole-stage.js');
  const owned = [];
  const stage = buildBlackHoleStage(true, item => { owned.push(item); return item; });
  const camera = new PerspectiveCamera(stage.cam.fov, 1.2);
  const material = stage.group.children.find(node => node.material?.uniforms?.uScreen).material;
  const screen = (id, open) => {
    stage.configure({ raw: { id } });
    stage.update(0, 1, 1, camera, 700, 900, 0.4, { yaw: 0, pitch: 0, zoom: 1, open });
    return material.uniforms.uScreen.value.toArray();
  };
  const card = { x: 0.29, y: 0.4, width: 0.58, height: 0.5 };
  assert.deepEqual(screen('GAIA_BH1', card), screen('GAIA_BH1', null));
  near(screen('GAIA_BH1', card)[1], 0.24 * 0.4, 1e-12);
  assert.notDeepEqual(screen('SGR_A', card), screen('SGR_A', null));
  for (const item of owned) item.dispose?.();
});

test('The year slider shows every step and low windows keep the figures', async () => {
  const { readFile } = await import('node:fs/promises');
  const [script, css] = await Promise.all(['../src/centre-view.js', '../centre-view.css'].map(path => readFile(new URL(path, import.meta.url), 'utf8')));
  const step = +script.match(/type="range"[^>]*step="([\d.]+)"/)[1];
  // The year is written with one decimal place, so a smaller step would change nothing that can be read.
  assert.equal(step, 0.1);
  assert.doesNotMatch(css, /\.cv-star[^{}]*\{[^}]*display:\s*none/);
});

test('Letting go of the year anywhere starts the clock again', async () => {
  const { readFile } = await import('node:fs/promises');
  const script = await readFile(new URL('../src/centre-view.js', import.meta.url), 'utf8');
  const body = script.slice(script.indexOf('  const hold = on'), script.indexOf('  // Space plays and pauses'));
  const year = Object.assign(new EventTarget(), { value: '2018' }), screen = new EventTarget();
  const isHeld = new Function('year', 'onYear', 'addEventListener', `let held = false;\n${body}\nreturn () => held;`)(year, () => {}, screen.addEventListener.bind(screen));
  // The pointer is released outside the handle and outside the window, by the keyboard focus or by the system.
  for (const [target, end] of [[screen, 'pointerup'], [screen, 'pointercancel'], [screen, 'blur'], [year, 'change']]) {
    year.dispatchEvent(new Event('pointerdown'));
    assert.equal(isHeld(), true);
    target.dispatchEvent(new Event(end));
    assert.equal(isHeld(), false, end);
  }
});

test('The dots of a track keep their size on the screen at every angle of view', async () => {
  const { buildCentreOrbits } = await import('../src/galactic-centre-orbits.js');
  const orbits = buildCentreOrbits(item => item, { unit: 1250 }), pixels = [];
  orbits.group.traverse(node => { if (node.material?.uniforms?.uPixel) pixels.push(node.material.uniforms.uPixel); });
  assert.ok(pixels.length > 0);
  const read = field => { orbits.update(1, { field }); return pixels.map(u => u.value.y ?? u.value); };
  const narrow = read(Math.tan(10 * Math.PI / 180)), wide = read(Math.tan(30 * Math.PI / 180));
  narrow.forEach((value, i) => near(wide[i] / value, Math.tan(30 * Math.PI / 180) / Math.tan(10 * Math.PI / 180), 1e-6));
});

test('Buffers of the orbits change only with the year or the scale', async () => {
  const { buildCentreOrbits } = await import('../src/galactic-centre-orbits.js');
  const orbits = buildCentreOrbits(item => item, { unit: 1250 });
  const places = [];
  const stars = orbits.group.children.find(node => node.name.startsWith('Stars'));
  places.push(stars.geometry.attributes.aPlace);
  // Quads instead of points, whose size has a limit on some graphics chips.
  assert(stars.isMesh && stars.geometry.instanceCount === CENTRE_STARS.length + 1);
  orbits.setPlaying(false);
  orbits.update(1);
  const version = places[0].version;
  orbits.update(1.1);
  assert.equal(places[0].version, version);
  orbits.setYear(2020);
  orbits.update(1.2);
  assert.equal(places[0].version, version + 1);
  orbits.update(1.3, { magnify: 2 });
  assert.equal(places[0].version, version + 2);
  // The light of the black hole is stored as a 32 bit number. The same value must not upload again.
  const lights = stars.geometry.attributes.aLight;
  orbits.update(1.4, { magnify: 2, centre: 0.7 });
  const light = lights.version;
  orbits.update(1.5, { magnify: 2, centre: 0.7 });
  assert.equal(lights.version, light);
});
