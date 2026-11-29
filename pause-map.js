(() => {
  'use strict';
  const html = document.documentElement;
  if (html.classList.contains('render') || !window.cityDashboard || !window.L) return;
  const map = window.cityDashboard.map;
  const api = window.sampleApp || {};
  const L = window.L;
  const MODES = [['walk', 'Walking'], ['bike', 'Biking'], ['transit', 'Bus']];
  const cache = new Map();
  let open = false;
  let mode = 'walk';
  let waypoint = null;
  let you = null;
  let line = null;
  let outline = null;
  let blip = null;
  let youMark = null;
  let audioCtx = null;
  let planning = 0;

  const hud = document.createElement('div');
  hud.className = 'pause-hud';
  hud.hidden = true;
  const frame = document.createElement('div');
  frame.className = 'pause-frame';
  const title = document.createElement('h2');
  title.textContent = 'Saskatoon';
  const list = document.createElement('div');
  list.setAttribute('role', 'radiogroup');
  list.setAttribute('aria-label', 'How to get there');
  const buttons = [];
  for (const [id, label] of MODES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pause-mode';
    b.dataset.mode = id;
    b.setAttribute('role', 'radio');
    b.innerHTML = '<span>' + label + '</span><small>—</small>';
    b.addEventListener('click', () => choose(id, true));
    b.addEventListener('mouseenter', () => blipSound('hover'));
    buttons.push(b);
    list.append(b);
  }
  const readout = document.createElement('p');
  readout.className = 'pause-readout';
  readout.textContent = 'Set a waypoint.';
  const help = document.createElement('p');
  help.className = 'pause-help';
  help.textContent = 'Click or Enter sets the waypoint. Arrows pan. + and − zoom. Esc closes.';
  const news = document.createElement('button');
  news.type = 'button';
  news.className = 'pause-news';
  news.textContent = 'Obituaries & events';
  news.addEventListener('click', () => { toggle(false); window.cityGuide?.show('news'); blipSound('select'); });
  frame.append(title, list, news, readout, help);
  const zoom = document.createElement('div');
  zoom.className = 'pause-zoom';
  for (const [mark, delta] of [['+', 1], ['−', -1]]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = mark;
    b.setAttribute('aria-label', delta > 0 ? 'Zoom in' : 'Zoom out');
    b.addEventListener('click', () => { map.setZoom(map.getZoom() + delta); blipSound('select'); });
    zoom.append(b);
  }
  const reticle = document.createElement('div');
  reticle.className = 'pause-reticle';
  reticle.hidden = true;
  hud.append(frame, zoom, reticle);
  const opener = document.createElement('button');
  opener.type = 'button';
  opener.className = 'pause-map-open';
  opener.textContent = 'Map';
  opener.title = 'Open the map menu (M)';
  opener.addEventListener('click', () => toggle(true));
  (document.querySelector('.map-wrap') || document.body).append(opener, hud);

  function audio() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }
  function tone(freq, dur, type, level) {
    try {
      const ctx = audio();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(level, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch { /* sound is optional */ }
  }
  function blipSound(kind) {
    if (kind === 'hover') tone(740, 0.045, 'square', 0.02);
    else if (kind === 'select') { tone(494, 0.07, 'triangle', 0.04); setTimeout(() => tone(740, 0.08, 'triangle', 0.035), 60); }
    else if (kind === 'back') tone(196, 0.1, 'sine', 0.04);
    else if (kind === 'waypoint') { tone(622, 0.08, 'square', 0.035); setTimeout(() => tone(932, 0.12, 'square', 0.03), 70); }
  }
  function metres(a, b) {
    const r = Math.PI / 180;
    const x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r);
    const y = (b.lat - a.lat) * r;
    return Math.sqrt(x * x + y * y) * 6371000;
  }
  function pretty(m) {
    if (!Number.isFinite(m)) return '—';
    return m < 950 ? Math.max(10, Math.round(m / 10) * 10) + ' m' : (m / 1000).toFixed(m < 9950 ? 1 : 0) + ' km';
  }
  function prettyTime(sec) {
    const m = Math.max(1, Math.round(sec / 60));
    return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60 ? m % 60 + ' min' : '');
  }
  function keyFor(from, to, travel) {
    const r = n => Math.round(n * 1e4) / 1e4;
    return travel + '|' + r(from.lat) + ',' + r(from.lon) + '|' + r(to.lat) + ',' + r(to.lon);
  }
  function here() {
    try {
      const saved = JSON.parse(localStorage.getItem('yxe:here') || 'null');
      if (saved && Number.isFinite(saved.lat) && Number.isFinite(saved.lon)) return {lat: saved.lat, lon: saved.lon, name: 'You'};
    } catch { /* ignore */ }
    const c = map.getCenter();
    return {lat: c.lat, lon: c.lng, name: 'Map centre'};
  }
  function paintModes(summary) {
    for (const b of buttons) {
      b.setAttribute('aria-checked', String(b.dataset.mode === mode));
      const small = b.querySelector('small');
      if (summary && summary[b.dataset.mode]) small.textContent = summary[b.dataset.mode];
    }
  }
  function draw(path, dest) {
    if (outline) map.removeLayer(outline);
    if (line) map.removeLayer(line);
    if (blip) map.removeLayer(blip);
    outline = L.polyline(path, {color: '#2a2110', weight: 11, opacity: .85, interactive: false}).addTo(map);
    line = L.polyline(path, {color: '#e6c34a', weight: 6, opacity: 1, interactive: false}).addTo(map);
    blip = L.marker([dest.lat, dest.lon], {keyboard: false, zIndexOffset: 800, icon: L.divIcon({className: 'waypoint-blip', html: '<span></span>', iconSize: [16, 16], iconAnchor: [8, 8]})}).addTo(map);
  }
  function markYou(pos) {
    if (youMark) map.removeLayer(youMark);
    youMark = L.marker([pos.lat, pos.lon], {keyboard: false, interactive: false, zIndexOffset: 700, icon: L.divIcon({className: 'you-blip', html: '<span></span>', iconSize: [10, 10], iconAnchor: [5, 5]})}).addTo(map);
  }
  function straight(from, to, travel) {
    const distance = metres(from, to);
    const speed = travel === 'bike' ? 4.6 : travel === 'transit' ? 7.5 : 1.25;
    const extra = travel === 'transit' ? 240 : 0;
    return {status: 'estimate', duration: distance / speed + extra, distance, path: [[from.lat, from.lon], [to.lat, to.lon]], label: 'Straight-line estimate'};
  }
  function fromPlan(res, travel) {
    const option = res && res.options && res.options[0];
    if (!option) return null;
    const path = [];
    let distance = 0;
    for (const leg of option.legs || []) {
      distance += Number(leg.distance) || 0;
      for (const p of leg.path || []) if (Array.isArray(p) && Number.isFinite(p[0])) path.push(p);
    }
    let label = travel === 'transit' ? (option.transfers ? option.transfers + ' transfer' + (option.transfers > 1 ? 's' : '') : 'Direct bus') : 'On the street';
    const bus = (option.legs || []).find(leg => leg.type === 'bus');
    if (bus) label = 'Bus ' + (bus.route && bus.route.shortName || '') + (bus.headsign ? ' ' + bus.headsign : '');
    return {status: 'ok', duration: option.duration, distance, path, label};
  }
  async function route() {
    if (!open || !waypoint) return;
    const from = here();
    you = from;
    markYou(from);
    const id = ++planning;
    const cacheKey = keyFor(from, waypoint, mode);
    let result = cache.get(cacheKey) || null;
    readout.textContent = result ? '' : 'Plotting…';
    if (!result && api.plan) {
      try {
        const res = await api.plan({from, to: waypoint, mode, when: 'now'});
        if (id !== planning) return;
        result = fromPlan(res, mode);
        if (result) cache.set(cacheKey, result);
      } catch { result = null; }
    }
    if (id !== planning) return;
    if (!result || !result.path || result.path.length < 2) result = straight(from, waypoint, mode);
    draw(result.path, waypoint);
    const text = prettyTime(result.duration) + ' · ' + pretty(result.distance) + (result.label ? ' · ' + result.label : '');
    readout.textContent = text;
    const summary = {};
    summary[mode] = prettyTime(result.duration) + ' · ' + pretty(result.distance);
    paintModes(summary);
  }
  function choose(next, sound) {
    mode = next;
    paintModes();
    if (sound) blipSound('select');
    route();
  }
  function drop(latlng, sound) {
    waypoint = {lat: latlng.lat, lon: latlng.lng, name: 'Waypoint'};
    if (sound) blipSound('waypoint');
    route();
  }
  function toggle(force) {
    open = typeof force === 'boolean' ? force : !open;
    html.classList.toggle('pause-map', open);
    hud.hidden = !open;
    reticle.hidden = !open;
    if (open) {
      blipSound('select');
      paintModes();
      setTimeout(() => map.invalidateSize(), 40);
    } else {
      blipSound('back');
      setTimeout(() => map.invalidateSize(), 40);
    }
  }
  map.on('click', event => { if (!open) return; drop(event.latlng, true); });
  document.addEventListener('keydown', event => {
    const typing = event.target && (event.target.closest('input, textarea, select') || event.target.isContentEditable);
    if (!open) {
      if (!typing && (event.key === 'm' || event.key === 'M')) { event.preventDefault(); toggle(true); }
      return;
    }
    if (event.key === 'Escape' || event.key === 'Backspace') { event.preventDefault(); toggle(false); return; }
    if (typing) return;
    const step = event.shiftKey ? 280 : 140;
    if (event.key === 'ArrowUp') { map.panBy([0, -step]); event.preventDefault(); }
    else if (event.key === 'ArrowDown') { map.panBy([0, step]); event.preventDefault(); }
    else if (event.key === 'ArrowLeft') { map.panBy([-step, 0]); event.preventDefault(); }
    else if (event.key === 'ArrowRight') { map.panBy([step, 0]); event.preventDefault(); }
    else if (event.key === '+' || event.key === '=') { map.zoomIn(); blipSound('hover'); }
    else if (event.key === '-' || event.key === '_') { map.zoomOut(); blipSound('hover'); }
    else if (event.key === 'Enter') { const c = map.getCenter(); drop(c, true); event.preventDefault(); }
    else if (event.key === '1') choose('walk', true);
    else if (event.key === '2') choose('bike', true);
    else if (event.key === '3') choose('transit', true);
  }, true);
  paintModes();
})();
