// One searchable entry per work. Year, venue and text must match the same edition.
export const category = n => n.type === 'publication' ? 'publication'
  : n.category === 'R Packages' ? 'package' : 'resource';

export function searchIndex(graph) {
  const labels = new Map([...graph.topics.research, ...graph.methods].map(t => [t.slug, t.label]));
  const index = graph.nodes.map(node => {
    const common = [node.title, node.description, node.language, node.cran, node.zenodo, node.group, node.category,
      ...node.topics.map(t => labels.get(t)), ...node.methods.map(m => labels.get(m))];
    const records = (node.editions || [node]).map(entry => ({
      entry,
      text: [...common, entry.title, entry.year, entry.authors, entry.citation,
        entry.publication_status, entry.url].filter(Boolean).join(' ').toLowerCase(),
    }));
    return { node, records };
  });

  return state => {
    const words = state.q.trim().toLowerCase().split(/\s+/);
    const matches = [];
    for (const { node, records } of index) {
      if (state.rtopic.size && !node.topics.some(t => state.rtopic.has(t))) continue;
      if (state.method.size && !node.methods.some(m => state.method.has(m))) continue;
      if (node.type === 'software' && state.language.size && !state.language.has(node.language)) continue;
      const hit = records.find(({ entry: e, text }) =>
        (!e.year || (e.year >= state.from && e.year <= state.to &&
          (!state.venue.size || state.venue.has(e.venue)))) && words.every(w => text.includes(w)));
      if (hit) matches.push({ node, edition: hit.entry });
    }
    return matches;
  };
}
