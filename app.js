/* ============================================
   WEDDINGSEATS — APP LOGIC
   ============================================ */

// ---- STATE ----
let state = {
  guests: [],
  tables: [],
  seats: {},      // { tableId_seatIndex: guestId }
  nextGuestId: 1,
  nextTableId: 1,
  view: null,     // { x, y, zoom, bg } — canvas pan/zoom + page style
};

const DEFAULT_VIEW = { x: 0, y: 0, zoom: 1, bg: 'dots' };

let draggedGuestId = null;
let currentSeatContext = null; // { tableId, seatIndex }
let selectedDiets = [];
let selectedShape = 'round';

// ---- INIT ----
window.addEventListener('DOMContentLoaded', () => {
  loadState();
  state.view = { ...DEFAULT_VIEW, ...(state.view || {}) };
  state.tables.forEach(normalizeTable);
  initCouple();
  state.guests.forEach(g => { g.side = normalizeSide(g.side); g.relation = normalizeRelation(g.relation); });
  if (state.tables.length === 0 && state.guests.length === 0) {
    seedDemo();
  }
  initCanvas();
  applyCoupleColors();
  renderAll();
  applyView();
});

function seedDemo() {
  const demoGuests = [
    { first: 'Sarah', last: 'Miller', group: 'Miller Family', side: 'A', relation: 'Family', dietary: ['Vegetarian'], notes: '' },
    { first: 'James', last: 'Robinson', group: 'Robinson Family', side: 'B', relation: 'Family', dietary: [], notes: '' },
    { first: 'Anna', last: 'Kim', group: 'Kim Family', side: 'A', relation: 'Friend', dietary: ['Vegan'], notes: '' },
    { first: 'Tom', last: 'Baker', group: 'Baker Family', side: 'B', dietary: [], notes: '' },
    { first: 'Lisa', last: 'Park', group: 'Kim Family', side: 'A', dietary: ['Gluten-Free'], notes: '' },
    { first: 'David', last: 'Harper', group: 'Harper Family', side: 'B', dietary: [], notes: '' },
    { first: 'Emma', last: 'Wilson', group: 'Wilson Family', side: 'Both', relation: 'Friend', dietary: [], notes: '' },
    { first: 'Noah', last: 'Taylor', group: 'Taylor Family', side: 'B', dietary: ['Nut Allergy'], notes: '' },
  ];
  demoGuests.forEach(g => addGuest(g, false));

  addTable({ name: 'Head Table', shape: 'banquet', seats: 6 }, 100, 60, false);
  addTable({ name: 'Table 1', shape: 'round', seats: 8 }, 120, 260, false);
  addTable({ name: 'Table 2', shape: 'round', seats: 8 }, 420, 260, false);

  saveState();
}

// ---- GUESTS ----
function addGuest(data, save = true) {
  const guest = {
    id: 'g' + state.nextGuestId++,
    first: data.first.trim(),
    last: (data.last || '').trim(),
    group: (data.group || '').trim(),
    side: normalizeSide(data.side),
    relation: normalizeRelation(data.relation),
    dietary: data.dietary || [],
    notes: (data.notes || '').trim(),
  };
  state.guests.push(guest);
  if (save) saveState();
  return guest;
}

// ---- THE COUPLE & GUEST SIDES ----
// Sides are stored neutrally as 'A' / 'B' / 'Both' / '' so they work for any couple
// (two brides, two grooms, a bride and a groom, nonbinary partners, no titles at all).
// What each side is *called* and its colour come from state.couple and can change anytime.
const SIDES = [
  { id: 'A',    cls: 'a'    },
  { id: 'B',    cls: 'b'    },
  { id: 'Both', cls: 'both' },
  { id: '',     cls: 'none' },
];
const RELATIONS = ['Family', 'Friend', 'Colleague', 'Other'];
const TITLE_SUGGESTIONS = ['Bride', 'Groom', 'Partner'];

// Partner colours deliberately avoid a fixed pink-for-bride / blue-for-groom scheme
const PARTNER_COLORS = {
  coral:     { side: '#EFAE96', edge: '#cf8a70', soft: '#fcefe9', ink: '#7a3a22', label: 'Coral' },
  rose:      { side: '#E9A9B7', edge: '#c97d8e', soft: '#fbecef', ink: '#7a2c40', label: 'Rose' },
  lavender:  { side: '#BEADE0', edge: '#9583c2', soft: '#f2eefa', ink: '#43356e', label: 'Lavender' },
  hydrangea: { side: '#8FAFD1', edge: '#5f86b3', soft: '#e8f0f8', ink: '#1f3d63', label: 'Hydrangea' },
  sage:      { side: '#A9C9A2', edge: '#7aa572', soft: '#eef6ec', ink: '#2f5228', label: 'Sage' },
  seaglass:  { side: '#8CC5BA', edge: '#5ea294', soft: '#e7f4f1', ink: '#1f5047', label: 'Sea glass' },
};

function defaultCouple() {
  return {
    a: { name: '', title: 'Partner', color: 'coral' },
    b: { name: '', title: 'Partner', color: 'hydrangea' },
    configured: false,
  };
}

function initCouple() {
  if (state.couple && state.couple.a && state.couple.b) return;
  // Plans made before this existed used Bride/Groom sides — keep their meaning & colours
  const legacy = state.guests.some(g => /^(bride|groom)/i.test(g.side || ''));
  state.couple = defaultCouple();
  if (legacy) {
    state.couple.a = { name: '', title: 'Bride', color: 'rose' };
    state.couple.b = { name: '', title: 'Groom', color: 'hydrangea' };
  }
}

function applyCoupleColors() {
  const root = document.documentElement.style;
  ['a', 'b'].forEach(k => {
    const c = PARTNER_COLORS[state.couple[k].color] || PARTNER_COLORS.coral;
    root.setProperty(`--p${k}`, c.side);
    root.setProperty(`--p${k}-edge`, c.edge);
    root.setProperty(`--p${k}-soft`, c.soft);
    root.setProperty(`--p${k}-ink`, c.ink);
  });
}

// Short name for a partner: their name, else their title ("Bride 1"/"Bride 2" if both share one)
function partnerShort(id, couple = state.couple) {
  const k = id === 'A' ? 'a' : 'b', other = couple[id === 'A' ? 'b' : 'a'];
  const p = couple[k], num = id === 'A' ? 1 : 2;
  if (p.name) return p.name;
  const title = p.title || 'Partner';
  if (!other.name && (other.title || 'Partner').toLowerCase() === title.toLowerCase()) return `${title} ${num}`;
  return title;
}
function sideShort(id, couple) {
  if (id === 'A' || id === 'B') return partnerShort(id, couple);
  return id === 'Both' ? 'Both' : 'Not set';
}
function sideLabel(id, couple) {
  if (id === 'A' || id === 'B') return partnerShort(id, couple) + "'s side";
  return id === 'Both' ? 'Both sides' : 'Side not set';
}

