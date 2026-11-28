/* ============================================
   WEDDINGSEATS — "How it actually works" demo
   A scripted walkthrough of a miniature planner: a fake cursor adds a guest,
   drags them to a seat, auto-seats everyone, then shares & prints.
   ============================================ */
(() => {
  const demo = document.getElementById('demo');
  if (!demo) return;

  const stage = document.getElementById('demo-stage');
  const scaler = document.getElementById('demo-scaler');
  const cursor = document.getElementById('ds-cursor');
  const ripple = cursor.querySelector('.ds-ripple');
  const ghost = document.getElementById('ds-ghost');
  const toast = document.getElementById('ds-toast');
  const floor = document.getElementById('ds-floor');
  const tabs = [...demo.querySelectorAll('.demo-tab')];
  const caption = document.getElementById('demo-caption');
  const playBtn = document.getElementById('demo-play');
  const $ = sel => stage.querySelector(sel);
  const el = name => stage.querySelector(`[data-el="${name}"]`);

  const STAGE_W = 760, STAGE_H = 440;
  let scale = 1;

  // ---- demo data (the couple is "Alex & Sam") ----
  const GUESTS = {
    ew: { name: 'Emma Wilson',    i: 'EW', side: 'a' },
    jr: { name: 'James Robinson', i: 'JR', side: 'b' },
    ps: { name: 'Priya Shah',     i: 'PS', side: 'a', diet: 'Vegan' },
    jl: { name: 'Jordan Lee',     i: 'JL', side: 'b' },
    ar: { name: 'Ana Ruiz',       i: 'AR', side: 'both' },
    tb: { name: 'Tom Baker',      i: 'TB', side: 'b' },
    nk: { name: 'Nia Khan',       i: 'NK', side: 'a', diet: 'Halal' },
    mc: { name: 'Maya Chen',      i: 'MC', side: 'a', diet: 'Vegetarian' },
  };
  const BASE = { guests: ['ew', 'jr', 'ps', 'jl', 'ar', 'tb', 'nk'], seats: { t1_0: 'ew', t1_1: 'jr' } };
  // Where each scene starts (= where the previous one ended)
  const BASELINES = [
    BASE,
    { guests: ['mc', ...BASE.guests], seats: { ...BASE.seats } },
    { guests: ['mc', ...BASE.guests], seats: { ...BASE.seats, t1_2: 'mc' } },
    { guests: ['mc', ...BASE.guests], seats: { ...BASE.seats, t1_2: 'mc', t1_3: 'ps', t1_4: 'ar', t1_5: 'nk', t2_0: 'jl', t2_1: 'tb' } },
  ];
  let state = null;

  // ---- rendering ----
  function seatPos(i) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    return { x: 85 + 68 * Math.cos(a), y: 85 + 68 * Math.sin(a) };
  }

  function buildSeats() {
    ['t1', 't2'].forEach(t => {
      const table = document.getElementById('ds-' + t);
      for (let i = 0; i < 8; i++) {
        const s = document.createElement('div');
        const p = seatPos(i);
        s.className = 'ds-seat';
        s.dataset.seat = `${t}_${i}`;
        s.style.left = p.x + 'px';
        s.style.top = p.y + 'px';
        table.appendChild(s);
      }
    });
  }

  function seatOf(id) {
    return Object.keys(state.seats).find(k => state.seats[k] === id);
  }

  function renderSeats(popKey) {
    stage.querySelectorAll('.ds-seat').forEach(s => {
      const gid = state.seats[s.dataset.seat];
      s.className = 'ds-seat';
      s.textContent = '';
      if (gid) {
        s.classList.add('taken', 'side-' + GUESTS[gid].side);
        s.textContent = GUESTS[gid].i;
        if (s.dataset.seat === popKey) s.classList.add('pop');
      }
    });
    ['t1', 't2'].forEach(t => {
      const n = Object.keys(state.seats).filter(k => k.startsWith(t + '_')).length;
      document.getElementById(`ds-${t}-count`).textContent = `${n}/8`;
    });
  }

  function card(id, seatKey, isNew) {
    const g = GUESTS[id];
    return `<div class="ds-card side-${g.side}${isNew ? ' new' : ''}" data-guest="${id}">
      <span class="av">${g.i}</span><span class="nm">${g.name}</span>
      ${g.diet ? `<span class="tg">${g.diet}</span>` : ''}
      ${seatKey ? `<span class="st">Seat ${+seatKey.split('_')[1] + 1}</span>` : ''}</div>`;
  }

  function renderList(newId) {
    const unseated = state.guests.filter(id => !seatOf(id));
    const byTable = t => Object.keys(state.seats).filter(k => k.startsWith(t + '_'))
      .sort((a, b) => a.split('_')[1] - b.split('_')[1]);
    let html = `<div class="ds-sec-head">▾ Unseated <span class="n">${unseated.length}</span></div>`;
    html += unseated.map(id => card(id, null, id === newId)).join('') ||
      '<div style="font-size:8.5px;color:#5a6e8a;font-style:italic;padding:2px 4px 4px">Everyone has a seat 🎉</div>';
    ['t1', 't2'].forEach((t, ti) => {
      const keys = byTable(t);
      if (!keys.length) return;
      html += `<div class="ds-sec-head">▾ Table ${ti + 1} <span class="n">${keys.length}/8</span></div>`;
      html += keys.map(k => card(state.seats[k], k, state.seats[k] === newId)).join('');
    });
    document.getElementById('ds-list').innerHTML = html;
    const seated = Object.keys(state.seats).length;
    document.getElementById('ds-count').textContent = `${state.guests.length} guests · ${seated} seated`;
  }

  function resetUI(baseline) {
    state = JSON.parse(JSON.stringify(baseline));
    stage.querySelectorAll('.ds-overlay').forEach(o => o.classList.remove('open'));
    stage.querySelectorAll('.ds-chip').forEach(c => c.classList.remove('on'));
    stage.querySelectorAll('.ds-input').forEach(i => { if (!i.classList.contains('wide')) i.textContent = ''; i.classList.remove('focus'); });
    stage.querySelectorAll('.ds-leg').forEach(l => l.classList.remove('active'));
    floor.classList.remove('focused');
    document.getElementById('ds-sheet').classList.remove('open');
    ghost.classList.remove('show');
    toast.classList.remove('show');
    renderSeats();
    renderList();
  }

  // ---- animation primitives (each run gets a token; a new run cancels the old one) ----
  const CANCELLED = Symbol('cancelled');
  let runToken = 0;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function wait(ms, token) {
    return new Promise((resolve, reject) => setTimeout(() => {
      token === runToken ? resolve() : reject(CANCELLED);
    }, ms));
  }

  // centre of an element in (unscaled) stage coordinates
  function centerOf(target) {
    const r = target.getBoundingClientRect(), s = stage.getBoundingClientRect();
    return { x: (r.left + r.width / 2 - s.left) / scale, y: (r.top + r.height / 2 - s.top) / scale };
  }

  function placeCursor(x, y, instant) {
    cursor.classList.toggle('fast', !!instant);
    // the arrow tip sits ~2px into the svg
    cursor.style.transform = `translate(${x - 2}px, ${y - 2}px)`;
  }

  async function moveTo(target, token, ms = 750) {
    const p = centerOf(target);
    placeCursor(p.x, p.y);
    if (ghost.classList.contains('show')) ghost.style.transform = `translate(${p.x + 12}px, ${p.y + 12}px)`;
    await wait(ms, token);
  }

  async function click(target, token) {
    ripple.classList.remove('go');
    void ripple.offsetWidth;
    ripple.classList.add('go');
    target.classList.add('pressed');
    await wait(160, token);
    target.classList.remove('pressed');
    await wait(140, token);
  }

  async function type(input, text, token) {
    input.classList.add('focus');
    for (const ch of text) {
      input.textContent += ch;
      await wait(75, token);
    }
    input.classList.remove('focus');
  }

  async function showToast(msg, token, ms = 1400) {
    toast.textContent = msg;
    toast.classList.add('show');
    await wait(ms, token);
    toast.classList.remove('show');
  }

  // ---- scenes ----
  const SCENES = [
    {
      caption: 'Add a guest with their side, relationship and dietary needs. They land in "Unseated".',
      duration: 9000,
      async run(t) {
        await moveTo(el('addguest'), t);
        await click(el('addguest'), t);
        $('#ds-gm').classList.add('open');
        await wait(400, t);
        await moveTo($('#ds-first'), t, 600);
        await click($('#ds-first'), t);
        await type($('#ds-first'), 'Maya', t);
        await moveTo($('#ds-last'), t, 450);
        await click($('#ds-last'), t);
        await type($('#ds-last'), 'Chen', t);
        for (const name of ['chip-a', 'chip-family', 'chip-veg']) {
          await moveTo(el(name), t, 550);
          await click(el(name), t);
          el(name).classList.add('on');
        }
        await moveTo(el('gm-save'), t, 600);
        await click(el('gm-save'), t);
        $('#ds-gm').classList.remove('open');
        state.guests.unshift('mc');
        renderList('mc');
        await showToast('Guest added!', t);
      },
    },
    {
      caption: 'Drag a guest from the list onto any empty chair. Their seat colour and shape show whose side they\'re on.',
      duration: 6500,
      async run(t) {
        const cardEl = $('[data-guest="mc"]');
        await moveTo(cardEl, t);
        await wait(150, t);
        cardEl.classList.add('lifted');
        const g = GUESTS.mc;
        ghost.className = 'ds-ghost show side-' + g.side;
        ghost.innerHTML = `<span class="av">${g.i}</span>${g.name}`;
        const p = centerOf(cardEl);
        ghost.style.transition = 'none';
        ghost.style.transform = `translate(${p.x + 12}px, ${p.y + 12}px)`;
        void ghost.offsetWidth;
        ghost.style.transition = '';
        await wait(200, t);
        const seat = $('[data-seat="t1_2"]');
        await moveTo(seat, t, 1100);
        seat.classList.add('drop');
        await wait(450, t);
        seat.classList.remove('drop');
        ghost.classList.remove('show');
        state.seats.t1_2 = 'mc';
        renderSeats('t1_2');
        renderList('mc');
        await showToast('Seated at Table 1', t);
      },
    },
    {
      caption: 'Auto-Seat fills the remaining chairs, keeping families together. Click a side in the legend to spotlight it.',
      duration: 8500,
      async run(t) {
        await moveTo(el('autoseat'), t);
        await click(el('autoseat'), t);
        const plan = [['t1_3', 'ps'], ['t1_4', 'ar'], ['t1_5', 'nk'], ['t2_0', 'jl'], ['t2_1', 'tb']];
        for (const [k, id] of plan) {
          state.seats[k] = id;
          renderSeats(k);
          renderList();
          await wait(260, t);
        }
        await showToast('5 guests auto-seated!', t, 1200);
        await moveTo(el('leg-a'), t);
        await click(el('leg-a'), t);
        el('leg-a').classList.add('active');
        floor.classList.add('focused');
        stage.querySelectorAll('.ds-seat.side-a').forEach(s => s.classList.add('hl'));
        await wait(1500, t);
        await click(el('leg-a'), t);
        el('leg-a').classList.remove('active');
        floor.classList.remove('focused');
        await wait(500, t);
      },
    },
    {
      caption: 'Share a live link with your partner or planner, or print a clean chart with dietary notes.',
      duration: 8000,
      async run(t) {
        await moveTo(el('share'), t);
        await click(el('share'), t);
        $('#ds-sm').classList.add('open');
        await wait(500, t);
        await moveTo(el('sm-copy'), t);
        await click(el('sm-copy'), t);
        $('#ds-sm').classList.remove('open');
        await showToast('Link copied!', t, 1100);
        await moveTo(el('print'), t);
        await click(el('print'), t);
        fillSheet();
        document.getElementById('ds-sheet').classList.add('open');
        await wait(2600, t);
      },
    },
  ];

  function fillSheet() {
    const cols = ['t1', 't2'].map((tb, ti) => {
      const rows = Object.keys(state.seats).filter(k => k.startsWith(tb + '_'))
        .sort((a, b) => a.split('_')[1] - b.split('_')[1])
        .map(k => {
          const g = GUESTS[state.seats[k]];
          return `<div class="side-${g.side}"><i></i>${g.name}${g.diet ? ` <em>${g.diet}</em>` : ''}</div>`;
        }).join('');
      return `<div><h4>Table ${ti + 1}</h4>${rows}</div>`;
    });
    document.getElementById('ds-sheet-cols').innerHTML = cols.join('');
  }

  // Final frame of each scene, for reduced motion / paused tab switching
  function showStatic(i) {
    resetUI(BASELINES[Math.min(i + 1, BASELINES.length - 1)]);
    if (i === 3) { fillSheet(); document.getElementById('ds-sheet').classList.add('open'); }
    if (i === 0) renderList('mc');
    cursor.style.opacity = '0';
  }

  // ---- player ----
  let current = 0, playing = !reduceMotion, visible = false;

  function selectTab(i, durationMs) {
    tabs.forEach((tab, ti) => {
      tab.setAttribute('aria-selected', ti === i);
      tab.tabIndex = ti === i ? 0 : -1;
      const bar = tab.querySelector('.demo-tab-bar span');
      bar.style.transition = 'none';
      bar.style.width = ti < i ? '100%' : '0';
      if (ti === i && durationMs) {
        void bar.offsetWidth;
        bar.style.transition = `width ${durationMs}ms linear`;
        bar.style.width = '100%';
      }
    });
    caption.textContent = SCENES[i].caption;
  }

  async function play(i) {
    const token = ++runToken;
    current = i;
    if (!playing || !visible) {
      selectTab(i, 0);
      showStatic(i);
      return;
    }
    resetUI(BASELINES[i]);
    cursor.style.opacity = '1';
    placeCursor(560, 330, true);
    selectTab(i, SCENES[i].duration);
    try {
      await wait(350, token);
      await SCENES[i].run(token);
      await wait(900, token);
      play((i + 1) % SCENES.length);
    } catch (e) {
      if (e !== CANCELLED) throw e;
    }
  }

  function setPlaying(on) {
    playing = on;
    demo.classList.toggle('paused', !on);
    playBtn.setAttribute('aria-label', on ? 'Pause demo' : 'Play demo');
    play(current);
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => play(i));
    tab.addEventListener('keydown', e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const next = (i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
      tabs[next].focus();
      play(next);
    });
  });
  playBtn.addEventListener('click', () => setPlaying(!playing));

  // ---- fit the fixed-size stage to the frame ----
  function fit() {
    scale = scaler.clientWidth / STAGE_W;
    stage.style.transform = `scale(${scale})`;
    scaler.style.height = STAGE_H * scale + 'px';
  }
  window.addEventListener('resize', fit);

  // only animate while the demo is on screen
  const io = new IntersectionObserver(entries => {
    const nowVisible = entries[0].isIntersecting;
    if (nowVisible === visible) return;
    visible = nowVisible;
    if (playing) play(current);
  }, { threshold: 0.35 });

  buildSeats();
  fit();
  demo.classList.toggle('paused', !playing);
  playBtn.setAttribute('aria-label', playing ? 'Pause demo' : 'Play demo');
  play(0);
  io.observe(demo);
})();
