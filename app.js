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
};

let draggedGuestId = null;
let currentSeatContext = null; // { tableId, seatIndex }
let selectedDiets = [];

// ---- INIT ----
window.addEventListener('DOMContentLoaded', () => {
  loadState();
  if (state.tables.length === 0 && state.guests.length === 0) {
    seedDemo();
  }
  renderAll();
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
    x: x || 150 + Math.random() * 400,
    y: y || 150 + Math.random() * 300,
  };
  state.tables.push(table);
  if (save) saveState();
  return table;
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
  const isRound = table.shape === 'round';
  const size = isRound ? 100 : null;
  const banquetW = isRound ? null : Math.max(140, table.seats * 22);
  const banquetH = isRound ? null : 70;

  const wrap = document.createElement('div');
  wrap.className = 'table-on-floor';
  wrap.dataset.tableId = table.id;
  wrap.style.left = table.x + 'px';
  wrap.style.top = table.y + 'px';
  if (isRound) {
    wrap.style.width = (size + 40) + 'px';
    wrap.style.height = (size + 40) + 'px';
  } else {
    wrap.style.width = (banquetW + 40) + 'px';
    wrap.style.height = (banquetH + 60) + 'px';
  }

  // Body
  const body = document.createElement('div');
  body.className = 'table-body' + (isRound ? '' : ' banquet');
  body.style.position = 'absolute';
  if (isRound) {
    body.style.width = size + 'px';
    body.style.height = size + 'px';
    body.style.left = '20px';
    body.style.top = '20px';
  } else {
    body.style.width = banquetW + 'px';
    body.style.height = banquetH + 'px';
    body.style.left = '20px';
    body.style.top = '30px';
  }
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
    const ring = document.createElement('div');
    ring.className = 'table-seats-ring';
    ring.style.position = 'absolute';
    ring.style.left = '20px';
    ring.style.top = '20px';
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
  } else {
    // Banquet: seats above and below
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
  let startX, startY, origX, origY, dragging = false;

  wrap.addEventListener('mousedown', e => {
    if (e.target.closest('.table-ctrl-btn') || e.target.closest('.table-seat-node')) return;
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    origX = table.x;
    origY = table.y;
    wrap.style.zIndex = 10;
    e.preventDefault();
  });

  document.addEventListener('mousemove', e => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    table.x = Math.max(0, origX + dx);
    table.y = Math.max(0, origY + dy);
    wrap.style.left = table.x + 'px';
    wrap.style.top = table.y + 'px';
  });

  document.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    wrap.style.zIndex = '';
    saveState();
    renderTableList();
  });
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
      <div class="tli-name">${table.name}</div>
      <div class="tli-info">${seated}/${table.seats} seats · ${table.shape}</div>
      <div class="tli-bar"><div class="tli-fill" style="width:${pct}%"></div></div>
    `;
    div.addEventListener('click', () => scrollToTable(table.id));
    list.appendChild(div);
  });
}

function scrollToTable(tableId) {
  const el = document.querySelector(`[data-table-id="${tableId}"]`);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
  document.getElementById('t-shape').value = 'round';
  openModal('modal-table');
}

function saveTable() {
  const name = document.getElementById('t-name').value.trim();
  if (!name) { showToast('Please enter a table name.'); return; }
  addTable({
    name,
    shape: document.getElementById('t-shape').value,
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