function normalizeSide(v) {
  const raw = String(v || '').trim();
  if (raw === 'A' || raw === 'B' || raw === 'Both') return raw;
  const k = raw.toLowerCase().replace(/['’]s( side)?$/, '').replace(/\s+side$/, '').trim();
  if (!k) return '';
  if (['both', 'mutual', 'shared', 'both sides'].includes(k)) return 'Both';
  const c = state.couple || defaultCouple();
  for (const key of ['a', 'b']) {
    if (c[key].name && k === c[key].name.toLowerCase()) return key.toUpperCase();
  }
  if (['a', '1', 'partner a', 'partner 1'].includes(k)) return 'A';
  if (['b', '2', 'partner b', 'partner 2'].includes(k)) return 'B';
  const ta = (c.a.title || '').toLowerCase(), tb = (c.b.title || '').toLowerCase();
  if (ta !== tb) {
    if (k === ta) return 'A';
    if (k === tb) return 'B';
  }
  // Fallback for older plans / spreadsheets
  if (k.startsWith('bride')) return 'A';
  if (k.startsWith('groom')) return 'B';
  return '';
}
function normalizeRelation(v) {
  const k = String(v || '').trim().toLowerCase();
  return RELATIONS.find(r => r.toLowerCase() === k) || (k ? 'Other' : '');
}
function sideClass(guest) {
  return 'side-' + (SIDES.find(s => s.id === (guest.side || '')) || SIDES[3]).cls;
}
// Tags shown for every guest, seated or not
function guestTagsHTML(guest) {
  const tags = [];
  if (guest.side) tags.push(`<span class="guest-tag side ${sideClass(guest)}">${sideLabel(guest.side)}</span>`);
  if (guest.relation) tags.push(`<span class="guest-tag rel">${guest.relation}</span>`);
  if (guest.group) tags.push(`<span class="guest-tag">${guest.group}</span>`);
  guest.dietary.forEach(d => tags.push(`<span class="guest-tag dietary">${d}</span>`));
  return tags.length ? `<div class="guest-tags">${tags.join('')}</div>` : '';
}
function guestSummary(guest) {
  return [getGuestName(guest), sideLabel(guest.side), guest.relation, guest.group,
    guest.dietary.join(', ')].filter(Boolean).join(' · ');
}

// Highlight one side across the list and the floor (null = everyone)
let sideFocus = null;
function setSideFocus(side) {
  sideFocus = sideFocus === side ? null : side;
  renderAll();
}
function renderSideFilters() {
  const counts = {};
  SIDES.forEach(s => counts[s.id] = 0);
  state.guests.forEach(g => counts[g.side || '']++);
  const chip = (side, label, cls, n) => `<button class="side-chip ${cls}${sideFocus === side ? ' active' : ''}"
      onclick="setSideFocus(${side === null ? 'null' : `'${side}'`})" aria-pressed="${sideFocus === side}">
      ${cls ? '<span class="side-swatch"></span>' : ''}${label}<span class="side-n">${n}</span></button>`;
  const html = [chip(null, 'All', '', state.guests.length)];
  SIDES.forEach(s => {
    if (s.id === '' && !counts[''] && sideFocus !== '') return;
    if (s.id === 'Both' && !counts.Both && sideFocus !== 'Both') return;
    html.push(chip(s.id, sideShort(s.id), 'side-' + s.cls, counts[s.id]));
  });
  document.getElementById('side-filter').innerHTML = html.join('');
  document.getElementById('couple-nudge').hidden = !!state.couple.configured;

  // floor legend (doubles as the same toggle)
  document.getElementById('floor-legend').innerHTML =
    SIDES.map(s => `<button class="legend-item side-${s.cls}${sideFocus === s.id ? ' active' : ''}"
      onclick="setSideFocus('${s.id}')" title="Highlight ${s.id ? sideLabel(s.id).toLowerCase() : 'guests with no side set'}">
      <span class="legend-swatch"></span>${s.id === 'A' || s.id === 'B' ? sideShort(s.id) : s.id === 'Both' ? 'Both sides' : 'Not set'}</button>`).join('') +
    '<span class="legend-item legend-empty"><span class="legend-swatch"></span>Empty</span>';
  document.getElementById('floor-canvas').classList.toggle('side-focused', sideFocus !== null);
}

function getGuestName(guest) {
  return guest.first + (guest.last ? ' ' + guest.last : '');
}

function getGuestInitials(guest) {
  return (guest.first[0] + (guest.last ? guest.last[0] : '')).toUpperCase();
}

function isGuestSeated(guestId) {
  return Object.values(state.seats).includes(guestId);
}

function getGuestTableSeat(guestId) {
  for (const [key, gid] of Object.entries(state.seats)) {
    if (gid === guestId) return key;
  }
  return null;
}

// ---- TABLES ----
const MAX_SEATS = 40;
// Square & rectangle tables keep a seat count per side: [top, right, bottom, left].
// Seat indices always run clockwise: top L→R, right T→B, bottom R→L, left B→T.
const isSided = shape => shape === 'square' || shape === 'banquet';

function defaultSideCounts(shape, n) {
  if (shape === 'banquet') {
    const half = Math.ceil(n / 2);
    return [half, 0, n - half, 0];
  }
  const base = Math.floor(n / 4), extra = n % 4;
  return [base + (extra > 0), base + (extra > 2), base + (extra > 1), base];
}

function normalizeTable(table) {
  if (!isSided(table.shape)) { delete table.sideCounts; return; }
  const sc = table.sideCounts;
  if (Array.isArray(sc) && sc.length === 4 && sc.reduce((a, b) => a + b, 0) === table.seats) return;
  if (table.shape === 'banquet' && !sc) {
    // Older plans numbered a rectangle's bottom row left→right. Seats now run
    // clockwise, so flip those keys to keep every guest in the same chair.
    const half = Math.ceil(table.seats / 2), rem = table.seats - half;
    const moved = {};
    for (let i = 0; i < rem; i++) {
      const k = table.id + '_' + (half + i);
      if (state.seats[k]) moved[table.id + '_' + (half + rem - 1 - i)] = state.seats[k];
      delete state.seats[k];
    }
    Object.assign(state.seats, moved);
  }
  table.sideCounts = defaultSideCounts(table.shape, table.seats);
}

function addTable(data, x, y, save = true) {
  const table = {
    id: 't' + state.nextTableId++,
    name: data.name,
    shape: data.shape,
    seats: Math.min(MAX_SEATS, Math.max(1, parseInt(data.seats) || 8)),
    x: x,
    y: y,
  };
  normalizeTable(table);
  if (x == null || y == null) {
    // Drop new tables in the middle of what the user is currently looking at
    const c = viewportCenterWorld();
    const { w, h } = getTableLayout(table);
    table.x = c.x - w / 2 + (Math.random() - 0.5) * 80;
    table.y = c.y - h / 2 + (Math.random() - 0.5) * 80;
  }
  state.tables.push(table);
  if (save) saveState();
  return table;
}

// ---- TABLE SHAPES ----
const TABLE_SHAPES = [
  { id: 'round',   label: 'Round' },
  { id: 'square',  label: 'Square' },
  { id: 'banquet', label: 'Rectangle' },
];

function shapeLabel(shape) {
  const s = TABLE_SHAPES.find(s => s.id === shape);
  return s ? s.label : shape;
}

// Small SVG pictogram of a table shape with its chairs
function shapeIcon(shape, size = 40) {
  const seat = (x, y) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.7" class="si-seat"/>`;
  let body = '', seats = '';
  if (shape === 'square') {
    body = '<rect x="11" y="11" width="18" height="18" rx="2.5" class="si-table"/>';
    [[16,5],[24,5],[35,16],[35,24],[24,35],[16,35],[5,24],[5,16]].forEach(([x,y]) => seats += seat(x, y));
  } else if (shape === 'banquet') {
    body = '<rect x="4" y="14.5" width="32" height="11" rx="2.5" class="si-table"/>';
    [10,20,30].forEach(x => { seats += seat(x, 8.5) + seat(x, 31.5); });
  } else {
    body = '<circle cx="20" cy="20" r="9.5" class="si-table"/>';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 2 * Math.PI - Math.PI / 2;
      seats += seat(20 + 15.5 * Math.cos(a), 20 + 15.5 * Math.sin(a));
    }
  }
  return `<svg class="shape-icon" viewBox="0 0 40 40" width="${size}" height="${size}" aria-hidden="true">${seats}${body}</svg>`;
}

// Geometry of a table in world coordinates (wrap size + body box inside it)
function getTableLayout(table) {
  const P = 20;
  if (isSided(table.shape)) {
    const [t, r, b, l] = table.sideCounts || defaultSideCounts(table.shape, table.seats);
    let w, h;
    if (table.shape === 'square') {
      w = h = Math.max(90, Math.max(t, r, b, l) * 32 + 16);
    } else {
      w = Math.max(140, Math.max(t, b) * 44);
      h = Math.max(70, Math.max(l, r) * 34 + 16);
    }
    return { w: w + P * 2, h: h + P * 2, bodyW: w, bodyH: h, bodyX: P, bodyY: P };
  }
  // round: grow with seat count so chairs don't overlap
  const s = Math.max(100, Math.round(2 * (table.seats * 4.5 - 18)));
  return { w: s + P * 2, h: s + P * 2, bodyW: s, bodyH: s, bodyX: P, bodyY: P };
}

const SEAT_OFF = 18;   // seat centre distance outside the table edge
const ADD_OFF = 40;    // "+" handle distance outside the table edge

// Seat positions + "add seat here" handles, in the table wrap's coordinates
function getSeatGeometry(table) {
  const L = getTableLayout(table);
  const seats = [], adds = [];

  if (!isSided(table.shape)) {
    const n = table.seats, R = L.bodyW / 2, cx = L.bodyX + R, cy = L.bodyY + R;
    const at = (frac, rad) => {
      const a = frac * 2 * Math.PI - Math.PI / 2;
      return { x: cx + rad * Math.cos(a), y: cy + rad * Math.sin(a) };
    };
    for (let i = 0; i < n; i++) seats.push(at(i / n, R + SEAT_OFF));
    // one handle in each gap; inserting at i+1 puts the new seat between i and i+1
    for (let i = 0; i < n; i++) adds.push({ ...at((i + 0.5) / n, R + ADD_OFF), index: i + 1, side: null });
    return { L, seats, adds };
  }

  const { bodyX: ox, bodyY: oy, bodyW: w, bodyH: h } = L;
  const sidePos = [
    (t, o) => ({ x: ox + w * t,       y: oy - o }),
    (t, o) => ({ x: ox + w + o,       y: oy + h * t }),
    (t, o) => ({ x: ox + w * (1 - t), y: oy + h + o }),
    (t, o) => ({ x: ox - o,           y: oy + h * (1 - t) }),
  ];
  let start = 0;
  table.sideCounts.forEach((c, si) => {
    for (let k = 0; k < c; k++) seats.push(sidePos[si]((k + 0.5) / c, SEAT_OFF));
    // handles before, between and after this side's seats (one in the middle if empty)
    for (let k = 0; k <= c; k++) {
      const t = c === 0 ? 0.5 : k / c;
      adds.push({ ...sidePos[si](t, ADD_OFF), index: start + k, side: si });
    }
    start += c;
  });
  return { L, seats, adds };
}

function getTableSeatedCount(tableId) {
  return Object.entries(state.seats)
    .filter(([k, v]) => k.startsWith(tableId + '_') && v)
    .length;
}

function getTableGuests(tableId) {
  const guests = [];
  for (let i = 0; i < getTableById(tableId).seats; i++) {
    const gid = state.seats[tableId + '_' + i];
    if (gid) guests.push(state.guests.find(g => g.id === gid));
  }
  return guests.filter(Boolean);
}

function getTableById(id) {
  return state.tables.find(t => t.id === id);
}

// ---- SEAT EDITING ----
function moveSeatKey(tableId, from, to) {
  const a = tableId + '_' + from, b = tableId + '_' + to;
  if (state.seats[a]) state.seats[b] = state.seats[a];
  else delete state.seats[b];
  delete state.seats[a];
}

function sideOfSeat(table, index) {
  let acc = 0;
  for (let si = 0; si < 4; si++) {
    acc += table.sideCounts[si];
    if (index < acc) return si;
  }
  return 3;
}

// Insert an empty seat at clockwise position `index` (on `side` for square/rectangle)
function insertSeat(tableId, index, side) {
  const table = getTableById(tableId);
  if (!table) return;
  if (table.seats >= MAX_SEATS) { showToast(`Max ${MAX_SEATS} seats per table.`); return; }
  for (let j = table.seats - 1; j >= index; j--) moveSeatKey(table.id, j, j + 1);
  table.seats++;
  if (isSided(table.shape)) table.sideCounts[side]++;
  saveState();
  renderAll();
}

function removeSeat(tableId, index) {
  const table = getTableById(tableId);
  if (!table) return;
  if (table.seats <= 1) { showToast('A table needs at least one seat.'); return; }
  const gid = state.seats[tableId + '_' + index];
  delete state.seats[tableId + '_' + index];
  if (isSided(table.shape)) table.sideCounts[sideOfSeat(table, index)]--;
  for (let j = index + 1; j < table.seats; j++) moveSeatKey(table.id, j, j - 1);
  table.seats--;
  saveState();
  renderAll();
  const guest = gid && state.guests.find(g => g.id === gid);
  showToast(guest ? `Seat removed — ${getGuestName(guest)} is back on the guest list.` : 'Seat removed.');
}

// Stepper: add to the emptiest side that already has chairs; remove an empty seat first
function stepSeats(delta) {
  const table = getTableById(selectedTableId);
  if (!table) return;
  if (delta > 0) {
    if (!isSided(table.shape)) { insertSeat(table.id, table.seats, null); return; }
    const used = table.sideCounts.map((c, i) => i).filter(i => table.sideCounts[i] > 0);
    const pool = used.length ? used : [0, 1, 2, 3];
    const side = pool.reduce((best, i) => table.sideCounts[i] < table.sideCounts[best] ? i : best, pool[0]);
    const end = table.sideCounts.slice(0, side + 1).reduce((a, b) => a + b, 0);
    insertSeat(table.id, end, side);
  } else {
    let idx = table.seats - 1;
    for (let j = table.seats - 1; j >= 0; j--) {
      if (!state.seats[table.id + '_' + j]) { idx = j; break; }
    }
    removeSeat(table.id, idx);
  }
}

function clearTableGuests(tableId = selectedTableId) {
  const table = getTableById(tableId);
  if (!table) return;
  const n = getTableSeatedCount(tableId);
  if (!n) { showToast(table.name + ' is already empty.'); return; }
  if (!confirm(`Return ${n} guest${n !== 1 ? 's' : ''} at ${table.name} to the guest list?`)) return;
  for (const key of Object.keys(state.seats)) {
    if (key.startsWith(tableId + '_')) delete state.seats[key];
  }
  saveState();
  renderAll();
  showToast(`${n} guest${n !== 1 ? 's' : ''} unseated from ${table.name}.`);
}

// ---- RENDER ALL ----
function renderAll() {
  renderSideFilters();
  renderGuestList();
  renderFloor();
  renderTableList();
  updateStats();
}

// ---- GUEST LIST ----
// Grouped into collapsible sections: "Unseated", then one per table (seat order).
let guestFilter = '';
const COLLAPSE_KEY = 'weddingseats_collapsed_groups';
const collapsedGroups = (() => {
  try { return new Set(JSON.parse(localStorage.getItem(COLLAPSE_KEY) || '[]')); }
  catch (e) { return new Set(); }
})();

function toggleGuestGroup(key) {
  if (collapsedGroups.has(key)) collapsedGroups.delete(key);
  else collapsedGroups.add(key);
  try { localStorage.setItem(COLLAPSE_KEY, JSON.stringify([...collapsedGroups])); } catch (e) { /* ignore */ }
  renderGuestList();
}

const CHEVRON = '<svg class="gl-chev" viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function renderGuestList(filter = guestFilter) {
  guestFilter = filter;
  const q = filter.trim().toLowerCase();
  const matches = g => (sideFocus === null || (g.side || '') === sideFocus) && (!q ||
    getGuestName(g).toLowerCase().includes(q) || g.group.toLowerCase().includes(q) ||
    (g.relation || '').toLowerCase().includes(q));
  const filtering = !!q || sideFocus !== null;

  const list = document.getElementById('guest-list');
  const seatedCount = state.guests.filter(g => isGuestSeated(g.id)).length;
  document.getElementById('guest-count-label').textContent =
    `${state.guests.length} guests · ${seatedCount} seated`;

  list.innerHTML = '';
  if (state.guests.length === 0) {
    list.innerHTML = '<div style="text-align:center;color:#aaa;font-size:0.8rem;padding:20px;">No guests yet.<br/>Add one below!</div>';
    return;
  }

  const sections = [];
  const unseated = state.guests.filter(g => !isGuestSeated(g.id));
  sections.push({
    key: 'unseated', title: 'Unseated', table: null,
    rows: unseated.map(guest => ({ guest })),
    count: String(unseated.length),
    empty: 'Everyone has a seat 🎉',
  });
  state.tables.forEach(table => {
    const rows = [];
    for (let i = 0; i < table.seats; i++) {
      const gid = state.seats[table.id + '_' + i];
      const guest = gid && state.guests.find(g => g.id === gid);
      if (guest) rows.push({ guest, seatIndex: i });
    }
    sections.push({
      key: table.id, title: table.name, table,
      rows, count: `${rows.length}/${table.seats}`,
      empty: 'No one here yet — drag guests in',
    });
  });

  let shown = 0;
  sections.forEach(sec => {
    const rows = sec.rows.filter(r => matches(r.guest));
    if (filtering && rows.length === 0) return;   // filtering: only sections with hits
    shown++;
    const open = q ? true : !collapsedGroups.has(sec.key);

    const el = document.createElement('div');
    el.className = 'gl-section' + (sec.table ? '' : ' unseated') + (open ? ' open' : '') +
      (!sec.table && sec.rows.length ? ' has-unseated' : '') +
      (sec.table && sec.rows.length >= sec.table.seats ? ' full' : '');
    el.dataset.group = sec.key;

    const head = document.createElement('div');
    head.className = 'gl-head-row';
    head.innerHTML = `
      <button class="gl-head" aria-expanded="${open}">
        ${CHEVRON}
        ${sec.table ? `<span class="gl-icon">${shapeIcon(sec.table.shape, 16)}</span>` : '<span class="gl-dot"></span>'}
        <span class="gl-title">${sec.title}</span>
        <span class="gl-count">${sec.count}</span>
      </button>
      ${sec.table ? '<button class="gl-locate" title="Show on floor" aria-label="Show table on floor">⌖</button>' : ''}`;
    head.querySelector('.gl-head').addEventListener('click', () => toggleGuestGroup(sec.key));
    const locate = head.querySelector('.gl-locate');
    if (locate) locate.addEventListener('click', () => scrollToTable(sec.table.id));
    el.appendChild(head);

    if (open) {
      const body = document.createElement('div');
      body.className = 'gl-body';
      if (rows.length === 0) body.innerHTML = `<div class="gl-empty">${sec.empty}</div>`;
      rows.forEach(r => body.appendChild(makeGuestItem(r.guest, sec.table, r.seatIndex)));
      el.appendChild(body);
    }

    // Drop a guest on a section: Unseated → unseat; table → first open seat
    el.addEventListener('dragover', e => {
      if (!draggedGuestId) return;
      e.preventDefault();
      el.classList.add('drop-hover');
    });
    el.addEventListener('dragleave', e => {
      if (!el.contains(e.relatedTarget)) el.classList.remove('drop-hover');
    });
    el.addEventListener('drop', e => {
      e.preventDefault();
      el.classList.remove('drop-hover');
      const gid = draggedGuestId;
      if (!gid) return;
      const guest = state.guests.find(g => g.id === gid);
      if (!sec.table) {
        if (!isGuestSeated(gid)) return;
        unseatGuest(gid);
        saveState();
        renderAll();
        showToast(`${getGuestName(guest)} moved to Unseated.`);
      } else {
        const at = getGuestTableSeat(gid);
        if (at && at.startsWith(sec.table.id + '_')) return; // already at this table
        assignToFirstSeat(sec.table.id, gid);
      }
    });

    list.appendChild(el);
  });

  if (filtering && shown === 0) {
    list.innerHTML = '<div class="gl-empty" style="text-align:center;padding:20px;">No guests match.</div>';
  }
}

