import { initNetwork } from './network.js?v=5';
import { initFilters } from './filters.js?v=2';
import { category, searchIndex } from './search.js?v=2';

const get = id => document.getElementById('ov-' + id);
const isPaper = n => n.type === 'publication';
const labels = { all: 'All entries', publication: 'Publications', package: 'R packages', resource: 'Resources' };
const plural = (n, name) => n + ' ' + name + (n === 1 ? '' : 's');
const filterKeys = ['type','q','venue','method','rtopic','language','from','to','linked','view'];

function el(tag, cls, text) {
  const item = document.createElement(tag);
  if (cls) item.className = cls;
  if (text) item.textContent = text;
  return item;
}

function button(text, onClick, pressed) {
  const b = el('button', '', text);
  b.type = 'button';
  b.onclick = onClick;
  if (pressed !== undefined) b.setAttribute('aria-pressed', String(pressed));
  return b;
}

function link(text, href) {
  const a = el('a', '', text);
  try {
    const url = new URL(href);
    if (['https:', 'http:'].includes(url.protocol)) a.href = url.href;
  } catch { /* Keep malformed destinations as text. */ }
  return a;
}

function logo(n) {
  const box = el('span', 'ov-logo');
  for (const src of [n.logo, n.logo_dark].filter(Boolean)) {
    const img = el('img', src === n.logo_dark ? 'ov-dark' : 'ov-light');
    img.src = src;
    img.alt = '';
    box.append(img);
  }
  return box;
}

function citation(edition) {
  return [edition.publication_status, edition.citation].filter(Boolean).join(' · ');
}

// The selected edition comes first, even when a search found a translated title.
function reference(node, edition, compact) {
  const box = el('div', 'ov-reference');
  const paper = isPaper(node);
  const title = el(compact ? 'h2' : 'h3', 'ov-name');
  title.append(link(edition.title || node.title, edition.url));
  const tag = paper ? (compact ? [edition.publication_status || 'Publication', edition.year].join(' · ') : 'Publication')
    : [category(node) === 'package' ? 'R package' : node.category, node.group].filter(Boolean).join(' · ');
  box.append(el('span', 'ov-category', tag), title);
  if (paper) {
    const authors = el('p', 'ov-result-authors', edition.authors);
    if (compact) {
      const details = el('details');
      details.append(el('summary', '', 'Authors'), authors);
      box.append(el('p', '', edition.citation), details);
    } else {
      box.append(authors, el('p', '', citation(edition)));
    }
    box.append(el('p', 'ov-doi', edition.url.replace('https://doi.org/', 'DOI ')));
    let shownTitle = !edition.title;
    for (const other of node.editions) {
      if (other === edition) continue;
      const extra = el('div', 'ov-edition');
      const name = other.title || (!shownTitle ? node.title : other.publication_status || 'Journal article');
      if (!other.title) shownTitle = true;
      extra.append(link(name, other.url), el('p', '', name === other.publication_status ? other.citation : citation(other)), el('p', '', other.authors),
        el('p', 'ov-doi', other.url.replace('https://doi.org/', 'DOI ')));
      box.append(extra);
    }
  } else {
    box.append(el('p', '', node.description));
    const destinations = el('div', 'ov-links');
    if (node.docs && node.docs !== node.url) destinations.append(link('Documentation', node.docs));
    if (node.cran) destinations.append(link('CRAN DOI', node.cran));
    if (node.zenodo) destinations.append(link('Zenodo DOI', node.zenodo));
    if (destinations.childElementCount) box.append(destinations);
  }
  return box;
}

