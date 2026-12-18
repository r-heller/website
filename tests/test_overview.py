import importlib.util
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('overview', ROOT / 'scripts/build_overview_graph.py')
overview = importlib.util.module_from_spec(spec)
spec.loader.exec_module(overview)


class Overview(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.graph = overview.build_graph(ROOT)
        cls.nodes = {n['id']: n for n in cls.graph['nodes']}

    def test_published_editions_reachable_once(self):
        editions = [e for n in self.nodes.values() for e in n.get('editions', [])]
        records = overview.parse_publications(ROOT / 'content/publications.md')
        abstracts = {'10.1016/j.bas.2024.103437', '10.1016/j.clml.2018.07.275',
                     '10.1016/s0020-1383(16)30580-0'}
        expected = [p for p in records if p['journal'] != 'Wehrmedizinische Monatsschrift'
                    and p['publication_status'] in ('', 'French edition')
                    and p['doi'].lower() not in abstracts]
        self.assertEqual(len(editions), self.graph['stats']['dois'])
        self.assertCountEqual([e['url'] for e in editions], [p['url'] for p in expected])
        self.assertEqual(len(self.nodes), self.graph['stats']['nodes_total'])
        titles = [overview.normal(n['title']) for n in self.nodes.values()]
        self.assertEqual(len(titles), len(set(titles)))
        selenium = self.nodes['pub-10.1016/j.jtemb.2018.10.006']
        self.assertCountEqual([e['year'] for e in selenium['editions']], [2019, 2020])
        self.assertEqual(selenium['editions'][1]['publication_status'], 'Book chapter')
        self.assertTrue(all(e['authors'] and e['citation'] for e in editions))

    def test_reviewed_pairs_and_latest_publications(self):
        seen = set()
        for edge in self.graph['edges']:
            source, target = edge['source'], edge['target']
            self.assertEqual(self.nodes[source]['type'], 'publication')
            self.assertEqual(self.nodes[target]['category'], 'R Packages')
            self.assertIn(edge['kind'], ('context', 'method'))
            self.assertTrue(edge['reason'].strip())
            self.assertNotIn((source, target), seen)
            seen.add((source, target))
        self.assertIn(('pub-10.3390/cancers18203281', 'sw-molpathR'), seen)
        self.assertIn(('pub-10.7150/thno.123815', 'sw-bambamR'), seen)
        self.assertIn(('pub-10.3390/diagnostics8030055', 'sw-sonographR'), seen)
        self.assertNotIn(('pub-10.1016/j.bas.2024.103437', 'sw-bambamR'), seen)
        self.assertNotIn('sw-hexmakR', {t for s, t in seen})
        self.assertEqual(len(seen), self.graph['stats']['edges_total'])
        self.assertTrue(all('pub-' + doi in self.nodes for doi in (
            '10.3390/cancers18203281', '10.1182/bloodadvances.2026020033',
            '10.1016/j.jot.2026.101219', '10.3390/cancers18071087', '10.7150/thno.123815')))

    def test_exclude_nonfinal_and_conference_material_before_grouping(self):
        for status in ('Preprint', 'Conference abstract', 'Poster', 'Talk', 'Oral presentation'):
            with self.subTest(status=status):
                record = dict(journal='Journal', publication_status=status)
                self.assertFalse(overview.in_overview(record, {}))
                self.assertFalse(overview.in_overview(dict(record, publication_status=''), {'status': status}))
        for journal in ('Wehrmedizinische Monatsschrift', 'Wehrmed. Monatsschr.', 'Research Square'):
            self.assertFalse(overview.in_overview(dict(journal=journal, publication_status=''), {}))
        self.assertTrue(overview.in_overview(dict(journal='BMJ Military Health', publication_status=''), {}))
        paper = self.nodes['pub-10.1038/sc.2017.69']
        self.assertEqual(len(paper['editions']), 1)
        self.assertNotIn('pub-10.21203/rs.3.rs-11790408/v1', self.nodes)
        self.assertIn('sw-phenoscapR', self.nodes)

    def test_duplicate_doi_annotation_and_repository_fail(self):
        records = [{'doi': '10.1/Example'}, {'doi': '10.1/example'}]
        with self.assertRaisesRegex(ValueError, 'duplicate publication DOI'):
            overview.publication_nodes(records, [])
        with self.assertRaisesRegex(ValueError, 'duplicate annotation DOI'):
            overview.publication_nodes([], records)
        repos = [{'repo': 'https://github.com/Test/A/'}, {'repo': 'https://github.com/test/a.git'}]
        with self.assertRaisesRegex(ValueError, 'duplicate repository'):
            overview.unique_index(repos, overview.repo_key, 'repository')

    def test_duplicate_edition_edges_dangling_links_and_unreviewed_packages_fail(self):
        packages = {'sampleR': 'sw-sampleR'}
        dois = {'first': 'pub-first', 'second': 'pub-first'}
        row = dict(packages=['sampleR'], dois=['first'], kind='method', reason='Example')
        for reviews in ([], [row, dict(row, dois=['second'])], [dict(row, dois=['typo'])],
                        [dict(row, packages=['typo'])], [dict(row, reason='')],
                        [dict(row, kind='used-in')], [row, dict(unmatched=['sampleR'])]):
            with self.subTest(reviews=reviews), self.assertRaises(ValueError):
                overview.package_links(reviews, packages, dois)