function makeGuestItem(guest, table, seatIndex) {
  const div = document.createElement('div');
  div.className = 'guest-item ' + sideClass(guest) + (table ? ' seated' : '');
  div.draggable = true;
  div.dataset.guestId = guest.id;

  div.innerHTML = `
    <div class="guest-avatar ${sideClass(guest)}" title="${sideLabel(guest.side)}">${getGuestInitials(guest)}</div>
    <div class="guest-info">
      <div class="guest-name">${getGuestName(guest)}</div>
      ${guestTagsHTML(guest)}
    </div>
    <div class="guest-aside">
      ${table ? `<span class="guest-seat">Seat ${seatIndex + 1}</span>` : ''}
      <button class="guest-edit" title="Edit guest" aria-label="Edit ${getGuestName(guest)}">✎</button>
    </div>
  `;
  div.querySelector('.guest-edit').addEventListener('click', e => {
    e.stopPropagation();
    openEditGuestModal(guest.id);
  });
  if (table) {
    div.title = `${guestSummary(guest)}\n${table.name}, seat ${seatIndex + 1} — click to find on the floor, drag to move.`;
    div.addEventListener('click', () => focusGuestSeat(table.id, seatIndex));
  } else {
    div.title = guestSummary(guest) + '\nDrag onto a seat or table.';
  }

  div.addEventListener('dragstart', e => {
    draggedGuestId = guest.id;
    div.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', getGuestName(guest));
    setGuestDragImage(e, guest);
  });
  div.addEventListener('dragend', () => {
    draggedGuestId = null;
    div.classList.remove('dragging');
    document.querySelectorAll('.drop-hover').forEach(n => n.classList.remove('drop-hover'));
  });
  return div;
}

