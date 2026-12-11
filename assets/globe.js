// 3D globe for "The path so far". Map: Natural Earth (via world-atlas); drawing: d3-geo.
(() => {
  const c = document.getElementById('globe'), g = c.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const countries = topojson.feature(WORLD, WORLD.objects.countries);
  // light copy of the map, used while the globe is moving: every 6th point, no tiny islands
  const thin = ring => ring.filter((_, i) => i % 6 === 0 || i === ring.length - 1);
  const coarse = { type: 'MultiPolygon', coordinates: countries.features
    .flatMap(f => !f.geometry ? [] : f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates)
    .filter(poly => poly[0].length > 40)
    .map(poly => poly.map(thin).filter(r => r.length > 3)) };

  // name, year, [lon, lat], label offset x, y, alignment
  const city = {
    Palermo:     ['2001',       [13.36, 38.12], -12,  4, 'right'],
    Zevenbergen: ['2018',       [4.60, 51.65],  -12, -4, 'right'],
    Milan:       ['2020',       [9.19, 45.46],   12,  9, 'left'],
    Konstanz:    ['2022',       [9.18, 47.66],   12,  3, 'left'],
    Barcelona:   ['2023 · now', [2.17, 41.39],   -4, 25, 'center'],
    Frankfurt:   ['2025',       [8.68, 50.11],   12, -3, 'left'],
  };
  const trip = ['Palermo', 'Zevenbergen', 'Milan', 'Konstanz', 'Barcelona', 'Frankfurt', 'Barcelona'];

  // two camera positions: close over Europe (tilted, so the horizon shows) and the whole planet
  const EUROPE = { lon: 7.8, lat: 6, zoom: 3.8 }, PLANET = { lon: 8, lat: 25, zoom: .98 };
  const view = { lon: -70, lat: 15, zoom: .9 };
  let tween = null, started = null, visible = false, drag = null, W, H, dpr;

  const projection = d3.geoOrthographic().clipAngle(90).precision(.4);
  // the globe itself is painted on a hidden canvas and only repainted when the view changes
  const back = document.createElement('canvas'), b = back.getContext('2d');
  const path = d3.geoPath(projection, b);
  let painted = '';
  function go(to) { tween = { from: { ...view }, to, t0: performance.now() }; }

  function resize() {
    W = c.clientWidth; H = c.clientHeight; dpr = Math.min(devicePixelRatio, 2);
    c.width = back.width = W * dpr; c.height = back.height = H * dpr;
    painted = '';
  }
  addEventListener('resize', resize); resize();

  function place() {
    const R = Math.min(W, H) * .46 * view.zoom;
    // when close up, push the globe down so that Europe sits in the middle of the frame
    const close = Math.max(0, Math.min(1, (view.zoom - 1) / 2));
    const shift = close * R * Math.sin(Math.max(0, 45 - EUROPE.lat) * Math.PI / 180);
    projection.scale(R).translate([W / 2, H / 2 + shift]).rotate([-view.lon, -view.lat]).clipExtent([[-5, -5], [W + 5, H + 5]]);
    return R;
  }
  const front = p => d3.geoDistance(p, [view.lon, view.lat]) < Math.PI / 2;
  // point at height h above the surface (h as a share of the radius)
  function lift(p, h) {
    const [x, y] = projection(p) || [0, 0], [cx, cy] = projection.translate();
    return [cx + (x - cx) * (1 + h), cy + (y - cy) * (1 + h)];
  }

  function paint(col, R, cx, cy, moving) {
    b.setTransform(dpr, 0, 0, dpr, 0, 0);
    b.clearRect(0, 0, W, H);
    projection.precision(moving ? 1.5 : .4);
    // atmosphere
    const air = b.createRadialGradient(cx, cy, R * .97, cx, cy, R * 1.09);
    air.addColorStop(0, col.glow + '66'); air.addColorStop(1, col.glow + '00');
    b.fillStyle = air; b.beginPath(); b.arc(cx, cy, R * 1.09, 0, 7); b.fill();
    // ocean, lit from the upper left
    const sea = b.createRadialGradient(cx - R * .35, cy - R * .6, R * .1, cx, cy, R);
    sea.addColorStop(0, col.sea[0]); sea.addColorStop(1, col.sea[1]);
    b.fillStyle = sea; b.beginPath(); path({ type: 'Sphere' }); b.fill();
    if (!moving) { b.strokeStyle = col.edge + '22'; b.lineWidth = .6; b.beginPath(); path(d3.geoGraticule10()); b.stroke(); }
    b.beginPath(); path(moving ? coarse : countries);
    b.fillStyle = col.land; b.fill();
    b.strokeStyle = col.edge; b.lineWidth = .7; b.stroke();
  }

  function draw(now) {
    const light = document.documentElement.classList.contains('light');
    const col = light
      ? { rosa: '#d63d75', sea: ['#ffffff', '#f6e9ee'], land: '#f4c6d6', edge: '#c96a8c', glow: '#d63d75', text: '#1d1418', muted: '#6f6066', halo: '#ffffff' }
      : { rosa: '#f6a5c0', sea: ['#24171d', '#0e090b'], land: '#4a303b', edge: '#a8798a', glow: '#f6a5c0', text: '#f3eef0', muted: '#b6a8ae', halo: '#080607' };
    const R = place(), [cx, cy] = projection.translate();
    const moving = !!(tween || drag);
    const key = [view.lon, view.lat, view.zoom, W, H, light, moving].join();
    if (key !== painted) { painted = key; paint(col, R, cx, cy, moving); }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.drawImage(back, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    const t = started === null ? 0 : calm ? 99 : (now - started) / 1000;
    // flights: arcs raised above the surface, drawn one after the other
    for (let i = 0; i < trip.length - 1; i++) {
      const done = Math.max(0, Math.min(1, (t - 2.6 - i * .75) / .85));
      if (!done) continue;
      const a = city[trip[i]][1], b = city[trip[i + 1]][1];
      const between = d3.geoInterpolate(a, b), home = i === trip.length - 2, height = d3.geoDistance(a, b) * (home ? .08 : .42);
      const pts = [], shadow = [];
      for (let k = 0; k <= 60; k++) {
        const u = k / 60 * done, p = between(u);
        if (!front(p)) continue;
        pts.push(lift(p, Math.sin(Math.PI * u) * height)); shadow.push(projection(p));
      }
      const line = (list, style, width) => { g.strokeStyle = style; g.lineWidth = width; g.beginPath(); list.forEach(q => g.lineTo(...q)); g.stroke(); };
      g.lineCap = 'round';
      line(shadow, light ? '#00000018' : '#00000066', 2);
      g.globalAlpha = Math.min(1, .5 + i * .125); line(pts, col.rosa, 2.5); g.globalAlpha = 1;
      if (home && done === 1 && pts.length > 8) {
        // arrowhead, stopping just short of the Barcelona dot
        const [x, y] = pts[pts.length - 5], [px, py] = pts[pts.length - 9], angle = Math.atan2(y - py, x - px);
        g.fillStyle = col.rosa; g.beginPath(); g.moveTo(x + 5 * Math.cos(angle), y + 5 * Math.sin(angle));
        for (const side of [2.6, -2.6]) g.lineTo(x + 10 * Math.cos(angle + side), y + 10 * Math.sin(angle + side));
        g.fill();
      }
    }

    // cities
    const small = W < 560;
    for (const [name, [year, p, x0, y0, align0]] of Object.entries(city)) {
      // on narrow screens Palermo's label goes under its dot, so it doesn't collide with Barcelona's
      const [dx, dy, align] = small && name === 'Palermo' ? [0, 21, 'center'] : [x0, y0, align0];
      if (!front(p) || view.zoom < 1.7) continue;
      const [x, y] = projection(p);
      if (name === 'Barcelona' && !calm) {
        const k = (now / 2000) % 1;
        g.strokeStyle = col.rosa; g.globalAlpha = 1 - k; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 5 + k * 14, 0, 7); g.stroke(); g.globalAlpha = 1;
      }
      g.fillStyle = name === 'Palermo' ? col.rosa : col.halo; g.strokeStyle = col.rosa; g.lineWidth = 2.5;
      g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.stroke();
      const f1 = `500 ${small ? 12 : 15}px Inter, sans-serif`, f2 = `300 ${small ? 10 : 12}px Inter, sans-serif`;
      g.font = f1; const w1 = g.measureText(name + ' ').width;
      g.font = f2; const w2 = g.measureText(year).width;
      const left = x + dx - (align === 'right' ? w1 + w2 : align === 'center' ? (w1 + w2) / 2 : 0);
      g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = col.halo;
      g.font = f1; g.strokeText(name, left, y + dy); g.fillStyle = col.text; g.fillText(name, left, y + dy);
      g.font = f2; g.strokeText(year, left + w1, y + dy); g.fillStyle = col.muted; g.fillText(year, left + w1, y + dy);
    }
    // a small pink dot marks Europe when looking at the whole planet
    if (view.zoom < 1.7 && front([8, 46])) { g.fillStyle = col.rosa; g.beginPath(); g.arc(...projection([8, 46]), 4, 0, 7); g.fill(); }
  }

  function frame(now) {
    if (visible) {
      if (tween) {
        // fixed duration, so it takes the same time on slow and fast computers
        const u = calm ? 1 : Math.max(0, Math.min(1, (now - tween.t0) / 2800));
        const e = u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
        for (const k of ['lon', 'lat']) view[k] = tween.from[k] + (tween.to[k] - tween.from[k]) * e;
        view.zoom = tween.from.zoom * Math.pow(tween.to.zoom / tween.from.zoom, e);
        if (u === 1) tween = null;
      }
      draw(now);
    }
    requestAnimationFrame(frame);
  }

  new IntersectionObserver(es => {
    visible = es[0].isIntersecting;
    if (visible && started === null && es[0].intersectionRatio >= .35) { started = performance.now(); go({ ...EUROPE }); }
  }, { threshold: [0, .35] }).observe(c);

  window.globeShot = (v) => { Object.assign(view, v || EUROPE); tween = null; started = -1e6; visible = true; draw(1000); };
  requestAnimationFrame(frame);
})();
