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
  if (state.tables.length === 0 && state.guests.length === 0) {
    seedDemo();
  }
  initCanvas();
  renderAll();
  applyView();
});

function seedDemo() {
  const demoGuests = [
    { first: 'Sarah', last: 'Miller', group: 'Miller Family', side: 'Bride', dietary: ['Vegetarian'], notes: '' },
    { first: 'James', last: 'Robinson', group: 'Robinson Family', side: 'Groom', dietary: [], notes: '' },
    { first: 'Anna', last: 'Kim', group: 'Kim Family', side: 'Bride', dietary: ['Vegan'], notes: '' },
    { first: 'Tom', last: 'Baker', group: 'Baker Family', side: 'Groom', dietary: [], notes: '' },
    { first: 'Lisa', last: 'Park', group: 'Kim Family', side: 'Bride', dietary: ['Gluten-Free'], notes: '' },
    { first: 'David', last: 'Harper', group: 'Harper Family', side: 'Groom', dietary: [], notes: '' },
    { first: 'Emma', last: 'Wilson', group: 'Wilson Family', side: 'Bride', dietary: [], notes: '' },
    { first: 'Noah', last: 'Taylor', group: 'Taylor Family', side: 'Groom', dietary: ['Nut Allergy'], notes: '' },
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
    side: data.side || '',
    dietary: data.dietary || [],
    notes: (data.notes || '').trim(),
  };
  state.guests.push(guest);
  if (save) saveState();
  return guest;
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
function addTable(data, x, y, save = true) {
  const table = {
    id: 't' + state.nextTableId++,
    name: data.name,
    shape: data.shape,
    seats: parseInt(data.seats),
    x: x,
    y: y,
  };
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
  if (table.shape === 'square') {
    const perSide = Math.ceil(table.seats / 4);
    const s = Math.max(90, perSide * 32 + 16);
    return { w: s + 40, h: s + 40, bodyW: s, bodyH: s, bodyX: 20, bodyY: 20 };
  }
  if (table.shape === 'banquet') {
    const bw = Math.max(140, table.seats * 22), bh = 70;
    return { w: bw + 40, h: bh + 60, bodyW: bw, bodyH: bh, bodyX: 20, bodyY: 30 };
  }
  // round: grow with seat count so chairs don't overlap
  const s = Math.max(100, Math.round(2 * (table.seats * 4.5 - 18)));
  return { w: s + 40, h: s + 40, bodyW: s, bodyH: s, bodyX: 20, bodyY: 20 };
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

// ---- RENDER ALL ----
function renderAll() {
  renderGuestList();
  renderFloor();
  renderTableList();
  updateStats();
}

// ---- GUEST LIST ----
function renderGuestList(filter = '') {
  const list = document.getElementById('guest-list');
  const seated = state.guests.filter(g => isGuestSeated(g.id)).length;
  document.getElementById('guest-count-label').textContent =
    `${state.guests.length} guests · ${seated} seated`;

  const filtered = state.guests.filter(g => {
    if (!filter) return true;
    return getGuestName(g).toLowerCase().includes(filter.toLowerCase()) ||
      g.group.toLowerCase().includes(filter.toLowerCase());
  });

  list.innerHTML = '';
  if (filtered.length === 0) {
    list.innerHTML = '<div style="text-align:center;color:#aaa;font-size:0.8rem;padding:20px;">No guests yet.<br/>Add one below!</div>';
    return;
  }

  filtered.forEach(guest => {
    const seated = isGuestSeated(guest.id);
    const div = document.createElement('div');
    div.className = 'guest-item' + (seated ? ' seated' : '');
    div.draggable = !seated;
    div.dataset.guestId = guest.id;

    const tags = [];
    if (guest.dietary.length) tags.push(`<span class="guest-tag dietary">${guest.dietary[0]}</span>`);
    if (guest.side) tags.push(`<span class="guest-tag">${guest.side}</span>`);
    if (guest.group) tags.push(`<span class="guest-tag">${guest.group}</span>`);

    div.innerHTML = `
      <div class="guest-avatar" style="background:${avatarColor(guest.id)}">${getGuestInitials(guest)}</div>
      <div class="guest-info">
        <div class="guest-name">${getGuestName(guest)}${seated ? ' ✓' : ''}</div>
        ${tags.length ? `<div class="guest-tags">${tags.join('')}</div>` : ''}
      </div>
    `;

    div.addEventListener('dragstart', e => {
      draggedGuestId = guest.id;
      div.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });
    div.addEventListener('dragend', () => {
      draggedGuestId = null;
      div.classList.remove('dragging');
    });

    list.appendChild(div);
  });
}

function filterGuests(val) {
  renderGuestList(val);
}

function avatarColor(id) {
  const colors = ['#8FAFD1','#BFD8D2','#E8D9C5','#a8c5e0','#c5ddd8'];
  const idx = parseInt(id.replace('g','')) % colors.length;
  return colors[idx];
}

// ---- FLOOR RENDER ----
function renderFloor() {
  const inner = document.getElementById('floor-inner');
  const hint = document.getElementById('canvas-hint');

  // Remove old table elements
  inner.querySelectorAll('.table-on-floor').forEach(el => el.remove());
  hint.style.display = state.tables.length === 0 ? 'block' : 'none';

  state.tables.forEach(table => renderTable(table));
}

function renderTable(table) {
  const inner = document.getElementById('floor-inner');
  const L = getTableLayout(table);
  const isRound = table.shape !== 'square' && table.shape !== 'banquet';

  const wrap = document.createElement('div');
  wrap.className = 'table-on-floor';
  wrap.dataset.tableId = table.id;
  wrap.style.left = table.x + 'px';
  wrap.style.top = table.y + 'px';
  wrap.style.width = L.w + 'px';
  wrap.style.height = L.h + 'px';

  // Body
  const body = document.createElement('div');
  body.className = 'table-body' + (isRound ? '' : ' ' + table.shape);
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

  // Seat nodes
  if (isRound) {
    const size = L.bodyW;
    const ring = document.createElement('div');
    ring.className = 'table-seats-ring';
    ring.style.position = 'absolute';
    ring.style.left = L.bodyX + 'px';
    ring.style.top = L.bodyY + 'px';
    ring.style.width = size + 'px';
    ring.style.height = size + 'px';
    ring.style.pointerEvents = 'none';

    for (let i = 0; i < table.seats; i++) {
      const angle = (i / table.seats) * 2 * Math.PI - Math.PI / 2;
      const r = size / 2 + 18;
      const cx = size / 2 + r * Math.cos(angle);
      const cy = size / 2 + r * Math.sin(angle);
      ring.appendChild(makeSeatNode(table.id, i, cx, cy, true));
    }
    wrap.appendChild(ring);
  } else if (table.shape === 'square') {
    // Square: seats clockwise around all four sides (top, right, bottom, left)
    const s = L.bodyW, ox = L.bodyX, oy = L.bodyY, off = 18;
    const n = table.seats, base = Math.floor(n / 4), extra = n % 4;
    const counts = [base + (extra > 0), base + (extra > 2), base + (extra > 1), base];
    const sides = [
      t => [ox + s * t,       oy - off],
      t => [ox + s + off,     oy + s * t],
      t => [ox + s * (1 - t), oy + s + off],
      t => [ox - off,         oy + s * (1 - t)],
    ];
    let idx = 0;
    sides.forEach((pos, si) => {
      for (let k = 0; k < counts[si]; k++) {
        const [x, y] = pos((k + 0.5) / counts[si]);
        wrap.appendChild(makeSeatNode(table.id, idx++, x, y, false));
      }
    });
  } else {
    // Banquet: seats above and below
    const banquetW = L.bodyW, banquetH = L.bodyH;
    const half = Math.ceil(table.seats / 2);
    const rem = table.seats - half;
    const colW = banquetW / half;

    for (let i = 0; i < half; i++) {
      const node = makeSeatNode(table.id, i, 20 + colW * i + colW / 2, 10, false);
      wrap.appendChild(node);
    }
    for (let i = 0; i < rem; i++) {
      const colW2 = banquetW / rem;
      const node = makeSeatNode(table.id, half + i, 20 + colW2 * i + colW2 / 2, banquetH + 50, false);
      wrap.appendChild(node);
    }
  }

  // Controls
  const ctrls = document.createElement('div');
  ctrls.className = 'table-controls';
  ctrls.innerHTML = `
    <button class="table-ctrl-btn ctrl-delete" title="Delete table" onclick="deleteTable('${table.id}')">✕</button>
  `;
  wrap.appendChild(ctrls);

  // Drag table to move
  makeTableDraggable(wrap, table);

  inner.appendChild(wrap);
}

function makeSeatNode(tableId, seatIndex, x, y, absolute) {
  const node = document.createElement('div');
  node.className = 'table-seat-node';
  if (absolute) {
    node.style.left = x + 'px';
    node.style.top = y + 'px';
  } else {
    node.style.position = 'absolute';
    node.style.left = x + 'px';
    node.style.top = y + 'px';
    node.style.transform = 'translate(-50%, -50%)';
  }
  node.style.pointerEvents = 'all';

  const key = tableId + '_' + seatIndex;
  const guestId = state.seats[key];
  const guest = guestId ? state.guests.find(g => g.id === guestId) : null;

  if (guest) {
    node.classList.add('occupied');
    node.textContent = getGuestInitials(guest);
    node.title = getGuestName(guest) + (guest.dietary.length ? ' · ' + guest.dietary.join(', ') : '');
  } else {
    node.textContent = '';
    node.title = 'Empty seat — click to assign';
  }

  node.addEventListener('dragover', e => {
    if (draggedGuestId) { e.preventDefault(); node.style.background = '#8FAFD1'; }
  });
  node.addEventListener('dragleave', () => {
    if (!guest) node.style.background = '';
  });
  node.addEventListener('drop', e => {
    e.preventDefault();
    node.style.background = '';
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
    if (e.target.closest('.table-ctrl-btn') || e.target.closest('.table-seat-node')) return;
    e.preventDefault();
    e.stopPropagation();
    wrap.setPointerCapture(e.pointerId);
    start = { px: e.clientX, py: e.clientY, x: table.x, y: table.y };
    wrap.classList.add('moving');
  });

  wrap.addEventListener('pointermove', e => {
    if (!start) return;
    // Screen pixels → world units, so the table tracks the cursor at any zoom
    const z = state.view.zoom;
    table.x = start.x + (e.clientX - start.px) / z;
    table.y = start.y + (e.clientY - start.py) / z;
    wrap.style.left = table.x + 'px';
    wrap.style.top = table.y + 'px';
  });

  const end = () => {
    if (!start) return;
    start = null;
    wrap.classList.remove('moving');
    saveState();
  };
  wrap.addEventListener('pointerup', end);
  wrap.addEventListener('pointercancel', end);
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
  saveState();
  renderAll();
  showToast('Table removed.');
}

// ---- TABLE LIST ----
function renderTableList() {
  const list = document.getElementById('table-list');
  document.getElementById('table-count-label').textContent = state.tables.length + ' tables';
  list.innerHTML = '';

  state.tables.forEach(table => {
    const seated = getTableSeatedCount(table.id);
    const pct = Math.round((seated / table.seats) * 100);
    const div = document.createElement('div');
    div.className = 'table-list-item';
    div.innerHTML = `
      <div class="tli-name"><span class="tli-icon">${shapeIcon(table.shape, 18)}</span>${table.name}</div>
      <div class="tli-info">${seated}/${table.seats} seats · ${shapeLabel(table.shape)}</div>
      <div class="tli-bar"><div class="tli-fill" style="width:${pct}%"></div></div>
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
  const mid = pts => ({
    x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
    y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
  });
  const dist = pts => pts.length < 2 ? 0 : Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);

  canvas.addEventListener('pointerdown', e => {
    if (e.target.closest('.canvas-toolbar')) return;
    const onTable = e.target.closest('.table-on-floor');
    const wantPan = e.button === 1 || (e.button === 0 && (spaceHeld || !onTable));
    if (!wantPan) return;
    e.preventDefault();
    stopViewAnim();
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
    panBy(m.x - prevMid.x, m.y - prevMid.y);
  });

  const endPointer = e => {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size === 0) canvas.classList.remove('panning');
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

// ---- MODALS ----
function openAddGuestModal() {
  selectedDiets = [];
  document.querySelectorAll('.diet-opt').forEach(b => b.classList.remove('selected'));
  ['g-first','g-last','g-group','g-notes'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('g-side').value = '';
  openModal('modal-guest');
}

function saveGuest() {
  const first = document.getElementById('g-first').value.trim();
  if (!first) { showToast('Please enter a first name.'); return; }
  addGuest({
    first,
    last: document.getElementById('g-last').value,
    group: document.getElementById('g-group').value,
    side: document.getElementById('g-side').value,
    dietary: [...selectedDiets],
    notes: document.getElementById('g-notes').value,
  });
  closeModal('modal-guest');
  renderAll();
  showToast('Guest added!');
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
    document.querySelectorAll('.modal-overlay.open').forEach(m => m.classList.remove('open'));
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