// Pan to the guest's table and pulse their chair
function focusGuestSeat(tableId, seatIndex) {
  scrollToTable(tableId);
  const node = document.querySelectorAll(`[data-table-id="${tableId}"] .table-seat-node`)[seatIndex];
  if (node) {
    node.classList.remove('seat-flash');
    void node.offsetWidth;
    node.classList.add('seat-flash');
  }
}

// A small name chip that trails below-right of the cursor, so the seat under
// the pointer stays visible (instead of the whole guest card).
function setGuestDragImage(e, guest) {
  const ghost = document.createElement('div');
  ghost.className = 'drag-ghost';
  ghost.innerHTML = `<div class="drag-ghost-chip">
    <span class="drag-ghost-av ${sideClass(guest)}">${getGuestInitials(guest)}</span>
    <span>${getGuestName(guest)}</span></div>`;
  document.body.appendChild(ghost);
  e.dataTransfer.setDragImage(ghost, 0, 0);
  setTimeout(() => ghost.remove(), 0);
}

function filterGuests(val) {
  renderGuestList(val);
}

// ---- FLOOR RENDER ----
let selectedTableId = null;
let editingSeats = false;

function renderFloor() {
  const inner = document.getElementById('floor-inner');
  const hint = document.getElementById('canvas-hint');

  // Remove old table elements
  inner.querySelectorAll('.table-on-floor').forEach(el => el.remove());
  hint.style.display = state.tables.length === 0 ? 'block' : 'none';

  if (selectedTableId && !getTableById(selectedTableId)) closeTablePanel();
  state.tables.forEach(table => renderTable(table));
  renderTablePanel();
}

function renderTable(table) {
  const inner = document.getElementById('floor-inner');
  const { L, seats, adds } = getSeatGeometry(table);
  const isSelected = table.id === selectedTableId;
  const isEditing = isSelected && editingSeats;

  const wrap = document.createElement('div');
  wrap.className = 'table-on-floor' + (isSelected ? ' selected' : '') + (isEditing ? ' editing' : '');
  wrap.dataset.tableId = table.id;
  wrap.style.left = table.x + 'px';
  wrap.style.top = table.y + 'px';
  wrap.style.width = L.w + 'px';
  wrap.style.height = L.h + 'px';

  // Body
  const body = document.createElement('div');
  body.className = 'table-body' + (isSided(table.shape) ? ' ' + table.shape : '');
  body.style.position = 'absolute';
  body.style.width = L.bodyW + 'px';
  body.style.height = L.bodyH + 'px';
  body.style.left = L.bodyX + 'px';
  body.style.top = L.bodyY + 'px';
  body.innerHTML = `
    <div class="table-name-label">${table.name}</div>
    <div class="table-count-label">${getTableSeatedCount(table.id)}/${table.seats}</div>
  `;

  // Drop onto table body (assigns to first open seat)
  body.addEventListener('dragover', e => {
    if (draggedGuestId) { e.preventDefault(); wrap.classList.add('drag-over'); }
  });
  body.addEventListener('dragleave', () => wrap.classList.remove('drag-over'));
  body.addEventListener('drop', e => {
    e.preventDefault();
    wrap.classList.remove('drag-over');
    if (!draggedGuestId) return;
    assignToFirstSeat(table.id, draggedGuestId);
  });

  wrap.appendChild(body);

  // Seats
  seats.forEach((p, i) => {
    wrap.appendChild(makeSeatNode(table.id, i, p.x, p.y));
    if (isEditing) {
      const rm = document.createElement('button');
      rm.className = 'seat-remove';
      rm.style.left = (p.x + 10) + 'px';
      rm.style.top = (p.y - 10) + 'px';
      rm.title = 'Remove this seat';
      rm.setAttribute('aria-label', 'Remove seat ' + (i + 1));
      rm.textContent = '×';
      rm.addEventListener('click', e => { e.stopPropagation(); removeSeat(table.id, i); });
      wrap.appendChild(rm);
    }
  });

  // "+" handles: add a seat exactly there
  if (isEditing) {
    adds.forEach(a => {
      const add = document.createElement('button');
      add.className = 'seat-add';
      add.style.left = a.x + 'px';
      add.style.top = a.y + 'px';
      add.title = 'Add a seat here';
      add.setAttribute('aria-label', 'Add a seat here');
      add.textContent = '+';
      add.addEventListener('click', e => { e.stopPropagation(); insertSeat(table.id, a.index, a.side); });
      wrap.appendChild(add);
    });
  }

  // Controls
  const ctrls = document.createElement('div');
  ctrls.className = 'table-controls';
  ctrls.innerHTML = `
    <button class="table-ctrl-btn ctrl-delete" title="Delete table" onclick="deleteTable('${table.id}')">✕</button>
  `;
  wrap.appendChild(ctrls);

  // Drag table to move; click (no drag) to open its panel
  makeTableDraggable(wrap, table);

  inner.appendChild(wrap);
}