// Draw the actual DOM connections, including wrapped titles and expanded citations.
// The complete navigation and all reasons remain available without SVG.
function draw() {
  if (get('map').hidden) return;
  const svg = get('lines');
  const rect = svg.getBoundingClientRect();
  const anchor = get('source').getBoundingClientRect();
  const mobile = get('targets').getBoundingClientRect().top >= anchor.bottom;
  const x = mobile ? 8 : anchor.right - rect.left;
  const y = mobile ? anchor.bottom - rect.top : (anchor.top + anchor.bottom) / 2 - rect.top;
  svg.replaceChildren();
  for (const b of get('targets').querySelectorAll('button')) {
    const end = b.getBoundingClientRect();
    const u = end.left - rect.left;
    const v = (end.top + end.bottom) / 2 - rect.top;
    const mid = (x + u) / 2;
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('class', b.className);
    path.setAttribute('d', 'M' + x + ' ' + y + (mobile
      ? ' V' + (v - 12) + ' Q' + x + ' ' + v + ' ' + u + ' ' + v
      : ' C' + mid + ' ' + y + ' ' + mid + ' ' + v + ' ' + u + ' ' + v));
    svg.append(path);
  }
}

function explore(graph) {
  const nodes = new Map(graph.nodes.map(n => [n.id, n]));
  const links = new Map(graph.nodes.map(n => [n.id, []]));
  for (const edge of graph.edges) {
    links.get(edge.source).push({ ...edge, node: nodes.get(edge.target) });
    links.get(edge.target).push({ ...edge, node: nodes.get(edge.source) });
  }
  const topics = new Map([...graph.topics.research, ...graph.methods].map(t => [t.slug, t.label]));
  const list = get('results'), map = get('map'), status = get('results-status');
  const filters = initFilters(graph, (changed, reset) => {
    state = changed;
    if (reset) {
      section = 'all';
      network.reset();
    }
    last = null;
    selected = null;
    render();
  });
  const search = searchIndex(graph);
  const narrow = matchMedia('(max-width: 550px)');
  const placeholder = get('search').placeholder;
  const sizeSearch = () => { get('search').placeholder = narrow.matches ? 'Search' : placeholder; };
  narrow.addEventListener('change', sizeSearch);
  sizeSearch();
  const views = get('views'), atlas = get('atlas');
  let state, selected, section, related, page, results, inNetwork, last;
  const stats = graph.stats;
  get('totals').textContent = stats.edges_total + ' connections across ' + stats.linked_publications +
    ' publications and ' + stats.linked_packages + ' R packages. The catalogue includes ' +
    stats.dois + ' DOIs in ' + stats.publications + ' entries.';

  const network = initNetwork(graph, links, logo, open);

  views.onkeydown = event => {
    const tabs = [...views.querySelectorAll('button:enabled')];
    const index = tabs.indexOf(event.target);
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    tabs[(next + tabs.length) % tabs.length].focus();
  };

  function restore() {
    const params = new URLSearchParams(location.search);
    state = filters.read(params);
    const type = params.get('type');
    section = ['publication', 'package', 'resource', 'none', 'software'].includes(type) ? type : 'all';
    selected = nodes.get(params.get('focus')) || null;
    if (selected && category(selected) === 'resource') selected = null;
    inNetwork = !selected && (params.get('view') === 'network' || !filterKeys.some(k => params.has(k)));
    if (inNetwork) section = 'all';
    if (selected) last = selected;
    related = params.get('related') === '1';
    page = Math.max(0, parseInt(params.get('page'), 10) - 1 || 0);
    render();
  }

  function save(push) {
    const url = new URL(location.href);
    const params = url.searchParams;
    for (const key of [...filterKeys,'focus','page','related'])
      params.delete(key);
    filters.write(params);
    if (inNetwork) {
      if (filterKeys.some(key => params.has(key))) params.set('view', 'network');
    } else if (section !== 'all') params.set('type', section);
    if (selected) {
      params.set('focus', selected.id);
      if (related) params.set('related', '1');
      if (page) params.set('page', page + 1);
    } else if (!inNetwork && section === 'all') params.set('view', 'list');
    if (url.href !== location.href) history[push ? 'pushState' : 'replaceState'](null, '', url);
  }

  function open(node, showRelated = false) {
    inNetwork = false;
    last = selected = node;
    page = 0;
    related = showRelated;
    filters.close();
    render(true);
    get('source').tabIndex = -1;
    get('source').focus({ preventScroll: true });
    get('views').scrollIntoView({ block: 'nearest' });
  }

  function showView(key) {
    selected = null;
    inNetwork = key === 'network';
    section = inNetwork ? 'all' : key;
    render(true);
    views.querySelector('[aria-selected="true"]').focus({ preventScroll: true });
  }

  function tab(key, label, panel, active, onClick) {
    const item = button(label, onClick);
    item.id = 'ov-tab-' + key;
    item.setAttribute('role', 'tab');
    item.setAttribute('aria-selected', String(active));
    item.setAttribute('aria-controls', 'ov-' + panel);
    item.tabIndex = active ? 0 : -1;
    if (active) get(panel).setAttribute('aria-labelledby', item.id);
    return item;
  }

  function render(push = false) {
    const matches = search(state).filter(({node}) => !state.linked || links.get(node.id).length);
    const subset = key => matches.filter(({ node }) => key === 'all' ||
      (key === 'software' ? !isPaper(node) : category(node) === key));
    results = subset(section);
    if (section === 'package') results.sort((a,b) => a.node.title.localeCompare(b.node.title));
    // A search or topic can match either endpoint. Year, venue and language
    // still apply to the opposite endpoint when expanding a match.
    const eligible = inNetwork && new Map(search({...state, q:'', method:new Set(), rtopic:new Set()})
      .map(({node,edition}) => [node.id, edition]));
    const choices = results.filter(({node}) =>
      links.get(node.id).some(r => !eligible || eligible.has(r.node.id)));
    const first = choices.find(r => r.node === last) || choices[0];
    const details = tab('connections', 'Connections', 'map', !!selected, () => {
      if (!selected && first) open(first.node);
    });
    details.disabled = !selected && !first;
    views.replaceChildren(
      tab('network', 'Network', 'atlas', inNetwork, () => showView('network')), details,
      ...Object.entries(labels).map(([key,label]) =>
        tab(key, label + ' (' + subset(key).length + ')', 'list',
          !inNetwork && !selected && section === key, () => showView(key))));
    atlas.hidden = !inNetwork;
    get('list').hidden = inNetwork || !!selected;
    map.hidden = !selected;
    list.replaceChildren();
    network.hideTip();
    if (inNetwork) {
      status.textContent = network.show(choices, eligible, last);
    } else if (selected) renderMap();
    else {
      status.textContent = results.length ? results.length + (results.length === 1 ? ' matching entry' : ' matching entries')
        : 'No matching entries. Clear the search or reset the filters.';
      const fragment = document.createDocumentFragment();
      for (const {node, edition} of results) {
        const li = el('li');
        li.dataset.id = node.id;
        const ref = reference(node, edition, false);
        if (node.logo) li.append(logo(node));
        const count = links.get(node.id).length;
        if (category(node) !== 'resource') {
          const label = count ? plural(count, isPaper(node) ? 'R package' : 'publication')
            : 'No ' + (isPaper(node) ? 'package' : 'publication') + ' link';
          if (count || similar(node).length) {
            const b = button(count ? label : (isPaper(node) ? 'Related papers' : 'Same field'), () => {
              open(node, !count);
            });
            b.setAttribute('aria-label', b.textContent + ' related to ' + node.title);
            ref.append(b);
          }
          if (!count) ref.append(el('span', 'ov-unlinked', label));
        }
        li.append(ref);
        fragment.append(li);
      }
      list.append(fragment);
    }
    save(push);
  }

  // Related items of the same kind are a separate browsing aid. They are never
  // counted as publication–package connections.
  function similar(n) {
    const matches = [];
    for (const other of graph.nodes) {
      if (other === n || category(other) !== category(n)) continue;
      const shared = [...n.methods, ...n.topics].filter(t =>
        other.methods.includes(t) || other.topics.includes(t));
      const group = n.group && n.group === other.group;
      if (isPaper(n) ? !shared.length : !group) continue;
      matches.push({ node: other, kind: 'similar', score: shared.length,
        reason: group ? n.group : shared.map(t => topics.get(t)).join(' · ') });
    }
    return matches.sort((a,b) => b.score - a.score);
  }

  function renderMap() {
    const n = selected;
    const paper = isPaper(n);
    const peers = similar(n);
    const direct = links.get(n.id);
    if (!peers.length) related = false;
    const rows = related ? peers : direct;
    const size = rows.length && isPaper(rows[0].node) ? 3 : 6;
    const pages = Math.ceil(rows.length / size);
    if (page >= pages) page = 0;
    const start = page * size;
    const label = paper ? 'R packages' : 'Publications';
    const alt = paper ? 'Related papers' : 'Same field';
    const changeMode = value => {
      related = value;
      page = 0;
      render(true);
      get('neighbours').querySelector('[aria-pressed="true"]').focus();
    };
    const mode = button(label + ' (' + direct.length + ')', () => changeMode(false), !related);
    get('neighbours').replaceChildren(mode);
    if (peers.length) get('neighbours').append(button(alt + ' (' + peers.length + ')', () => changeMode(true), related));
    const sequence = results.filter(r => category(r.node) === category(n) && links.get(r.node.id).length);
    const index = sequence.findIndex(r => r.node === n);
    const nav = get('sequence');
    nav.replaceChildren();
    if (index >= 0 && sequence.length > 1) {
      const step = delta => open(sequence[(index + delta + sequence.length) % sequence.length].node);
      const prev = button('‹', () => step(-1)), next = button('›', () => step(1));
      prev.setAttribute('aria-label', 'Previous connected entry');
      next.setAttribute('aria-label', 'Next connected entry');
      nav.append(prev, el('span', '', (paper ? 'Paper ' : 'Package ') + (index + 1) + ' of ' + sequence.length), next);
    }
    if (state.q || section !== 'all' || results.length < nodes.size) {
      nav.replaceChildren(button('Back to results (' + results.length + ')', () => showView(section)));
    }
    const source = get('source');
    const entry = results.find(r => r.node === n)?.edition || n.editions?.[0] || n;
    source.replaceChildren();
    if (n.logo) source.append(logo(n));
    source.append(reference(n, entry, true));
    status.textContent = n.title + ' — ' + (related ? alt : label) + ' (' + rows.length + ')';
    const targets = get('targets');
    targets.replaceChildren();
    if (!rows.length) targets.append(el('p', 'ov-empty', paper ?
      'No specific R package has been linked to this publication.' :
      'No publication in this catalogue has a specific link to this package.'));
    for (const { node, kind, reason } of rows.slice(start, start + size)) {
      const b = button('', () => open(node));
      b.className = 'ov-' + kind;
      b.dataset.id = node.id;
      if (node.logo) b.append(logo(node));
      const text = el('span', 'ov-branch');
      const title = el('strong', '', node.title);
      const detail = el('span', 'ov-reason');
      const kindName = { method: 'Method', context: 'Context', similar: 'Shared' }[kind];
      detail.append(el('b', '', kindName), ' · ' + reason);
      if (isPaper(node)) text.append(el('span', 'ov-year', [node.editions[0].year,
        node.editions[0].publication_status].filter(Boolean).join(' · ')));
      text.append(title, detail);
      b.append(text);
      targets.append(b);
    }
    const pager = get('pager');
    pager.replaceChildren();
    if (pages > 1) {
      const turn = delta => {
        page += delta;
        renderMap();
        save(false);
        get('targets').querySelector('button').focus();
      };
      const prev = button('Previous', () => turn(-1)), next = button('Next', () => turn(1));
      prev.disabled = page === 0;
      next.disabled = page + 1 >= pages;
      pager.append(prev, el('span', '', (start+1) + '–' + Math.min(start+size, rows.length) + ' of ' + rows.length), next);
    }
    draw();
  }

  const observer = new ResizeObserver(draw);
  for (const target of [get('source'), get('targets'), get('lines')]) observer.observe(target);
  window.addEventListener('popstate', restore);
  const deepLink = new URLSearchParams(location.search);
  restore();
  if (deepLink.has('focus') || filterKeys.some(key => deepLink.has(key))) {
    get('search').scrollIntoView({ block: 'start' });
  }
}

async function init() {
  const response = await fetch(new URL('graph.json?v=3', document.baseURI));
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const graph = await response.json();
  if (graph.schema_version !== 2) throw new Error('Unexpected overview data version');
  explore(graph);
}
init().catch(error => {
  get('results-status').textContent = 'The catalogue could not load. Reload this page or use the publication and software links above.';
  console.error(error);
});
