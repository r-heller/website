const clamp = (x, min, max) => Math.max(min, Math.min(x, max));

// Lay out the visible subgraph with springs along the actual links. A weak
// attraction to a shared topic keeps papers together. A fixed seed makes
// the view reproducible when returning from Connections.
function layout(nodes, edges, w, h) {
  const size = Math.max(400, Math.sqrt(nodes.length) * 112);
  const topics = [...new Set(nodes.map(p => p.topic).filter(Boolean))];
  for (const [i, p] of nodes.entries()) {
    const angle = topics.indexOf(p.topic) * 2.4 - 2.25;
    const spread = topics.length > 1 && p.topic ? .34 : 0;
    p.cx = size * (.5 + spread * Math.cos(angle));
    p.cy = size * (.5 + spread * Math.sin(angle));
    p.x = p.cx + size * (p.topic ? .14 : .4) * Math.sin(i * 2.4);
    p.y = p.cy + size * (p.topic ? .14 : .4) * Math.cos(i * 2.4);
    p.moved = false;
    p.w = p.button.offsetWidth / 2;
    p.h = p.button.offsetHeight / 2;
  }
  for (let step = 0; step < 180; step++) {
    for (const p of nodes) {
      const k = p.topic ? .022 : .018;
      p.dx = (p.cx - p.x) * k;
      p.dy = (p.cy - p.y) * k;
    }
    for (const {a,b} of edges) {
      const x = b.x - a.x, y = b.y - a.y;
      const k = .1 * (1 - 75 / Math.max(1, Math.hypot(x, y)));
      a.dx += k * x / Math.sqrt(a.degree);
      a.dy += k * y / Math.sqrt(a.degree);
      b.dx -= k * x / b.degree ** .95;
      b.dy -= k * y / b.degree ** .95;
    }
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = 0; j < i; j++) {
        const b = nodes[j], x = a.x - b.x, y = a.y - b.y;
        const d = Math.max(3, Math.sqrt(x*x + y*y));
        const force = (a.topic && b.topic ? 5400 : 9400) / d ** 3;
        a.dx += x * force; a.dy += y * force;
        b.dx -= x * force; b.dy -= y * force;
      }
    }
    const limit = 12 * (1 - step / 180);
    for (const p of nodes) {
      p.x = clamp(p.x + clamp(p.dx, -limit, limit), p.w + 8, size - p.w - 8);
      p.y = clamp(p.y + clamp(p.dy, -limit, limit), p.h + 8, size - p.h - 8);
    }
  }

  // Fit the same arrangement to both wide and tall displays.
  for (const [axis, span, inset] of [['x', w, w > 700 ? 56 : 26], ['y', h, 36]]) {
    const values = nodes.map(p => p[axis]);
    const lo = Math.min(...values), hi = Math.max(...values);
    const scale = Math.min(1.7, (span - 2 * inset) / Math.max(1, hi - lo));
    for (const p of nodes) p[axis] = span / 2 + (p[axis] - (lo + hi) / 2) * scale;
  }

  // Resolve collisions using the rendered sizes, including package labels.
  for (let pass = 0; pass < 80; pass++) {
    let moved = false;
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = 0; j < i; j++) {
        const b = nodes[j];
        const dx = a.w + b.w + 5 - Math.abs(a.x - b.x);
        const dy = a.h + b.h + 5 - Math.abs(a.y - b.y);
        if (dx <= 0 || dy <= 0) continue;
        const axis = dx < dy ? 'x' : 'y';
        const shift = (a[axis] > b[axis] ? 1 : -1) * (Math.min(dx, dy) / 2 + .1);
        a[axis] += shift;
        b[axis] -= shift;
        moved = true;
      }
    }
    if (!moved) break;
    for (const p of nodes) {
      p.x = clamp(p.x, p.w + 6, w - p.w - 6);
      p.y = clamp(p.y, p.h + 6, h - p.h - 6);
    }
  }
}