function makeSeatNode(tableId, seatIndex, x, y) {
  const node = document.createElement('div');
  node.className = 'table-seat-node';
  node.style.left = x + 'px';
  node.style.top = y + 'px';

  const key = tableId + '_' + seatIndex;
  const guestId = state.seats[key];
  const guest = guestId ? state.guests.find(g => g.id === guestId) : null;

  if (guest) {
    node.classList.add('occupied', sideClass(guest));
    if (sideFocus !== null && (guest.side || '') !== sideFocus) node.classList.add('dimmed');
    node.textContent = getGuestInitials(guest);
    node.title = guestSummary(guest);
  } else {
    node.textContent = '';
    node.title = 'Empty seat — click to assign';
    if (sideFocus !== null) node.classList.add('dimmed');
  }

  // Only empty seats accept a dropped guest
  node.addEventListener('dragover', e => {
    if (draggedGuestId && !guest) { e.preventDefault(); node.classList.add('drop-target'); }
  });
  node.addEventListener('dragleave', () => node.classList.remove('drop-target'));
  node.addEventListener('drop', e => {
    e.preventDefault();
    node.classList.remove('drop-target');
    if (!draggedGuestId) return;
    assignGuestToSeat(tableId, seatIndex, draggedGuestId);
  });
  node.addEventListener('click', () => openSeatModal(tableId, seatIndex));

  return node;
}

function makeTableDraggable(wrap, table) {
  let start = null;

  wrap.addEventListener('pointerdown', e => {
    // Space-drag / middle-click fall through to the canvas so they pan instead
    if (e.button !== 0 || spaceHeld) return;
    if (e.target.closest('.table-ctrl-btn, .table-seat-node, .seat-add, .seat-remove')) return;
    e.preventDefault();
    e.stopPropagation();
    wrap.setPointerCapture(e.pointerId);
    start = { px: e.clientX, py: e.clientY, x: table.x, y: table.y, moved: false };
    wrap.classList.add('moving');
  });

  wrap.addEventListener('pointermove', e => {
    if (!start) return;
    const dx = e.clientX - start.px, dy = e.clientY - start.py;
    if (!start.moved && Math.hypot(dx, dy) < 4) return;
    start.moved = true;
    // Screen pixels → world units, so the table tracks the cursor at any zoom
    const z = state.view.zoom;
    table.x = start.x + dx / z;
    table.y = start.y + dy / z;
    wrap.style.left = table.x + 'px';
    wrap.style.top = table.y + 'px';
    if (table.id === selectedTableId) positionTablePanel();
  });

  const end = e => {
    if (!start) return;
    const wasClick = !start.moved && e.type === 'pointerup';
    start = null;
    wrap.classList.remove('moving');
    if (wasClick) selectTable(table.id);
    else saveState();
  };
  wrap.addEventListener('pointerup', end);
  wrap.addEventListener('pointercancel', end);
}

// ---- TABLE PANEL (click a table) ----
function selectTable(tableId) {
  if (selectedTableId !== tableId) editingSeats = false;
  selectedTableId = tableId;
  renderFloor();
}

function closeTablePanel() {
  if (!selectedTableId) return;
  selectedTableId = null;
  editingSeats = false;
  document.querySelectorAll('.table-on-floor.selected').forEach(el => el.classList.remove('selected', 'editing'));
  // re-render to drop the edit handles
  if (document.getElementById('floor-inner')) renderFloor();
}

function toggleEditSeats() {
  editingSeats = !editingSeats;
  renderFloor();
}

function renameTable(name) {
  const table = getTableById(selectedTableId);
  name = name.trim();
  if (!table || !name) { renderTablePanel(); return; }
  table.name = name;
  saveState();
  renderFloor();
  renderTableList();
}

function renderTablePanel() {
  const panel = document.getElementById('table-panel');
  const table = selectedTableId && getTableById(selectedTableId);
  if (!table) { panel.hidden = true; return; }
  panel.hidden = false;
  const seated = getTableSeatedCount(table.id);
  document.getElementById('tp-icon').innerHTML = shapeIcon(table.shape, 22);
  const nameInput = document.getElementById('tp-name');
  if (document.activeElement !== nameInput) nameInput.value = table.name;
  document.getElementById('tp-sub').textContent = `${shapeLabel(table.shape)} · ${seated}/${table.seats} seated`;
  document.getElementById('tp-seats').textContent = table.seats;
  const edit = document.getElementById('tp-edit');
  edit.classList.toggle('active', editingSeats);
  edit.setAttribute('aria-pressed', editingSeats);
  edit.textContent = editingSeats ? '✓ Done editing seats' : '✎ Edit seats';
  document.getElementById('tp-hint').hidden = !editingSeats;
  const clear = document.getElementById('tp-clear');
  clear.disabled = seated === 0;
  clear.textContent = seated ? `Clear all guests (${seated})` : 'Clear all guests';
  positionTablePanel();
}

// Keep the panel beside its table in screen space as you pan/zoom/drag
function positionTablePanel() {
  const panel = document.getElementById('table-panel');
  const table = selectedTableId && getTableById(selectedTableId);
  if (!panel || panel.hidden || !table) return;
  const canvas = document.getElementById('floor-canvas');
  const W = canvas.clientWidth, H = canvas.clientHeight;
  const pw = panel.offsetWidth, ph = panel.offsetHeight;
  const { w } = getTableLayout(table);
  const v = state.view, gap = 34 * v.zoom + 12; // clear the seats and "+" handles
  let x = v.x + (table.x + w) * v.zoom + gap;
  if (x + pw > W - 8) x = v.x + table.x * v.zoom - pw - gap;
  let y = v.y + table.y * v.zoom;
  x = Math.max(8, Math.min(W - pw - 8, x));
  y = Math.max(8, Math.min(H - ph - 8, y));
  panel.style.left = x + 'px';
  panel.style.top = y + 'px';
}

function assignToFirstSeat(tableId, guestId) {
  const table = getTableById(tableId);
  if (!table) return;
  // Remove from current seat if already seated
  unseatGuest(guestId);
  for (let i = 0; i < table.seats; i++) {
    const key = tableId + '_' + i;
    if (!state.seats[key]) {
      state.seats[key] = guestId;
      showToast('Guest seated at ' + table.name);
      saveState();
      renderAll();
      return;
    }
  }
  showToast('No empty seats at ' + table.name + '!');
}

function assignGuestToSeat(tableId, seatIndex, guestId) {
  const key = tableId + '_' + seatIndex;
  if (state.seats[key]) {
    showToast('Seat already taken!');
    return;
  }
  unseatGuest(guestId);
  state.seats[key] = guestId;
  saveState();
  renderAll();
  showToast('Seated!');
}

function unseatGuest(guestId) {
  for (const key of Object.keys(state.seats)) {
    if (state.seats[key] === guestId) {
      delete state.seats[key];
    }
  }
}

function deleteTable(tableId) {
  if (!confirm('Remove this table? Guests seated here will be returned to the guest list.')) return;
  for (const key of Object.keys(state.seats)) {
    if (key.startsWith(tableId + '_')) delete state.seats[key];
  }
  state.tables = state.tables.filter(t => t.id !== tableId);
  if (selectedTableId === tableId) { selectedTableId = null; editingSeats = false; }
  saveState();
  renderAll();
  showToast('Table removed.');
}

// Per-table mix of sides, as stacked bar segments + a readable summary
function tableSideBreakdown(table) {
  const counts = {};
  getTableGuests(table.id).forEach(g => counts[g.side || ''] = (counts[g.side || ''] || 0) + 1);
  const shown = SIDES.filter(s => counts[s.id]);
  const bars = shown.map(s =>
    `<div class="tli-fill side-${s.cls}" style="width:${(counts[s.id] / table.seats) * 100}%"></div>`).join('');
  const text = shown.map(s => `${counts[s.id]} ${sideShort(s.id)}`).join(' · ') || 'Empty';
  return { bars, text };
}

// ---- TABLE LIST ----
function renderTableList() {
  const list = document.getElementById('table-list');
  document.getElementById('table-count-label').textContent = state.tables.length + ' tables';
  list.innerHTML = '';

  state.tables.forEach(table => {
    const seated = getTableSeatedCount(table.id);
    const mix = tableSideBreakdown(table);
    const div = document.createElement('div');
    div.className = 'table-list-item';
    div.innerHTML = `
      <div class="tli-name"><span class="tli-icon">${shapeIcon(table.shape, 18)}</span>${table.name}</div>
      <div class="tli-info">${seated}/${table.seats} seats · ${shapeLabel(table.shape)}</div>
      <div class="tli-bar" title="${mix.text}">${mix.bars}</div>
    `;
    div.addEventListener('click', () => scrollToTable(table.id));
    list.appendChild(div);
  });
}

