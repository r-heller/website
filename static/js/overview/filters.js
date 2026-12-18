const get = id => document.getElementById(id);

// Only the filter labels are consolidated. Keep each printed citation intact.
const venueAliases = new Map([
  ['antioxidants', 'Antioxidants (Basel, Switzerland)'],
  ['bmj military health', 'BMJ Military Health'],
  ['injury-international journal of the care of the injured', 'Injury'],
  ['nutrients', 'Nutrients'],
  ['redox biology', 'Redox Biology'],
  ['spinal cord', 'Spinal Cord'],
]);

function venueName(value) {
  if (value.startsWith('Journal of trace elements in medicine and biology')) {
    return 'Journal of Trace Elements in Medicine and Biology';
  }
  return venueAliases.get(value.toLowerCase()) || value;
}

export function initFilters(graph, change) {
  const input = get('ov-search');
  const panel = get('ov-filters');
  const toggle = get('ov-toggle');
  const reset = get('ov-reset');
  const editions = graph.nodes.flatMap(n => n.editions || []);
  for (const e of editions) e.venue = venueName(e.venue);
  const years = editions.map(e => e.year);
  const min = Math.min(...years), max = Math.max(...years);
  const strings = values => [...new Set(values.filter(Boolean))].sort((a,b) => a.localeCompare(b))
    .map(label => ({ slug: label, label }));
  const sections = [
    ['rtopic', 'Research topics', graph.topics.research],
    ['method', 'Methods', graph.methods],
    ['venue', 'Publication venues', strings(editions.map(e => e.venue))],
    ['language', 'Software languages', strings(graph.nodes.map(n => n.language))],
  ];
  const controls = [];
  let state;
  function read(params) {
    const year = (key, fallback) => {
      const n = Number(params.get(key));
      return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
    };
    state = { q: params.get('q') || '', from: year('from', min), to: year('to', max),
      linked: params.get('linked') === '1' };
    if (state.from > state.to) [state.from, state.to] = [state.to, state.from];
    for (const [key,, values] of sections) {
      const raw = params.get(key) || '';
      let items = raw.split(',');
      if (key === 'venue' && raw.startsWith('[')) {
        try { items = JSON.parse(raw); } catch { items = []; }
      }
      if (key === 'venue') items = items.filter(v => typeof v === 'string').map(venueName);
      state[key] = new Set(values.filter(t => items.includes(t.slug)).map(t => t.slug));
    }
    input.value = state.q;
    sync();
    return state;
  }

  function write(params) {
    for (const [key] of sections) {
      const values = [...state[key]];
      if (values.length) params.set(key, key === 'venue' ? JSON.stringify(values) : values.join(','));
    }
    if (state.q) params.set('q', state.q);
    if (state.from !== min) params.set('from', state.from);
    if (state.to !== max) params.set('to', state.to);
    if (state.linked) params.set('linked', '1');
  }

  function sync() {
    let count = Number(state.from !== min || state.to !== max) + Number(state.linked);
    for (const [key] of sections) count += state[key].size;
    toggle.textContent = count ? 'Filters (' + count + ')' : 'Filters';
    for (const update of controls) update();
  }

  function changed() {
    sync();
    change(state);
  }

  function showPanel(open) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }
  toggle.onclick = () => showPanel(panel.hidden);
  reset.onclick = () => {
    read(new URLSearchParams());
    showPanel(false);
    change(state, true);
  };
  input.oninput = () => { state.q = input.value; changed(); };
  for (const el of [input, toggle, reset]) el.disabled = false;
  document.addEventListener('keydown', e => {
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && e.target !== input) {
      e.preventDefault();
      input.focus();
      input.select();
    } else if (e.key === 'Escape' && e.target === input) {
      e.preventDefault();
      input.value = state.q = '';
      changed();
    } else if (e.key === 'Escape' && !panel.hidden) {
      showPanel(false);
      toggle.focus();
    }
  });

  const row = document.createElement('div');
  row.className = 'ov-years';
  for (const [key, label] of [['from','First publication year'], ['to','Last publication year']]) {
    const field = document.createElement('label');
    field.textContent = key === 'from' ? 'Published from ' : 'to ';
    const select = document.createElement('select');
    select.setAttribute('aria-label', label);
    for (let y=min; y<=max; y++) select.add(new Option(y, y));
    controls.push(() => { select.value = state[key]; });
    select.onchange = () => {
      state[key] = Number(select.value);
      if (state.from > state.to) state[key === 'from' ? 'to' : 'from'] = state[key];
      changed();
    };
    field.append(select);
    row.append(field);
  }
  const linked = document.createElement('input');
  linked.type = 'checkbox';
  linked.onchange = () => { state.linked = linked.checked; changed(); };
  controls.push(() => { linked.checked = state.linked; });
  const label = document.createElement('label');
  label.append(linked, ' With package–publication links only');
  row.append(label);
  panel.append(row);

  for (const [key, heading, values] of sections) {
    const section = document.createElement('details');
    const summary = document.createElement('summary');
    const group = document.createElement('div');
    group.className = 'ov-options';
    controls.push(() => {
      const n = state[key].size;
      summary.textContent = n ? heading + ' (' + n + ')' : heading;
    });
    for (const { slug, label } of values) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.onclick = () => {
        const set = state[key];
        if (set.has(slug)) set.delete(slug);
        else set.add(slug);
        changed();
      };
      controls.push(() => button.setAttribute('aria-pressed', String(state[key].has(slug))));
      group.append(button);
    }
    section.append(summary, group);
    panel.append(section);
  }
  const done = document.createElement('button');
  done.textContent = 'Show results';
  done.onclick = () => { showPanel(false); toggle.focus(); };
  panel.append(done);
  return { read, write, close: () => showPanel(false) };
}
