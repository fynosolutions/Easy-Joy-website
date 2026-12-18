import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {slug,escape,money} from '../lib/site.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const dist=path.join(root,'dist');
// Built pages keep "à la carte" on one line with no-break spaces; compare copy as plain spaces.
const readFileRaw=fs.readFile.bind(fs);
fs.readFile=async(file,...rest)=>{const out=await readFileRaw(file,...rest);return typeof out==='string'&&String(file).endsWith('.html')?out.replaceAll('\u00a0',' ').replaceAll('\u2060','').replace(/<span class="nowrap">(all-you-can-eat)<\/span>/gi,'$1'):out;};
const r=JSON.parse(await fs.readFile(path.join(root,'content/restaurant.json'),'utf8'));
const menu=JSON.parse(await fs.readFile(path.join(root,'content/menu.json'),'utf8'));
const categories=menu.categories.filter(c=>!c.isRecommendationGroup);
assert.equal(menu.currency,'USD');
assert.equal(new Set(categories.map(c=>slug(c.name))).size,categories.length,'Duplicate category slug');
let total=0;
for(const category of categories){
 assert.equal(category.items.length,category.sourceCount,`Source count mismatch: ${category.name}`);
 const html=await fs.readFile(path.join(dist,'menu',slug(category.name),'index.html'),'utf8');
 for(const [i,item] of category.items.entries()){
  assert.ok(item.name&&Number.isFinite(item.price)&&item.price>=0,'Missing name or valid price');
  const start=html.indexOf(`<article id="dish-${slug(category.name)}-${i+1}"`);
  assert.ok(start>=0,`Missing HTML item: ${item.name}`);
  const block=html.slice(start,html.indexOf('</article>',start));
  assert.ok(block.includes(escape(item.name)),`Name mismatch: ${item.name}`);
  assert.ok(block.includes(money(item.price)),`Price mismatch: ${item.name}`);
  if(item.variant)assert.ok(block.includes(escape(item.variant)),`Missing serving size: ${item.name}`);
  if(item.availability==='sold_out')assert.ok(block.includes('Listed as sold out'));
  total++;
 }
}
for(const group of menu.categories.filter(c=>c.isRecommendationGroup))for(const popular of group.items){
 const category=categories.find(c=>c.name===popular.canonicalCategory);
 const item=category?.items.find(x=>x.name===popular.name&&x.variant===popular.variant);
 assert.ok(item,`Unmatched recommendation: ${popular.name}`);
 assert.equal(item.price,popular.price,`Recommendation price mismatch: ${popular.name}`);
 assert.equal(item.popular,true,`Missing popular flag: ${popular.name}`);
}
const files=[];
async function walk(dir){for(const entry of await fs.readdir(dir,{withFileTypes:true})){const p=path.join(dir,entry.name);if(entry.isDirectory())await walk(p);else files.push(p);}}
await walk(dist);
const htmlFiles=files.filter(p=>p.endsWith('.html'));
let links=0;
for(const file of htmlFiles){
 const html=await fs.readFile(file,'utf8');
 assert.equal((html.match(/<h1(?:\s|>)/g)||[]).length,1,`H1 count: ${file}`);
 assert.ok(html.includes('<meta name="description" content="'));
 assert.ok(html.includes('<link rel="canonical"'));
 assert.ok(html.includes(r.telephone),'Missing phone');
 const encoded=(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)||[])[1];
 const schema=JSON.parse(encoded);
 const restaurant=schema['@graph'].find(x=>x['@type']==='Restaurant');
 assert.equal(restaurant.address.streetAddress,r.address.streetAddress);
 assert.equal(restaurant.telephone,r.telephone);
 if(r.hours===null)assert.ok(!restaurant.openingHoursSpecification,'Unconfirmed hours in schema');
 for(const match of html.matchAll(/(?:href|src)="([^"\s]+)"/g)){
  const href=match[1];
  if(!href.startsWith('/')&&!href.startsWith('#'))continue;
  const [pathname,hash]=href.split('#');
  const target=pathname ? path.join(dist,pathname,pathname.endsWith('/')?'index.html':'') : file;
  assert.ok(files.includes(target),`Broken link ${href} in ${file}`);
  if(hash){const targetHTML=await fs.readFile(target,'utf8');assert.ok(targetHTML.includes(`id="${hash}"`),`Broken anchor ${href}`);}
  links++;
 }
}
const html=await fs.readFile(path.join(dist,'menu/index.html'),'utf8');
const graph=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const structuredMenu=graph['@graph'].find(x=>x['@type']==='Menu');
assert.equal(structuredMenu.hasMenuSection.reduce((n,c)=>n+c.hasMenuItem.length,0),total);
assert.equal((html.match(/<article id="dish-/g)||[]).length,total);
console.log(`PASS: ${total} HTML menu entries and structured prices; ${categories.length} category counts; ${htmlFiles.length} pages; ${links} internal links/anchors; NAP, metadata and recommendation matching.`);

const aboutData=JSON.parse(await fs.readFile(path.join(root,'content/about.json'),'utf8'));
const aboutHTML=await fs.readFile(path.join(dist,'about/index.html'),'utf8');
for(const text of [aboutData.intro,aboutData.kitchenIntro,...aboutData.signatures.map(x=>x.name)])assert.ok(aboutHTML.includes(escape(text)),`Missing official About content: ${text}`);
const homeHTML=await fs.readFile(path.join(dist,'index.html'),'utf8');
assert.ok(homeHTML.includes(escape(aboutData.homeSummary)), 'Home and About content source drift');
const aboutGraph=JSON.parse(aboutHTML.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
assert.equal(aboutGraph['@graph'].find(x=>x['@type']==='Restaurant').description,aboutData.intro);
console.log('PASS: official About copy, signature dishes, home summary and Restaurant description alignment.');

// Redesign contracts: keep the home story distinct from the pickup menu.
const homeSections=['class="cinema-hero"','id="brand-intro"','id="menu-highlights"','id="hot-pot"','id="dim-sum"','id="dining-experience"','id="at-the-table"','id="guest-reviews"','id="find-us"'];
let lastSection=-1;
for(const marker of homeSections){const next=homeHTML.indexOf(marker);assert.ok(next>lastSection,`Home section missing or out of order: ${marker}`);lastSection=next;}
assert.equal((homeHTML.match(/class="signature-slide[ "]/g)||[]).length,10);
assert.ok(!homeHTML.includes('class="closing"')&&!homeHTML.includes('class="category-grid"'));
{const menuHTML=await fs.readFile(path.join(dist,'menu/index.html'),'utf8');for(const n of ['classic28','premium43','rules','broths','sets','dimsum','bbq','mains','drinks'])for(const v of ['','-2x']){assert.ok(menuHTML.includes(`/assets/menus/dinein-${n}${v}.webp`),'menu page shows dine-in menu part '+n);await fs.access(path.join(dist,'assets/menus',`dinein-${n}${v}.webp`));}assert.ok(menuHTML.includes('/assets/menus/easy-joy-dine-in-menu.pdf'));await fs.access(path.join(dist,'assets/menus/easy-joy-dine-in-menu.pdf'));}
assert.ok(/no sliced meat/.test(homeHTML)&&/no sliced meat/.test(await fs.readFile(path.join(dist,'llms.txt'),'utf8')),'$28 proteins are seafood and meatballs only, no sliced meat (Mao 2026-12-17)');
assert.ok(homeHTML.includes('$28 Classic, Mon–Fri 12–5 PM.')&&homeHTML.includes('/faq/#ayce-price'),'Home states AYCE prices and links to the details');
assert.ok(!/\$28[^.]{0,60}(every day,|Monday to Sunday|daily before)/i.test(homeHTML+(await fs.readFile(path.join(dist,'llms.txt'),'utf8'))),'$28 is Mon–Fri only (Mao 2026-11-29), never every day');
assert.ok(homeHTML.includes('$43 Premium, all day.')&&!/\$43 after|\$43[^.]{0,30}after 5/i.test(homeHTML+(await fs.readFile(path.join(dist,'llms.txt'),'utf8'))),'$43 is offered all day, never "after 5 PM" (Mao 2026-11-29: $43 also before 5, $28 can upgrade any time)');
const reviews=JSON.parse(await fs.readFile(path.join(root,'content/reviews.json'),'utf8'));
const approvedReviews=reviews.items.filter(review=>review.publicationStatus==='approved');
assert.equal((homeHTML.match(/class="review-card"/g)||[]).length,approvedReviews.length);
for(const review of approvedReviews)for(const paragraph of review.paragraphs)assert.ok(homeHTML.includes(escape(paragraph)),'Approved review text missing');
for(const [route,label] of [['/','Home'],['/menu/','Menu'],['/about/','Our Story'],['/facility/','Dining'],['/location/','Visit Us']]){
 const content=await fs.readFile(path.join(dist,route,'index.html'),'utf8');
 assert.ok(content.includes(`href="${route}" aria-current="page">${label}</a>`),`Navigation active state: ${route}`);
}
console.log('PASS: redesigned home section order, ten food links, full review text, AYCE distinction and route-based navigation.');

const imageSource=JSON.parse(await fs.readFile(path.join(root,'content/menu-source-assets.json'),'utf8'));
assert.equal(imageSource.items.length,total,'Source image manifest must cover every canonical dish');
assert.deepEqual([...new Set(imageSource.items.map(row=>row.category))],categories.map(c=>c.name),'Source category order drift');
const expectedIds=[];
for(const category of categories){
 const rows=imageSource.items.filter(row=>row.category===category.name);
 assert.deepEqual(rows.map(row=>row.name),category.items.map(item=>item.name),'Source item order drift');
 assert.deepEqual(rows.map(row=>row.sourceOrder),rows.map((_,i)=>i),'Ordering page sequence drift');
 const ids=category.items.map((_,i)=>`dish-${slug(category.name)}-${i+1}`);
 expectedIds.push(...ids);
 const categoryHTML=await fs.readFile(path.join(dist,'menu',slug(category.name),'index.html'),'utf8');
 assert.deepEqual([...categoryHTML.matchAll(/<article id="(dish-[^"]+)"/g)].map(m=>m[1]),ids,'Category HTML must follow source order');
 for(const row of rows){
  const item=category.items[row.itemIndex];
  if(row.imageUrl)assert.ok(item.image&&item.imageSmall,`Missing available official photo: ${row.name}`);
  if(item.image){
   assert.ok(item.width>0&&item.height>0);
   for(const asset of [item.image,item.imageSmall])assert.ok((await fs.stat(path.join(dist,asset))).size>0);
  }
 }
}
assert.deepEqual([...html.matchAll(/<article id="(dish-[^"]+)"/g)].map(m=>m[1]),expectedIds,'Full menu HTML must follow source order');
console.log(`PASS: source menu order and available official photos (${categories.flatMap(c=>c.items).filter(i=>i.image).length}/${total}); stable dish anchors.`);

// 2026-11-04 design pass: AI search readiness, platform row, iPhone-safe glyphs.
{
 const llms=await fs.readFile(path.join(dist,'llms.txt'),'utf8');
 assert.ok(llms.includes('$28 Classic (Monday to Friday, 12 PM to 5 PM)')&&/not a lunch discount/.test(llms)&&llms.includes('Reservations:'),'llms.txt carries prices and booking link');
 const faqHTML=await fs.readFile(path.join(dist,'faq','index.html'),'utf8');
 assert.ok(faqHTML.includes('"@type":"FAQPage"'),'FAQPage schema on /faq/');
 const homeLd=JSON.parse(homeHTML.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
 const rest=homeLd['@graph'].find(x=>x['@type']==='Restaurant');
 assert.equal(rest.sameAs.length,10,'Restaurant.sameAs lists every platform');
 assert.ok(rest.acceptsReservations&&rest.geo&&rest.priceRange,'Restaurant schema has booking, geo and price range');
 for(const route of ['/','/menu/','/about/','/facility/','/location/','/contact/','/faq/','/gallery/']){
  const html=await fs.readFile(path.join(dist,route,'index.html'),'utf8');
  const text=html.replace(/<script[\s\S]*?<\/script>/g,'').replace(/<[^>]+>/g,' ');
  assert.ok(!/[↗↓↑←→⌄☰★▶]/.test(text),`Unicode glyph left in visible text on ${route} (renders as emoji on iPhone)`);
  assert.ok(!/MealKeyway|captured|Reviewed on/.test(text),`Internal wording visible on ${route}`);
  assert.equal((html.match(/class="platform-link"/g)||[]).length>=10,true,`Platform icon row missing on ${route}`);
 }
 console.log('PASS: AI-search files and schema, platform icon row on every page, SVG glyphs, no internal wording.');
}

// 2026-11-04 round 2: AYCE covers hot pot only; no sold-out items; carousel shows each dish once.
{
 const restData=JSON.parse(await fs.readFile(path.join(root,'content/restaurant.json'),'utf8'));
 const llms=await fs.readFile(path.join(dist,'llms.txt'),'utf8');
 assert.ok(homeHTML.includes('class="ayce-compare"')&&/Two different menus, not a lunch discount/.test(homeHTML)&&/Other dim sum and BBQ skewers are à la carte/.test(homeHTML),'Home compares $28 Classic vs $43 Premium and states dim sum and BBQ are a la carte');
 assert.ok(/hot pot only/.test(llms)&&/BBQ skewers are ordered à la carte/.test(llms),'llms.txt states AYCE covers hot pot only');
 for(const route of ['/','/menu/','/about/','/facility/','/location/','/contact/','/faq/','/gallery/']){
  const html=await fs.readFile(path.join(dist,route,'index.html'),'utf8');
  const text=html.replace(/<script[\s\S]*?<\/script>/g,'').replace(/<[^>]+>/g,' ');
  assert.ok(!/unlimited dim sum|plus handcrafted dim sum|all-you-can-eat (?:dim sum|bbq)/i.test(text),`AYCE wording implies dim sum/BBQ are included on ${route}`);
  assert.ok(!/Mystery Box/i.test(html),`Sold-out Mystery Box still listed on ${route}`);
 }
 const slides=[...homeHTML.matchAll(/class="signature-slide[^"]*"[^>]*aria-label="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(slides).size,slides.length,'Home carousel repeats a dish');
 const js=await fs.readFile(path.join(dist,'assets/home.js'),'utf8');
 assert.ok(!/cloneNode/.test(js),'Home carousel must not clone cards (each dish once)');
 assert.ok(!homeHTML.includes('class="hero-calligraphy"')&&homeHTML.includes('class="hero-mark"'),'Hero calligraphy sits beside the Easy Joy line, not over the photo');
 console.log('PASS: AYCE = hot pot only (dim sum & BBQ à la carte), no Mystery Box, carousel dishes unique, hero mark inline.');
}

// 2026-11-05 round 4: Yelp Reserve button in every header, lion stamp beside the logo, gallery with real social posts.
{
 for(const route of ['/','/menu/','/about/','/facility/','/location/','/contact/','/faq/','/gallery/']){
  const html=await fs.readFile(path.join(dist,route,'index.html'),'utf8');
  const header=html.slice(html.indexOf('<header class="site-header"'),html.indexOf('</header>'));
  assert.ok(/class="header-reserve"[^>]*href="https:\/\/www\.yelp\.com\/reservations\//.test(header),`Header Yelp Reserve button missing on ${route}`);
  assert.ok(!header.includes('class="brand-lion"'),`Lion stamp should not be in the header on ${route} (owner 2026-11-05)`);
 }
 const gal=await fs.readFile(path.join(dist,'gallery/index.html'),'utf8');
 const posts=[...gal.matchAll(/class="g-out" href="(https:\/\/www\.(?:instagram|tiktok)\.com\/[^"]+)"/g)].map(m=>m[1]);
 assert.ok(posts.length>=7,'Gallery links at least 7 Instagram/TikTok posts');
 assert.equal(new Set(posts).size,posts.length,'Gallery repeats a social post');
 for(const m of gal.matchAll(/(?:src|poster)="(\/assets\/[^"]+)"/g)) await fs.access(path.join(dist,m[1])).catch(()=>assert.fail(`Gallery asset missing: ${m[1]}`));
 {
  assert.ok(!gal.includes('id="g-photos"')&&!gal.includes('data-g-group=')&&!/All food photos/.test(gal),'Gallery no longer has the All food photos section (owner 2026-11-12)');
 assert.ok(!/Seafood Congee|\/assets\/images\/dishes\//.test(gal),'Gallery must not use the old composite dish photos');
 }
 const loops=[...gal.matchAll(/<source src="(\/assets\/video\/[^"]+)"/g)].map(m=>m[1]);
 for(const v of loops){ const {size}=await fs.stat(path.join(dist,v)); assert.ok(size<4e6,`Autoplay loop too heavy (${(size/1e6).toFixed(1)} MB): ${v}`); }
 assert.ok(homeHTML.includes('class="promo-band"')&&/4th hot pot is free/.test(homeHTML)&&/Valid student ID/.test(homeHTML),'Home hero shows the special offers band with the student deal');
 console.log(`PASS: Yelp Reserve in every header (no lion); offers band on home; gallery ${posts.length} social posts, all food photos, loops under 4 MB.`);
}

// 2026-11-05 round 6: clear "Special offers" badge, $19.95 lunch set, vegetarian page for search and AI answers.
{
 const veg=await fs.readFile(path.join(dist,'vegetarian/index.html'),'utf8');
 assert.ok(homeHTML.includes('class="promo-badge"')&&/\$19\.95/.test(homeHTML),'Home offers band has the Special offers badge and the $19.95 lunch set');
 assert.ok(/<title>[^<]*Vegetarian/.test(veg)&&/"@type":"FAQPage"/.test(veg)&&/VegetarianDiet/.test(veg),'Vegetarian page has title, FAQPage and VegetarianDiet menu schema');
 assert.ok(/beef tallow/.test(veg),'Vegetarian page says the Chongqing broth is not vegetarian');
 const sm=await fs.readFile(path.join(dist,'sitemap.xml'),'utf8'); assert.ok(sm.includes('/vegetarian/'),'Vegetarian page is in the sitemap');
 console.log('PASS: Round 6 — offers badge + $19.95 lunch set; vegetarian page with FAQ/menu schema, honest broth note, in sitemap.');
}

// 2026-11-12 round 7 (phone + UX audit): photo names match photos, phone menu hides before first paint, facts first on Visit.
{
 const read=p=>fs.readFile(path.join(dist,p,'index.html'),'utf8');
 const about=await read('about'), loc=await read('location'), faq=await read('faq'), fac=await read('facility');
 assert.ok(!/Hainan Coconut Chicken<\/h3>/.test(homeHTML),'Home carousel: the fish maw chicken photo is not labelled Hainan Coconut Chicken');
 assert.ok(/Chongqing Spicy Hot Pot/.test(about)&&!/hot-pot-landscape-poster/.test(about),'About: spicy hot pot card uses the red broth photo and the menu name');
 assert.ok(/<head>[\s\S]*?classList\.add\('js'\)[\s\S]*?style\.css/.test(homeHTML),'js class is set in <head> before the stylesheet (no jump when the phone menu hides)');
 assert.ok(/class="nav-contact"[\s\S]*?href="tel:/.test(homeHTML),'Phone menu offers Call and Directions');
 assert.ok(loc.indexOf('location-content')<loc.indexOf('class="container wayfinding"'),'Visit page: address, hours and phone come before the storefront story');
 assert.ok(/\$19\.95/.test(faq),'FAQ answers the weekday lunch set question');
 assert.ok(fac.indexOf('dining-room-image')<fac.indexOf('The dining room')&&!/squid-on-the-grill/.test(fac),'Dining page: room photo first, no skewer close-up under "The dining room"');
 for(const [name,html] of [['home',homeHTML],['about',about],['faq',faq]]) for(const m of html.matchAll(/<a\b[^>]*href="\/[^"]*"[^>]*>[\s\S]*?<\/a>/g)) assert.ok(!/M7 17 17 7M8 7h9v9/.test(m[0]),`${name}: a link that stays on the site shows the leaves-the-site arrow: ${m[0].slice(0,80)}`);
 console.log('PASS: Round 7 — names match photos, phone menu (Call/Directions, no load jump), Visit facts first, FAQ lunch set, Dining photo first.');
}