function scrollToTable(tableId) {
  const table = getTableById(tableId);
  if (!table) return;
  const canvas = document.getElementById('floor-canvas');
  const { w, h } = getTableLayout(table);
  const z = state.view.zoom;
  animateViewTo({
    x: canvas.clientWidth / 2 - (table.x + w / 2) * z,
    y: canvas.clientHeight / 2 - (table.y + h / 2) * z,
    zoom: z,
  });
  const el = document.querySelector(`[data-table-id="${tableId}"]`);
  if (el) {
    el.classList.remove('flash');
    void el.offsetWidth; // restart animation
    el.classList.add('flash');
  }
}

// ============================================
//   CANVAS — free-roam pan / zoom / page style
// ============================================
const GRID_SIZE = 28;
const MIN_ZOOM = 0.2, MAX_ZOOM = 3;
let spaceHeld = false;
let viewSaveTimer = null;
let viewAnim = null;

const clampZoom = z => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

function applyView() {
  const { x, y, zoom, bg } = state.view;
  document.getElementById('floor-inner').style.transform =
    `translate(${x}px, ${y}px) scale(${zoom})`;

  // Background pattern moves & scales with the world (keep it from getting too dense)
  const canvas = document.getElementById('floor-canvas');
  let g = GRID_SIZE * zoom;
  while (g < 14) g *= 2;
  canvas.style.setProperty('--grid-size', g + 'px');
  canvas.style.setProperty('--grid-x', x + 'px');
  canvas.style.setProperty('--grid-y', y + 'px');
  canvas.dataset.bg = bg;

  document.getElementById('zoom-label').textContent = Math.round(zoom * 100) + '%';
  positionTablePanel();
  document.querySelectorAll('.bg-opt').forEach(b => {
    const on = b.dataset.bg === bg;
    b.classList.toggle('active', on);
    b.setAttribute('aria-checked', on);
  });
}

function saveViewSoon() {
  clearTimeout(viewSaveTimer);
  viewSaveTimer = setTimeout(saveState, 300);
}

function stopViewAnim() {
  if (viewAnim) cancelAnimationFrame(viewAnim);
  viewAnim = null;
}

function panBy(dx, dy) {
  state.view.x += dx;
  state.view.y += dy;
  applyView();
  saveViewSoon();
}

// Zoom keeping the point under (clientX, clientY) fixed — like Figma
function zoomAt(clientX, clientY, newZoom) {
  const rect = document.getElementById('floor-canvas').getBoundingClientRect();
  const px = clientX - rect.left, py = clientY - rect.top;
  const v = state.view;
  newZoom = clampZoom(newZoom);
  const wx = (px - v.x) / v.zoom, wy = (py - v.y) / v.zoom;
  v.zoom = newZoom;
  v.x = px - wx * newZoom;
  v.y = py - wy * newZoom;
  applyView();
  saveViewSoon();
}

function zoomBy(factor) {
  stopViewAnim();
  const rect = document.getElementById('floor-canvas').getBoundingClientRect();
  zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, state.view.zoom * factor);
}

function resetZoom() {
  zoomBy(1 / state.view.zoom);
}

function setCanvasBg(bg) {
  state.view.bg = bg;
  applyView();
  saveState();
}

function viewportCenterWorld() {
  const canvas = document.getElementById('floor-canvas');
  const v = state.view || DEFAULT_VIEW;
  if (!canvas) return { x: 400, y: 300 };
  return {
    x: (canvas.clientWidth / 2 - v.x) / v.zoom,
    y: (canvas.clientHeight / 2 - v.y) / v.zoom,
  };
}

function animateViewTo(target, duration = 320) {
  stopViewAnim();
  const from = { x: state.view.x, y: state.view.y, zoom: state.view.zoom };
  const t0 = performance.now();
  const ease = t => 1 - Math.pow(1 - t, 3);
  const step = now => {
    const t = Math.min(1, (now - t0) / duration), k = ease(t);
    state.view.x = from.x + (target.x - from.x) * k;
    state.view.y = from.y + (target.y - from.y) * k;
    state.view.zoom = from.zoom + (target.zoom - from.zoom) * k;
    applyView();
    if (t < 1) viewAnim = requestAnimationFrame(step);
    else { viewAnim = null; saveState(); }
  };
  viewAnim = requestAnimationFrame(step);
}

function fitToTables() {
  const canvas = document.getElementById('floor-canvas');
  const W = canvas.clientWidth, H = canvas.clientHeight;
  if (!state.tables.length) { animateViewTo({ x: 0, y: 0, zoom: 1 }); return; }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  state.tables.forEach(t => {
    const { w, h } = getTableLayout(t);
    minX = Math.min(minX, t.x); minY = Math.min(minY, t.y);
    maxX = Math.max(maxX, t.x + w); maxY = Math.max(maxY, t.y + h);
  });
  const pad = 60;
  const bw = maxX - minX, bh = maxY - minY;
  const zoom = clampZoom(Math.min((W - pad * 2) / bw, (H - pad * 2) / bh, 1.5));
  animateViewTo({
    x: W / 2 - (minX + bw / 2) * zoom,
    y: H / 2 - (minY + bh / 2) * zoom,
    zoom,
  });
}

function isTypingTarget(el) {
  return el && el.closest && el.closest('input, textarea, select, [contenteditable="true"]');
}

function initCanvas() {
  const canvas = document.getElementById('floor-canvas');

  // --- Click-hold-drag to pan (mouse, pen, touch); two fingers to pinch-zoom ---
  const pointers = new Map();
  let panTravel = 0;
  const mid = pts => ({
    x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
    y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
  });
  const dist = pts => pts.length < 2 ? 0 : Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);

  canvas.addEventListener('pointerdown', e => {
    if (e.target.closest('.canvas-toolbar, .table-panel, .floor-legend')) return;
    const onTable = e.target.closest('.table-on-floor');
    const wantPan = e.button === 1 || (e.button === 0 && (spaceHeld || !onTable));
    if (!wantPan) return;
    e.preventDefault();
    stopViewAnim();
    if (pointers.size === 0) panTravel = 0;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.classList.add('panning');
  });

  canvas.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    const prev = [...pointers.values()];
    const prevMid = mid(prev), prevDist = dist(prev);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const cur = [...pointers.values()];
    const m = mid(cur);
    if (cur.length >= 2 && prevDist > 0) {
      zoomAt(m.x, m.y, state.view.zoom * dist(cur) / prevDist);
    }
    panTravel += Math.hypot(m.x - prevMid.x, m.y - prevMid.y);
    panBy(m.x - prevMid.x, m.y - prevMid.y);
  });

  const endPointer = e => {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size === 0) {
      canvas.classList.remove('panning');
      // a plain click on empty floor (no drag) deselects the table
      if (e.type === 'pointerup' && panTravel < 4 && !spaceHeld) closeTablePanel();
    }
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  // --- Trackpad: two-finger scroll pans, pinch (ctrl+wheel) zooms; ⌘/Ctrl+wheel zooms ---
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    stopViewAnim();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1;
    let dx = e.deltaX * unit, dy = e.deltaY * unit;
    if (e.ctrlKey || e.metaKey) {
      const d = Math.max(-40, Math.min(40, dy));
      zoomAt(e.clientX, e.clientY, state.view.zoom * Math.exp(-d * 0.01));
    } else {
      if (e.shiftKey && !dx) { dx = dy; dy = 0; }
      panBy(-dx, -dy);
    }
  }, { passive: false });

  // Safari trackpad pinch
  let gestureZoom = 1;
  canvas.addEventListener('gesturestart', e => { e.preventDefault(); gestureZoom = state.view.zoom; });
  canvas.addEventListener('gesturechange', e => {
    e.preventDefault();
    zoomAt(e.clientX, e.clientY, gestureZoom * e.scale);
  });

  // --- Keyboard: hold Space to pan over anything, ⌘+/⌘−/⌘0 zoom, Shift+1 fit ---
  document.addEventListener('keydown', e => {
    if (isTypingTarget(e.target) || document.querySelector('.modal-overlay.open')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (!spaceHeld) { spaceHeld = true; canvas.classList.add('space-pan'); }
      return;
    }
    const mod = e.metaKey || e.ctrlKey;
    if (mod && (e.key === '=' || e.key === '+')) { e.preventDefault(); zoomBy(1.2); }
    else if (mod && e.key === '-') { e.preventDefault(); zoomBy(1 / 1.2); }
    else if (mod && e.key === '0') { e.preventDefault(); resetZoom(); }
    else if (e.shiftKey && e.code === 'Digit1') { e.preventDefault(); fitToTables(); }
  });
  const releaseSpace = () => { spaceHeld = false; canvas.classList.remove('space-pan'); };
  document.addEventListener('keyup', e => { if (e.code === 'Space') releaseSpace(); });
  window.addEventListener('blur', releaseSpace);
}

