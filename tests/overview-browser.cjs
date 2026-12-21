const { chromium } = require('playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const path=require('node:path');
const http=require('node:http');
const root=path.resolve(process.argv[2] || 'public');
const graph=JSON.parse(fs.readFileSync(path.join(root,'overview/graph.json'),'utf8'));
const server=http.createServer((req,res)=>{
 const requestPath=decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\/website(?=\/)/,'');
 let file=path.resolve(root,'.'+requestPath);
 if(!file.startsWith(root+path.sep) && file!==root){res.writeHead(403).end();return;}
 try{
  if(fs.statSync(file).isDirectory()) file=path.join(file,'index.html');
  const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
  res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');
  res.end(fs.readFileSync(file));
 }catch{res.writeHead(404).end();}
});
const out=process.env.BROWSER_ARTIFACT_DIR;
let browser;
(async()=>{
 browser=await chromium.launch({headless:true});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base=`http://127.0.0.1:${server.address().port}/website/`;
 const url = (process.env.SITE_URL || base) + 'overview/';
 const { nodes_total, packages, publications, dois } = graph.stats;
 for (const width of [1440, 390, 320]) {
   const context = await browser.newContext({hasTouch:width<600,viewport:{width,height:width===1440?1000:844}});
   await context.route('**/analytics.hellebo.de/**', route => route.abort());
   await context.route('**/unpkg.com/**', route => route.abort());
   const page = await context.newPage();
   const errors = [];
   page.on('pageerror', e => errors.push(e.message));
   page.on('response', r => { if (r.status()>=400) errors.push(r.status() + ' ' + r.url()); });
   const locator = s => page.locator('#ov-' + s);
   const button = name => page.getByRole('button', {name,exact:true});
   const view = name => locator('views').getByRole('tab',{name});
   const ready = () => page.waitForSelector('#ov-search:enabled');
   const noOverflow = async () => assert(await page.evaluate(() =>
     document.documentElement.scrollWidth <= innerWidth+1), 'horizontal overflow at ' + width);
   const clickView = async name => {await view(name).click();await noOverflow();};
   const count = () => locator('results li').count();
   await page.goto(url);
   await ready();
   assert.deepEqual((await locator('views [role=tab]').allTextContents()).slice(0,2),['Network','Connections']);
   assert.equal(await view('Network').getAttribute('aria-selected'),'true');
   assert(await locator('atlas').isVisible());
   assert(await locator('map').isHidden());
   assert(await locator('results').isHidden());
   await noOverflow();
   if (out) {
     fs.mkdirSync(out,{recursive:true});
     await page.screenshot({path:out+'/network-'+width+'.png',fullPage:true});
   }
   const plotIds = await locator('plot button[data-id]').evaluateAll(nodes => nodes.map(n => n.dataset.id));
   const connected = new Set(graph.edges.flatMap(e => [e.source, e.target]));
   assert.deepEqual(plotIds.sort(), [...connected].sort());
   assert.equal(await locator('edges path').count(), graph.edges.length);
   for (const kind of ['method', 'context']) {
     assert.equal(await locator('edges path.ov-' + kind).count(), graph.edges.filter(e => e.kind === kind).length);
   }
   // Every node has its own hit target, including the package labels.
   const clear = await locator('plot').evaluate(plot => {
     const rect = plot.getBoundingClientRect();
     const boxes = [...plot.querySelectorAll('button[data-id]')].map(e => e.getBoundingClientRect());
     return boxes.every((a,i) => a.left >= rect.left && a.right <= rect.right &&
       a.top >= rect.top && a.bottom <= rect.bottom && boxes.slice(i+1).every(b =>
         a.left >= b.right || b.left >= a.right || a.top >= b.bottom || b.top >= a.bottom));
   });
   assert(clear, 'network nodes overlap or are clipped at ' + width);
   await locator('plot .ov-pkg img').evaluateAll(imgs => Promise.all(imgs.map(img => img.decode())));
   assert(await locator('plot .ov-pkg').evaluateAll(nodes => nodes.every(node =>
     [...node.querySelectorAll('img')].some(img => img.naturalWidth > 0 && img.clientWidth > 0))));
   const paper = locator('plot [data-id="pub-10.3390/cancers18203281"]');
   const pkg = locator('plot [data-id="sw-molpathR"]');
   const tip = locator('tip');
   const highlighted = () => locator('edges path.linked').count();
   await paper.hover();
   const info = await tip.innerText();
   for (const value of ['PemToxTrial', 'Christian Riedel', 'Cancers','2026','10.3390/cancers18203281']) {
     assert(info.includes(value),value);
   }
   assert.equal(await highlighted(), graph.edges.filter(e => e.source.endsWith('cancers18203281')).length);
   assert.equal(await locator('plot .ov-pkg.linked').count(),await highlighted());
   assert(await tip.evaluate(e=>{
     const r=e.getBoundingClientRect();
     return r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight;
   }));
   await page.keyboard.press('Escape');
   assert(await tip.isHidden());
   if (width < 600) {
     await paper.tap();
     assert.match(await tip.innerText(), /Tap again/);
     assert(await locator('atlas').isVisible());
     await paper.tap();
     assert(await locator('map').isVisible());
     assert.match(await locator('source').innerText(),/PemToxTrial/);
     await page.goBack();
     await locator('atlas').waitFor();
   } else {
     const box = await paper.boundingBox();
     await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
     await page.mouse.down();
     await page.mouse.move(box.x+85,box.y+12,{steps:5});
     await page.mouse.up();
     assert((await paper.boundingBox()).x > box.x+40);
     assert(await locator('map').isHidden());
     await locator('fit').click();
     assert(Math.abs((await paper.boundingBox()).x-box.x) < 1);
   }
   const field = locator('fields button').first();
   await field.click();
   assert.equal(await field.getAttribute('aria-pressed'), 'true');
   const fieldName = await field.innerText();
   const topic = graph.topics.research.find(t => t.label === fieldName);
   const papersInField = graph.nodes.filter(n => n.type === 'publication' && n.topics[0] === topic.slug);
   assert.equal(await highlighted(), graph.edges.filter(e => papersInField.some(n => n.id === e.source)).length);
   await field.click();
   assert.equal(await highlighted(), 0);
   await paper.hover();
   await locator('plus').click();
   for (let step = 0; step < 3; step++) {
     await locator('plus').click();
     assert(await locator('viewport').evaluate(v => {
       const a = v.querySelector('[data-id$="cancers18203281"]').getBoundingClientRect(), b = v.getBoundingClientRect();
       return v.scrollWidth > v.clientWidth && a.left >= b.left && a.right <= b.right &&
         a.top >= b.top && a.bottom <= b.bottom;
     }), 'zoom keeps selected paper visible');
   }
   await locator('fit').click();
   assert(await locator('viewport').evaluate(v => v.scrollWidth === v.clientWidth));
   await pkg.hover();
   assert.match(await tip.innerText(), /molpathR/);
   assert((await tip.innerText()).includes(graph.nodes.find(n=>n.id==='sw-molpathR').description));
   assert.equal(await highlighted(), graph.edges.filter(e => e.target === 'sw-molpathR').length);
   await pkg.click();
   assert.match(await locator('source').innerText(), /molpathR/);
   assert.equal(await view('Connections').getAttribute('aria-selected'),'true');
   assert(await locator('atlas').isHidden());
   await clickView('Network');
   await view('Network').press('ArrowRight');
   assert(await view('Connections').evaluate(el=>el===document.activeElement));
   await page.keyboard.press('Enter');
   assert.match(await locator('source').innerText(), /molpathR/);
   await clickView('Network');
   await paper.focus();
   await page.keyboard.press('ArrowRight');
   assert(!await paper.evaluate(el => el === document.activeElement));
   await page.keyboard.press('ArrowLeft');
   assert(await paper.evaluate(el => el === document.activeElement));
   await page.keyboard.press('Enter');
   assert.match(await locator('source').innerText(), /PemToxTrial/);
   await locator('lines path').first().waitFor({state:'attached'});
   assert.equal(await locator('lines path').count(),await locator('targets button').count());
   assert(await locator('plot').isHidden());
   assert(await locator('map').isVisible());
   if (out) await page.screenshot({path:out+'/map-'+width+'.png',fullPage:true});
   await clickView('Network');
   await locator('search').fill('PemToxTrial');
   assert.equal(await locator('plot button:visible').count(),4);
   await page.reload();await ready();
   assert.equal(await locator('plot button:visible').count(),4);
   await locator('search').fill('zzzz-no-such-entry');
   assert.match(await locator('results-status').innerText(),/No matching connections/);
   assert(await view('Connections').isDisabled());
   await locator('reset').click();
   assert.equal(await locator('plot button:visible').count(),connected.size);
   await locator('toggle').click();
   await page.getByLabel('First publication year').selectOption('2026');
   assert.equal(await locator('plot .ov-paper:visible').count(),graph.nodes.filter(n=>
     connected.has(n.id) && n.editions?.some(e=>e.year>=2026)).length);
   await locator('search').fill('molpathR');
   const recent = graph.edges.filter(e=>e.target==='sw-molpathR' &&
     graph.nodes.find(n=>n.id===e.source).editions.some(ed=>ed.year>=2026));
   assert.equal(await locator('plot .ov-paper:visible').count(),recent.length);
   await locator('reset').click();
   await clickView(/^All entries/);
   assert.equal(await count(),nodes_total);
   assert.equal(await locator('results .ov-result-authors').count(),publications);
   const ids = await locator('results li').evaluateAll(rows=>rows.map(r=>r.dataset.id));
   assert.equal(new Set(ids).size,nodes_total);
   const urls = await locator('results a[href^="https://doi.org/"]').evaluateAll(els=>
     els.filter(a=>a.closest('li').dataset.id.startsWith('pub-')).map(a=>a.href.toLowerCase()));
   assert.equal(urls.length,dois);
   assert.equal(new Set(urls).size,dois);
   await clickView(/^Publications/);
   assert.equal(await count(),publications);
   assert.doesNotMatch(await locator('results').innerText(),/Wehrmedizinische|Preprint|Conference (abstract|poster)|Research Square/i);
   for (const term of ['10.21203/rs.3.rs-11790408/v1','10.3205/19dkou460','10.48701/opus4-1012','10.13140/rg.2.2.26033.08806']) {
     await locator('search').fill(term);
     assert.equal(await count(),0);
   }
   await locator('search').fill('PemToxTrial');
   assert.equal(await count(),1);
   assert.match(await locator('results').innerText(),/Cancers/);
   await locator('results button').press('Enter');
   assert.match(await locator('source').innerText(),/PemToxTrial/);
   await locator('targets [data-id="sw-molpathR"]').click();
   assert.match(await locator('source').innerText(),/molpathR/);
   assert.match(await locator('targets').innerText(),/PemToxTrial/);
   await page.reload();await ready();
   assert.match(await locator('source').innerText(),/molpathR/);
   await locator('targets [data-id*="cancers18203281"]').press('Enter');
   assert.match(await locator('source').innerText(),/PemToxTrial/);
   await page.goBack();
   assert.match(await locator('source').innerText(),/molpathR/);
   await locator('sequence button').click();
   assert.equal(await count(),1);
   await locator('search').press('Escape');
   assert.equal(await count(),publications);
   await locator('search').fill('10.1201/9780429423482-83');
   assert.equal(await count(),1);
   assert.match(await locator('results').innerText(),/Book chapter/);
   assert.equal(await locator('results a[href^="https://doi.org/"]').count(),2);
   await locator('search').fill('zzzz-no-such-entry');
   assert.equal(await count(),0);
   assert.match(await locator('results-status').innerText(),/No matching/);
   await locator('reset').click();
   assert.equal(await count(),nodes_total);
   assert.equal(await locator('search').inputValue(),'');
   await clickView(/^R packages/);
   assert.equal(await count(),packages);
   await locator('search').fill('qviewparsR');
   assert.equal(await count(),1);
   assert.equal(await locator('results .ov-links a').count(),3);
   await locator('search').fill('infercalcR');
   await locator('results button').click();
   const before = await locator('targets').innerText();
   await locator('pager').getByText('Next').click();
   const after = await locator('targets').innerText();
   assert.notEqual(after,before);
   await page.reload();await ready();
   assert.equal(await locator('targets').innerText(),after);
   await page.locator('.cttir-mode-button').click();await page.locator('#cttir-mode-panel [data-bs-theme-value="dark"]').click();
   await noOverflow();
   await locator('reset').click();
   await clickView(/^Publications/);
   await locator('toggle').click();
   await locator('filters summary').filter({hasText:'Publication venues'}).click();
   await locator('filters button').filter({hasText:'Antioxidants (Basel, Switz'}).first().click();
   const matching=await count();
   assert(matching>0 && matching<publications);
   await page.reload();await ready();
   assert.equal(await count(),matching);
   await locator('reset').click();
   await page.goto(url+'?type=publication&from=2020&to=2019&q=neuro-regeneration');
   await ready();
   assert.equal(await count(),1);
   assert.equal(await page.getByLabel('First publication year').inputValue(),'2019');
   await page.goto(url+'?type=none'); await ready();
   assert.equal(await count(),0);
   await page.reload();await ready();
   assert.equal(await count(),0);
   await locator('reset').click();
   await locator('toggle').click();
   await locator('filters input[type=checkbox]').check();
   assert.equal(await count(), graph.stats.linked_publications+graph.stats.linked_packages);
   await noOverflow();
   assert.deepEqual(errors,[]);
   console.log('Passed overview at',width,'px');
   await context.close();
 }
 const page=await browser.newPage();
 await page.route('**/analytics.hellebo.de/**',route=>route.abort());
 for(const route of ['','impressum/','privacy/','publications/']){
   const response=await page.goto(base+route);
   assert.equal(response.status(),200,route);
 }
 await page.route('**/overview/graph.json*',route=>route.abort());
 await page.goto(base+'overview/');
 await page.getByText('The catalogue could not load.',{exact:false}).waitFor();
 assert(await page.locator('.ov-title a').first().isVisible());
 await browser.close();server.close();
})().catch(async e=>{console.error(e);if(browser) await browser.close();server.close();process.exitCode=1;});