// Prefer straight links. If another node is in the way, compare modest
// quadratic bends using distance along and perpendicular to the link.
function curve(a, b, nodes) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const length = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / length, uy = dy / length;
  const near = [];
  for (const p of nodes) {
    if (p === a || p === b) continue;
    const x = p.x - a.x, y = p.y - a.y;
    const t = (ux * x + uy * y) / length;
    const offset = ux * y - uy * x;
    if (t <= 0 || t >= 1 || Math.abs(offset) > 85) continue;
    near.push({offset, weight: 2 * t * (1 - t), radius: Math.max(p.w, p.h) + 2});
  }
  let best = Infinity, bend = 0;
  for (const k of [0, 22, -22, 44, -44, 66, -66, 88, -88]) {
    if (Math.abs(k) > length * .56) break;
    let score = Math.abs(k) * .1;
    for (const p of near) score += Math.max(0, p.radius - Math.abs(p.offset - k * p.weight));
    if (score < best) { best = score; bend = k; }
    if (!score) break;
  }
  return [(a.x + b.x) / 2 - uy * bend, (a.y + b.y) / 2 + ux * bend];
}

export function initNetwork(graph, links, logo, open) {
  const get = id => document.getElementById('ov-' + id);
  const viewport = get('viewport'), plot = get('plot'), tip = get('tip');
  const topics = new Map(graph.topics.research.map(t => [t.slug, t]));
  const byId = new Map(), fields = new Map();
  let nodes = [], edges = [], field, preview, current, touch, drag, zoom = 1;
  let previousWidth, previousHeight;
  const count = (n, term) => n + ' ' + term + (n === 1 ? '' : 's');

  for (const node of graph.nodes) {
    if (!links.get(node.id).length) continue;
    const topic = node.type === 'publication' && topics.get(node.topics[0]);
    const button = document.createElement('button');
    const p = {node, button, topic};
    byId.set(node.id, p);
    button.type = 'button';
    button.tabIndex = -1;
    button.dataset.id = node.id;
    button.className = topic ? 'ov-paper ov-topic-' + topic.colour_index : 'ov-pkg';
    if (!topic) {
      const name = document.createElement('span');
      name.textContent = node.title;
      button.append(logo(node), name);
    }
    button.onpointerenter = event => {
      if (event.pointerType !== 'touch' && !drag) showTip(p);
    };
    button.onpointerleave = event => {
      if (event.pointerType !== 'touch' && preview === p) hideTip();
    };
    button.onfocus = () => {
      if (button.tabIndex !== 0) {
        for (const n of nodes) n.button.tabIndex = n === p ? 0 : -1;
      }
      if (!drag && !touch) {
        button.scrollIntoView({block:'nearest', inline:'nearest'});
        showTip(p);
      }
    };
    button.onblur = () => { if (preview === p) hideTip(); };
    button.onclick = event => {
      if (drag?.moved) return;
      if (event.pointerType === 'touch' && touch !== p) {
        touch = p;
        showTip(p);
        return;
      }
      open(node);
    };
    button.onkeydown = event => {
      const delta = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-1, ArrowDown:1}[event.key];
      if (!delta) return;
      event.preventDefault();
      const next = nodes[(nodes.indexOf(p) + delta + nodes.length) % nodes.length];
      button.tabIndex = -1;
      next.button.tabIndex = 0;
      next.button.focus();
    };
    button.onpointerdown = event => {
      if (event.pointerType === 'touch' || event.button !== 0) return;
      drag = {p, x:event.clientX, y:event.clientY, startX:p.x, startY:p.y};
      button.setPointerCapture(event.pointerId);
    };
    button.onpointermove = event => {
      if (drag?.p !== p) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx,dy) < 5) return;
      p.moved = drag.moved = true;
      hideTip();
      p.x = clamp(drag.startX + dx / zoom, p.w + 5, viewport.clientWidth - p.w - 5);
      p.y = clamp(drag.startY + dy / zoom, p.h + 5, viewport.clientHeight - p.h - 5);
      paint();
    };
    button.onlostpointercapture = () => {
      const end = drag;
      setTimeout(() => { if (drag === end) drag = null; }, 0);
    };
    plot.append(button);
  }

  const allEdges = graph.edges.map(({source, target, kind}) => {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    line.setAttribute('class', 'ov-' + kind);
    get('edges').append(line);
    return {a:byId.get(source), b:byId.get(target), line};
  });

  function selectField(topic) {
    field = topic;
    for (const [t,b] of fields) b.setAttribute('aria-pressed', String(t === field));
    hideTip();
  }
  for (const topic of topics.values()) {
    if (![...byId.values()].some(p => p.topic === topic)) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ov-topic-' + topic.colour_index;
    button.textContent = topic.label;
    button.title = 'Highlight ' + topic.label;
    button.setAttribute('aria-pressed', 'false');
    button.onclick = () => selectField(field === topic ? null : topic);
    get('fields').append(button);
    fields.set(topic, button);
  }

  function highlight() {
    const linked = new Set();
    for (const {a,b,line} of edges) {
      const hit = preview ? a === preview || b === preview : field && a.topic === field;
      line.classList.toggle('dim', !!(field || preview) && !hit);
      line.classList.toggle('linked', !!hit);
      if (hit) { linked.add(a); linked.add(b); }
    }
    for (const p of nodes) {
      p.button.classList.toggle('linked', linked.has(p));
      p.button.classList.toggle('dim', !!(field || preview) && !linked.has(p));
      p.button.classList.toggle('featured', preview === p);
    }
  }

  function hideTip() {
    preview?.button.removeAttribute('aria-describedby');
    preview = touch = null;
    tip.hidden = true;
    highlight();
  }

  function showTip(p) {
    const {node, topic, button, edition} = p;
    preview?.button.removeAttribute('aria-describedby');
    preview = current = p;
    highlight();
    tip.replaceChildren();
    function row(tag, text) {
      const el = document.createElement(tag);
      el.textContent = text;
      tip.append(el);
    }
    row('small', topic ? edition.year + ' · ' + topic.label : 'R package · ' + node.group);
    row('strong', edition.title || node.title);
    if (topic) {
      const authors = edition.authors.split(', ');
      row('span', authors.length > 4 ? authors.slice(0, 3).join(', ') + ' et al.' : edition.authors);
      row('em', edition.venue);
      row('span', 'DOI ' + edition.url.replace('https://doi.org/', ''));
    } else {
      row('span', node.description);
    }
    const total = links.get(node.id).length;
    row('b', (p.degree < total ? p.degree + ' of ' : '') + count(total, topic ? 'R package' : 'publication') +
      (touch ? ' · Tap again for connections' : ' · Select node for connections'));
    tip.hidden = false;
    button.setAttribute('aria-describedby', 'ov-tip');
    placeTip();
  }

  function placeTip() {
    if (!preview) return;
    const r = preview.button.getBoundingClientRect();
    const bounds = viewport.getBoundingClientRect();
    if (r.bottom < Math.max(0, bounds.top) || r.top > Math.min(innerHeight, bounds.bottom) ||
        r.left > bounds.right || r.right < bounds.left) {
      hideTip();
      return;
    }
    const w = tip.offsetWidth, h = tip.offsetHeight;
    const cx = (r.left + r.right - w) / 2, cy = (r.top + r.bottom - h) / 2;
    const neighbours = [...plot.querySelectorAll('button.linked:not(.featured)')].map(b => b.getBoundingClientRect());
    let best = Infinity;
    for (const [x,y] of [[r.right+10,cy], [r.left-w-10,cy], [cx,r.top-h-10], [cx,r.bottom+10]]) {
      const left = clamp(x, 8, innerWidth - w - 8), top = clamp(y, 8, innerHeight - h - 8);
      let score = Math.abs(left-x) + Math.abs(top-y);
      const covered = n => n.right > left && n.left < left+w && n.bottom > top && n.top < top+h;
      if (covered(r)) score += 10000;
      score += neighbours.filter(covered).length * 400;
      if (score >= best) continue;
      best = score;
      tip.style.left = left + 'px';
      tip.style.top = top + 'px';
    }
  }

  document.addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });
  document.addEventListener('pointerdown', e => {
    if (preview && !preview.button.contains(e.target)) hideTip();
  });
  window.addEventListener('scroll', placeTip, {capture:true, passive:true});

  function paint() {
    plot.style.width = plot.style.height = zoom * 100 + '%';
    plot.classList.toggle('magnified', zoom >= 2);
    plot.style.setProperty('--node-size', Math.sqrt(zoom));
    for (const p of nodes) {
      p.button.style.left = p.x * zoom + 'px';
      p.button.style.top = p.y * zoom + 'px';
    }
    for (const {a,b,line} of edges) {
      const [x,y] = curve(a, b, nodes);
      line.setAttribute('d', 'M' + a.x*zoom + ',' + a.y*zoom +
        'Q' + x*zoom + ',' + y*zoom + ' ' + b.x*zoom + ',' + b.y*zoom);
    }
    get('minus').disabled = zoom === 1;
    get('plus').disabled = zoom >= 3;
    get('fit').disabled = zoom === 1 && !nodes.some(p => p.moved);
  }

  function resize(force = false) {
    const w = viewport.clientWidth, h = viewport.clientHeight;
    if (!w || !h || !nodes.length || (!force && previousWidth === w && previousHeight === h)) return;
    previousWidth = w;
    previousHeight = h;
    hideTip();
    plot.classList.remove('magnified');
    layout(nodes, edges, w, h);
    paint();
  }

  function magnify(step) {
    hideTip();
    zoom = step;
    paint();
    const x = current?.x ?? viewport.clientWidth / 2;
    const y = current?.y ?? viewport.clientHeight / 2;
    viewport.scrollTo(x * zoom - viewport.clientWidth / 2, y * zoom - viewport.clientHeight / 2);
  }
  get('plus').onclick = () => magnify(zoom + .5);
  get('minus').onclick = () => magnify(zoom - .5);
  function reset() {
    selectField(null);
    zoom = 1;
    previousWidth = null;
    resize(true);
  }
  get('fit').onclick = reset;
  new ResizeObserver(() => resize()).observe(viewport);

  function show(matches, eligible, last) {
    const hits = new Map(matches.map(r => [r.node.id, r.edition]));
    const active = new Set();
    for (const p of byId.values()) p.degree = 0;
    const previous = edges;
    edges = allEdges.filter(({a,b,line}) => {
      const include = (hits.has(a.node.id) && eligible.has(b.node.id)) ||
        (hits.has(b.node.id) && eligible.has(a.node.id));
      line.style.display = include ? '' : 'none';
      if (include) {
        active.add(a);
        active.add(b);
        a.degree++;
        b.degree++;
      }
      return include;
    });
    nodes = [];
    for (const p of byId.values()) {
      p.button.hidden = !active.has(p);
      if (p.button.hidden) continue;
      nodes.push(p);
      p.edition = hits.get(p.node.id) || eligible.get(p.node.id);
      p.button.setAttribute('aria-label', (p.topic ? p.edition.year + ' · ' + p.topic.label : 'R package') +
        ' · ' + (p.edition.title || p.node.title) + ' · ' + count(p.degree, 'visible connection'));
    }
    const changed = edges.length !== previous.length || edges.some((e,i) => previous[i] !== e);
    if (changed) {
      zoom = 1;
      selectField(null);
    }
    const papers = nodes.filter(p => p.topic);
    for (const [topic,button] of fields) button.hidden = !papers.some(p => p.topic === topic);
    get('papers').textContent = count(papers.length, 'publication');
    get('packages').textContent = count(nodes.length - papers.length, 'R package');
    const target = byId.get(last?.id);
    current = active.has(target) ? target : nodes.find(p => hits.has(p.node.id));
    for (const p of nodes) p.button.tabIndex = p === current ? 0 : -1;
    viewport.hidden = !nodes.length;
    get('atlas').querySelector('.ov-key').hidden = !nodes.length;
    resize(changed);
    highlight();
    if (!nodes.length) return 'No matching connections. Browse all entries or reset the filters.';
    return count(edges.length, 'connection') + ' · Hover or tap for details.';
  }

  return {show, hideTip, reset};
}