// ---- STATS ----
function updateStats() {
  const totalGuests = state.guests.length;
  const seated = state.guests.filter(g => isGuestSeated(g.id)).length;
  const unseated = totalGuests - seated;
  const capacity = state.tables.reduce((s, t) => s + t.seats, 0);
  document.getElementById('stat-seated').textContent = seated + ' seated';
  document.getElementById('stat-unseated').textContent = unseated + ' unseated';
  document.getElementById('stat-tables').textContent = state.tables.length + ' tables';
  document.getElementById('stat-capacity').textContent = capacity + ' total capacity';
}

// ---- AUTO-SEAT ----
function autoSeat() {
  const unseatedGuests = state.guests.filter(g => !isGuestSeated(g.id));
  if (unseatedGuests.length === 0) { showToast('All guests are already seated!'); return; }

  // Group by group name, then side
  const groups = {};
  unseatedGuests.forEach(g => {
    const key = g.group || g.side || 'ungrouped';
    if (!groups[key]) groups[key] = [];
    groups[key].push(g);
  });

  let assigned = 0;
  for (const table of state.tables) {
    for (let i = 0; i < table.seats; i++) {
      const key = table.id + '_' + i;
      if (!state.seats[key]) {
        // Find next group that fits
        for (const groupKey of Object.keys(groups)) {
          if (groups[groupKey].length > 0) {
            const guest = groups[groupKey].shift();
            state.seats[key] = guest.id;
            assigned++;
            if (groups[groupKey].length === 0) delete groups[groupKey];
            break;
          }
        }
      }
    }
  }

  saveState();
  renderAll();
  showToast(assigned + ' guest' + (assigned !== 1 ? 's' : '') + ' auto-seated!');
}

// ---- COUPLE SETTINGS ----
let coupleDraft = null;
const cleanText = v => String(v || '').replace(/[<>"]/g, '').trim().slice(0, 40);

function openCoupleModal() {
  coupleDraft = JSON.parse(JSON.stringify(state.couple));
  renderCoupleModal();
  openModal('modal-couple');
}

function updatePartner(k, field, value, rerender = true) {
  coupleDraft[k][field] = field === 'color' ? value : cleanText(value);
  if (rerender) renderCoupleModal();
  else renderCouplePreview();
}

function renderCoupleModal() {
  ['a', 'b'].forEach((k, i) => {
    const p = coupleDraft[k], otherColor = coupleDraft[k === 'a' ? 'b' : 'a'].color;
    const el = document.getElementById('partner-' + k);
    el.innerHTML = `
      <div class="partner-head">Partner ${i + 1}</div>
      <label for="p-${k}-name">Name</label>
      <input type="text" id="p-${k}-name" value="${p.name}" placeholder="${i ? 'e.g. Sam' : 'e.g. Alex'}"
             oninput="updatePartner('${k}','name',this.value,false)" />
      <label for="p-${k}-title">Title <span class="label-soft">(optional)</span></label>
      <input type="text" id="p-${k}-title" value="${p.title}" placeholder="Partner"
             oninput="updatePartner('${k}','title',this.value,false)" />
      <div class="title-suggest">${TITLE_SUGGESTIONS.map(t =>
        `<button type="button" class="choice-chip mini${p.title.toLowerCase() === t.toLowerCase() ? ' selected' : ''}"
          onclick="updatePartner('${k}','title','${t}')">${t}</button>`).join('')}</div>
      <label>Colour</label>
      <div class="swatch-row">${Object.entries(PARTNER_COLORS).map(([id, c]) => {
        const taken = id === otherColor;
        return `<button type="button" class="swatch${p.color === id ? ' selected' : ''}" style="--sw:${c.side};--sw-edge:${c.edge}"
          ${taken ? 'disabled' : ''} title="${c.label}${taken ? ' — used by the other partner' : ''}"
          aria-label="${c.label}" onclick="updatePartner('${k}','color','${id}')"></button>`;
      }).join('')}</div>`;
  });
  renderCouplePreview();
}

function renderCouplePreview() {
  const c = coupleDraft;
  const el = document.getElementById('couple-preview');
  ['a', 'b'].forEach(k => {
    const col = PARTNER_COLORS[c[k].color];
    el.style.setProperty(`--p${k}`, col.side);
    el.style.setProperty(`--p${k}-edge`, col.edge);
  });
  const cvd = colorBlindCheck(c.a.color, c.b.color);
  // group e.g. "red–green (deuteranopia)" + "red–green (protanopia)" → "red–green"
  const kinds = [...new Set(cvd.map(n => n.split(' ')[0]))];
  const note = cvd.length
    ? `<div class="cvd-note">These two colours can look alike to people with ${kinds.join(' or ')} colour blindness. Seat shapes still tell the sides apart, but a more distinct pair is easier for everyone. <button type="button" onclick="suggestSafeColor()">Suggest a safer colour</button></div>`
    : `<div class="cvd-note ok">✓ These colours stay distinct for the common types of colour blindness.</div>`;
  el.innerHTML = `
    <span class="prev-label">Guest sides will read:</span>
    <span class="prev-item"><span class="prev-dot side-a"></span>${sideLabel('A', c)}</span>
    <span class="prev-item"><span class="prev-dot side-b"></span>${sideLabel('B', c)}</span>
    <span class="prev-item"><span class="prev-dot side-both"></span>Both sides</span>
    ${note}`;
}

// ---- Colour-blind check: simulate deuteranopia / protanopia / tritanopia
// (Machado et al. 2009 matrices) and compare the two partner colours in CIELAB.
const CVD_TYPES = {
  'red–green (deuteranopia)': [[0.367322,0.860646,-0.227968],[0.280085,0.672501,0.047413],[-0.011820,0.042940,0.968881]],
  'red–green (protanopia)':   [[0.152286,1.052583,-0.204868],[0.114503,0.786281,0.099216],[-0.003882,-0.048116,1.051998]],
  'blue–yellow (tritanopia)': [[1.255528,-0.076749,-0.178779],[-0.078411,0.930809,0.147602],[0.004733,0.691367,0.303900]],
};
function hexToLinear(hex) {
  return [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
}
function linearToLab([r, g, b]) {
  const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
function cvdDistance(hexA, hexB, m) {
  const sim = c => m.map(row => Math.min(1, Math.max(0, row[0] * c[0] + row[1] * c[1] + row[2] * c[2])));
  const a = linearToLab(sim(hexToLinear(hexA))), b = linearToLab(sim(hexToLinear(hexB)));
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
// Returns the list of CVD types under which the two colours become hard to tell apart
function colorBlindCheck(idA, idB) {
  const A = PARTNER_COLORS[idA].side, B = PARTNER_COLORS[idB].side;
  return Object.entries(CVD_TYPES).filter(([, m]) => cvdDistance(A, B, m) < 15).map(([name]) => name);
}
// Keep partner 1's colour; pick the option for partner 2 that stays most distinct
function suggestSafeColor() {
  const a = coupleDraft.a.color;
  let best = null, bestScore = -1;
  Object.keys(PARTNER_COLORS).forEach(id => {
    if (id === a) return;
    const score = Math.min(...Object.values(CVD_TYPES).map(m => cvdDistance(PARTNER_COLORS[a].side, PARTNER_COLORS[id].side, m)));
    if (score > bestScore) { bestScore = score; best = id; }
  });
  coupleDraft.b.color = best;
  renderCoupleModal();
}

function saveCouple() {
  ['a', 'b'].forEach(k => {
    coupleDraft[k].name = cleanText(coupleDraft[k].name);
    coupleDraft[k].title = cleanText(coupleDraft[k].title);
  });
  state.couple = { ...coupleDraft, configured: true };
  saveState();
  applyCoupleColors();
  closeModal('modal-couple');
  renderAll();
  showToast('Saved — sides now read "' + sideLabel('A') + '" and "' + sideLabel('B') + '".');
}

function dismissCoupleNudge() {
  state.couple.configured = true;
  saveState();
  renderAll();
}

// ---- MODALS ----
let editingGuestId = null;
let selectedSide = '';
let selectedRelation = '';

function renderGuestChoiceChips() {
  document.getElementById('g-side-opts').innerHTML = SIDES.map(sd =>
    `<button type="button" class="choice-chip side-${sd.cls}${selectedSide === sd.id ? ' selected' : ''}"
      onclick="selectedSide='${sd.id}';renderGuestChoiceChips()"><span class="side-swatch"></span>${sd.id === 'A' || sd.id === 'B' ? sideLabel(sd.id) : sd.id === 'Both' ? 'Both sides' : 'Not set'}</button>`).join('');
  document.getElementById('g-rel-opts').innerHTML = ['', ...RELATIONS].map(r =>
    `<button type="button" class="choice-chip${selectedRelation === r ? ' selected' : ''}"
      onclick="selectedRelation='${r}';renderGuestChoiceChips()">${r || 'Not set'}</button>`).join('');
}

function fillGuestModal(g) {
  selectedDiets = [...(g ? g.dietary : [])];
  document.querySelectorAll('.diet-opt').forEach(b => {
    b.classList.toggle('selected', selectedDiets.includes(b.dataset.diet));
  });
  document.getElementById('g-first').value = g ? g.first : '';
  document.getElementById('g-last').value = g ? g.last : '';
  document.getElementById('g-group').value = g ? g.group : '';
  document.getElementById('g-notes').value = g ? g.notes : '';
  // New guests default to the side you're currently focused on
  selectedSide = g ? (g.side || '') : (sideFocus || '');
  selectedRelation = g ? (g.relation || '') : '';
  renderGuestChoiceChips();
  document.getElementById('guest-modal-title').textContent = g ? 'Edit Guest' : 'Add Guest';
  document.getElementById('guest-modal-sub').textContent = g ? "Update this guest's details." : 'Add a guest to your seating plan.';
  document.getElementById('guest-save-btn').textContent = g ? 'Save' : 'Add Guest';
  document.getElementById('guest-delete-btn').style.display = g ? '' : 'none';
}

function openAddGuestModal() {
  editingGuestId = null;
  fillGuestModal(null);
  openModal('modal-guest');
}

function openEditGuestModal(guestId) {
  const g = state.guests.find(x => x.id === guestId);
  if (!g) return;
  editingGuestId = guestId;
  fillGuestModal(g);
  openModal('modal-guest');
}

function saveGuest() {
  const first = document.getElementById('g-first').value.trim();
  if (!first) { showToast('Please enter a first name.'); return; }
  const data = {
    first,
    last: document.getElementById('g-last').value.trim(),
    group: document.getElementById('g-group').value.trim(),
    side: selectedSide,
    relation: selectedRelation,
    dietary: [...selectedDiets],
    notes: document.getElementById('g-notes').value.trim(),
  };
  const existing = editingGuestId && state.guests.find(g => g.id === editingGuestId);
  if (existing) {
    Object.assign(existing, data);
    saveState();
  } else {
    addGuest(data);
  }
  closeModal('modal-guest');
  renderAll();
  showToast(existing ? 'Guest updated.' : 'Guest added!');
}

function deleteGuest() {
  const g = editingGuestId && state.guests.find(x => x.id === editingGuestId);
  if (!g) return;
  if (!confirm(`Remove ${getGuestName(g)} from the guest list?`)) return;
  unseatGuest(g.id);
  state.guests = state.guests.filter(x => x.id !== g.id);
  saveState();
  closeModal('modal-guest');
  renderAll();
  showToast(getGuestName(g) + ' removed.');
}

function toggleDiet(btn, label) {
  const idx = selectedDiets.indexOf(label);
  if (idx === -1) { selectedDiets.push(label); btn.classList.add('selected'); }
  else { selectedDiets.splice(idx, 1); btn.classList.remove('selected'); }
}

function openAddTableModal() {
  document.getElementById('t-name').value = 'Table ' + (state.tables.length + 1);
  document.getElementById('t-seats').value = 8;
  selectShape('round');
  openModal('modal-table');
}

function selectShape(shape) {
  selectedShape = shape;
  document.getElementById('shape-picker').innerHTML = TABLE_SHAPES.map(s => {
    const on = s.id === selectedShape;
    return `<button type="button" class="shape-opt${on ? ' selected' : ''}" role="radio" aria-checked="${on}"
      onclick="selectShape('${s.id}')">${shapeIcon(s.id, 44)}<span>${s.label}</span></button>`;
  }).join('');
}

function saveTable() {
  const name = document.getElementById('t-name').value.trim();
  if (!name) { showToast('Please enter a table name.'); return; }
  addTable({
    name,
    shape: selectedShape,
    seats: document.getElementById('t-seats').value,
  });
  closeModal('modal-table');
  renderAll();
  showToast('Table added!');
}

function openSeatModal(tableId, seatIndex) {
  const table = getTableById(tableId);
  const key = tableId + '_' + seatIndex;
  const occupantId = state.seats[key];

  currentSeatContext = { tableId, seatIndex };

  document.getElementById('seat-modal-title').textContent = table.name + ' — Seat ' + (seatIndex + 1);
  document.getElementById('seat-modal-sub').textContent = occupantId
    ? 'Currently: ' + getGuestName(state.guests.find(g => g.id === occupantId))
    : 'Empty seat — assign a guest.';

  const sel = document.getElementById('seat-guest-select');
  sel.innerHTML = '<option value="">— Select guest —</option>';
  state.guests
    .filter(g => !isGuestSeated(g.id) || g.id === occupantId)
    .forEach(g => {
      const opt = document.createElement('option');
      opt.value = g.id;
      opt.textContent = getGuestName(g) + (g.dietary.length ? ' (' + g.dietary.join(', ') + ')' : '');
      if (g.id === occupantId) opt.selected = true;
      sel.appendChild(opt);
    });

  document.getElementById('seat-clear-btn').style.display = occupantId ? 'inline-block' : 'none';
  openModal('modal-seat');
}

function assignSeat() {
  if (!currentSeatContext) return;
  const guestId = document.getElementById('seat-guest-select').value;
  if (!guestId) { closeModal('modal-seat'); return; }
  const { tableId, seatIndex } = currentSeatContext;
  const key = tableId + '_' + seatIndex;
  unseatGuest(guestId);
  if (state.seats[key]) unseatGuest(state.seats[key]);
  state.seats[key] = guestId;
  saveState();
  renderAll();
  closeModal('modal-seat');
  showToast('Seat assigned!');
}

function clearSeat() {
  if (!currentSeatContext) return;
  const { tableId, seatIndex } = currentSeatContext;
  const key = tableId + '_' + seatIndex;
  delete state.seats[key];
  saveState();
  renderAll();
  closeModal('modal-seat');
  showToast('Seat cleared.');
}

function openShareModal() {
  document.getElementById('share-link').value = window.location.href;
  openModal('modal-share');
}

function copyShareLink() {
  const input = document.getElementById('share-link');
  input.select();
  document.execCommand('copy');
  showToast('Link copied!');
}

function openImportModal() { openModal('modal-import'); }

function importCSV() {
  const raw = document.getElementById('import-csv').value.trim();
  if (!raw) { showToast('No CSV data to import.'); return; }
  const lines = raw.split('\n').filter(l => l.trim());
  const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
  let count = 0;
  for (let i = 1; i < lines.length; i++) {
    const vals = lines[i].split(',').map(v => v.trim());
    const row = {};
    headers.forEach((h, idx) => row[h] = vals[idx] || '');
    const first = row['first name'] || row['firstname'] || row['first'] || row['name'] || '';
    if (!first) continue;
    addGuest({
      first,
      last: row['last name'] || row['lastname'] || row['last'] || '',
      group: row['group'] || row['family'] || '',
      side: row['side'] || '',
      relation: row['relation'] || row['relationship'] || '',
      dietary: row['dietary'] ? [row['dietary']] : [],
      notes: row['notes'] || '',
    }, false);
    count++;
  }
  saveState();
  renderAll();
  closeModal('modal-import');
  showToast(count + ' guests imported!');
}

function loadCSVFile(input) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => { document.getElementById('import-csv').value = e.target.result; };
  reader.readAsText(file);
}

function printChart() {
  window.print();
}

// ---- MODAL HELPERS ----
function openModal(id) {
  document.getElementById(id).classList.add('open');
}
function closeModal(id) {
  document.getElementById(id).classList.remove('open');
}
document.addEventListener('click', e => {
  if (e.target.classList.contains('modal-overlay')) {
    e.target.classList.remove('open');
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    const open = document.querySelectorAll('.modal-overlay.open');
    if (open.length) open.forEach(m => m.classList.remove('open'));
    else if (editingSeats) toggleEditSeats();
    else closeTablePanel();
  }
});

// ---- TOAST ----
let toastTimeout;
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => t.classList.remove('show'), 2800);
}

// ---- PERSIST ----
function saveState() {
  localStorage.setItem('weddingseats_v1', JSON.stringify(state));
}
function loadState() {
  const raw = localStorage.getItem('weddingseats_v1');
  if (raw) {
    try {
      const saved = JSON.parse(raw);
      state = { ...state, ...saved };
    } catch (e) { /* ignore */ }
  }
}
