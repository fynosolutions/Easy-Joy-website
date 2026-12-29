// 官网价格 vs 收银系统(MenuSifu)正本。正本每次现读,读不到就红,不用旧价充数。
// 查:①菜单总页 + 12 个分类页每道菜的价、件数,连同给搜索引擎看的那份价 ②素食页 ③各页正文、图片说明、llms.txt 里写的 $ ④图片菜单上印的价(抄在 printed-menus.json)
// 用法: node verify/check-prices.mjs    (POS_DIR=放正本读取脚本的文件夹,默认主仓 restaurant/easyjoy-020-verify,不进本公开仓)
import {spawnSync} from 'node:child_process'; import {createHash} from 'node:crypto'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import {site,context,finish,chromium,NBSP} from './lib.mjs'; import {slug} from '../lib/site.mjs';
const DIR = process.env.POS_DIR || path.join(os.homedir(),'Desktop/CC-Max-2026/restaurant/easyjoy-020-verify'), json = f => JSON.parse(fs.readFileSync(f,'utf8'));
const fail = [], usd = p => p==null ? '无' : '$'+Number(p).toFixed(2), same = (a,b) => Math.abs(a-b)<0.005, pc = s => +(/\((\d+)\s*(?:pc|\))/i.exec(s)?.[1] || /^(\d+)\s*(?:pc|pieces|skewers)\b/i.exec(s)?.[1] || 0);

const r = spawnSync('python3',[path.join(DIR,'read_pos.py')],{encoding:'utf8',timeout:90000,maxBuffer:64e6});
let pos; try { if (r.status===0) pos = JSON.parse(r.stdout); } catch {}
if (!pos) finish('PRICES',[`正本 | 收银系统没能现读,价格这次不算查过:${(r.stderr||r.error?.message||'没有输出').trim().split('\n').at(-1)}`]);
console.log(`  正本:收银系统 ${pos.readAt} 现读,线上菜单 ${pos.online.filter(i=>!i.off).length} 道在卖,堂食最近 ${pos.days} 天实收 ${pos.dinein.length} 种`);
const byId = new Map(pos.online.map(i=>[i.id,i])), dine = (n,s) => pos.dinein.filter(x=>x.name.toLowerCase()===n.toLowerCase() && (!s || x.size.toLowerCase()===s.toLowerCase()));
// 堂食核心价:名字在收银里变了就找不到,会红,不会悄悄跳过
const CORE = {}; for (const [k,n] of Object.entries({classic:'AYCE $28',premium:'AYCE $43',lunch:'hotpot lunch',set2:'Two-Person Set',set4:'Four-Person Set',upcharge:'Wagyu Beef'})) { const d = dine(n)[0]; if (d) CORE[k] = d.price; else fail.push(`正本 | 收银最近 ${pos.days} 天的堂食单里找不到「${n}」,是改名、停卖还是涨价了,先去问清`); }

// ── 官网:读浏览器里渲染出来的页面 ──
const {base,close} = await site(4300+process.pid%300), routes = [...(await (await fetch(base+'/sitemap.xml')).text()).matchAll(/<loc>https?:\/\/[^/]+([^<]*)/g)].map(m=>m[1]);
const b = await chromium.launch(); let dishes = [], veg = [], copy = [];
try {
  const c = await context(b,{reducedMotion:'reduce'}), q = [...routes];
  await Promise.all([1,2,3,4].map(async()=>{ const p = await c.newPage(); for (let u; (u=q.shift())!==undefined;) { await p.goto(base+u,{waitUntil:'domcontentloaded'});
    const d = await p.evaluate(()=>{ const t = e => e?.textContent.replace(/\s+/g,' ').trim()||'', ld = [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap(s=>JSON.parse(s.textContent)['@graph']), offers = {};
      for (const m of ld.filter(x=>x['@type']==='Menu')) for (const s of m.hasMenuSection) for (const i of s.hasMenuItem) if (i.url && i.offers) offers[i.url.split('#')[1]] = +i.offers.price;
      const dishes = [...document.querySelectorAll('article.dish')].map(e=>({id:e.id,name:t(e.querySelector('.dish-title')||e.querySelector('h3')?.firstChild),portion:t(e.querySelector('.portion')),price:t(e.querySelector('.price')),all:t(e),ld:offers[e.id]}));
      const veg = [...document.querySelectorAll('.veg-menu li')].map(e=>({name:t(e.querySelector('.veg-dish').firstChild),detail:t(e.querySelector('small')),price:t(e.querySelector('.veg-price'))}));
      const faq = ld.filter(x=>x['@type']==='FAQPage').flatMap(x=>x.mainEntity.map(y=>y.name+' '+y.acceptedAnswer.text)); const alts = [...document.querySelectorAll('img[alt]')].map(i=>i.alt), metas = [...document.querySelectorAll('meta[name=description],meta[property^="og:"]')].map(m=>m.content);
      const body = document.body.cloneNode(true); body.querySelectorAll('script,style,article.dish,.veg-menu,.review-card').forEach(e=>e.remove()); body.querySelectorAll('p,h1,h2,h3,li,dt,dd,br,figcaption,summary,article,div').forEach(e=>e.append(' ¶ '));   // 客人评价里的钱数不是我们的价
      return {dishes,veg,copy:[document.title,...metas,...faq,...alts,body.textContent].map(x=>x.replace(/\s+/g,' '))}; });
    dishes.push(...d.dishes.map(x=>({...x,page:u}))); veg.push(...d.veg); copy.push(...d.copy.map(x=>[u,NBSP(x)])); } }));
  copy.push(['/llms.txt',NBSP(await (await fetch(base+'/llms.txt')).text())]);
} finally { await b.close(); close(); }

// ① 菜单:官网条目 → 收银菜号(仓里本来就有的对应表)
const menu = json('content/menu.json'), src = new Map(json('content/menu-source-assets.json').items.map(x=>[`dish-${slug(x.category)}-${x.itemIndex+1}`,x])); let compared = 0; const sold = new Set(), used = new Set(), MEAT = ['pork','chicken','beef','lamb','shrimp','fish','crab','squid','duck','liver','gizzard','vegetable'];
for (const x of dishes) { const s = src.get(x.id), i = s && byId.get(s.sourceItemId), at = `${x.page}「${NBSP(x.name)}」`, price = +x.price.replace('$','');
  if (!s) { fail.push(`价格 | ${at} 没有对应的收银菜号;新菜要在 content/menu-source-assets.json 补 sourceItemId`); continue; } used.add(s.sourceItemId);
  if (!i || i.off) { fail.push(`价格 | ${at} 收银线上菜单里已经没有这道(菜号 ${s.sourceItemId})`); continue; }
  compared++; const ps = i.sizes.map(z=>z[1]), lo = Math.min(...ps), hi = Math.max(...ps); if (i.soldOut && !/sold out/i.test(x.all)) sold.add(x.name);
  if (!same(price,lo)) fail.push(`价格 | ${at} | 官网 ${usd(price)} | 收银 ${usd(lo)}(${i.name})`);
  else if (!same(lo,hi) && !x.all.includes(usd(hi))) fail.push(`价格 | ${at} | 官网只写 ${usd(price)} | 收银里 ${i.sizes.filter(z=>!same(z[1],lo)).map(z=>z[0]+' '+usd(z[1])).join('、')}`);
  if (!same(x.ld??-1,price)) fail.push(`价格 | ${at} 给搜索引擎看的价 ${usd(x.ld)} 和页面上 ${usd(price)} 不一样`);
  if (pc(x.portion) && pc(i.name) && pc(x.portion)!==pc(i.name)) fail.push(`件数 | ${at} | 官网 ${x.portion} | 收银 ${i.name}`);
  const w = n => MEAT.filter(m=>n.toLowerCase().includes(m)), a = w(x.name), z = w(i.name); if (a.some(m=>!z.includes(m)) && z.some(m=>!a.includes(m))) fail.push(`菜名 | ${at} | 收银写的是 ${i.name}`); }
const want = menu.categories.filter(c=>!c.isRecommendationGroup).reduce((n,c)=>n+c.items.length,0)*2; if (dishes.length!==want) fail.push(`价格 | 菜单上读到 ${dishes.length} 条,应该是 ${want} 条(总页和分类页各一遍),页面结构可能变了`);

// ② 素食页
const VEG = {'Fried Vegetable Spring Rolls':3331,'Mixed Vegetable Rice Noodle Roll':3068,'Vegetarian Buns':3071,'Sweet Potato Flaky Pastry Pie':3048,'Grilled Chinese Chives':3087,'Vegetable Fried Rice':3053,'Vegetable Chow Mein':3060,'Vegetarian Mushroom Mini Hot Pot':3140,'Vegetable Malatang Combo':3100};
for (const x of veg) { const i = byId.get(VEG[x.name]); if (!i || i.off) { fail.push(`价格 | /vegetarian/「${x.name}」收银里找不到;新菜在 verify/check-prices.mjs 的 VEG 补菜号`); continue; } compared++; const p = +x.price.replace('$',''); if (!same(p,i.sizes[0][1])) fail.push(`价格 | /vegetarian/「${x.name}」| 官网 ${usd(p)} | 收银 ${usd(i.sizes[0][1])}(${i.name})`); if (pc(x.detail) && pc(i.name) && pc(x.detail)!==pc(i.name)) fail.push(`件数 | /vegetarian/「${x.name}」| 官网 ${x.detail} | 收银 ${i.name}`); }
if (veg.length<9) fail.push(`价格 | 素食页只读到 ${veg.length} 道带价的菜(平时 9 道)`);

// ③ 正文里的 $:只能是收银里真在收的堂食价、汤底外卖价;写 Classic / Premium 的必须对上各自那一档
const broth = byId.get(3317)?.sizes[0][1], OKAY = [...Object.values(CORE),broth], CTX = [[/\$(\d+(?:\.\d\d)?)(?=(?: per person)? (?:Classic|\(Monday to Friday))/g,CORE.classic,'$28 那档'],[/\$(\d+(?:\.\d\d)?)(?=(?: per person)? (?:Premium|\(all day))/g,CORE.premium,'$43 那档'],[/lunch (?:hot pot )?set is \$(\d+(?:\.\d\d)?)/gi,CORE.lunch,'午市套餐'],[/Lunch Special \$(\d+(?:\.\d\d)?)/g,CORE.lunch,'午市套餐'],[/2-person \$(\d+(?:\.\d\d)?)/g,CORE.set2,'双人套餐'],[/4-person \$(\d+(?:\.\d\d)?)/g,CORE.set4,'四人套餐']]; let inCopy = 0;
for (const [u,t0] of copy) { const t = t0.replace(/\$[\d.]+(?= per pound for leftovers)/g,'');   // 剩菜 $13.99/磅收银里没有单独的品项
  for (const m of t.matchAll(/\$(\d+(?:\.\d\d)?)/g)) { inCopy++; if (!OKAY.some(p=>same(p,+m[1]))) fail.push(`价格 | ${u} 正文写了 ${m[0]},收银里没有这个价:「${t.slice(Math.max(0,m.index-30),m.index+30).replace(/ ¶ /g,' ').trim()}」`); }
  for (const [re,p,n] of CTX) for (const m of t.matchAll(re)) if (p!=null && !same(+m[1],p)) fail.push(`价格 | ${u} ${n}写成 $${m[1]},收银 ${usd(p)}`); }
if (inCopy<60) fail.push(`价格 | 各页正文只找到 ${inCopy} 处价格(平时约 90),页面结构可能变了`);

// ④ 图片菜单
// 收银标价:名字要一样,只多出括号或葡萄品种也算(「Cloudy Bay(Sauvignon Blanc)」)
const tag = (n,s) => pos.tags.find(x=>(!s || x.size.toLowerCase()===s.toLowerCase()) && x.name.replace(/\(.*\)$|\s+Cabernet Sauvignon$/i,'').toLowerCase()===n.replace(/\s+Cabernet Sauvignon$/i,'').toLowerCase()), tagOff = new Set(); let printed = 0, byTag = 0; const noPos = []; const bare = n => n.replace(/\(\d+\s*(?:pc)?\)/i,'').trim().toLowerCase();
for (const g of json('verify/printed-menus.json').images) { for (const [f,sha] of Object.entries(g.files)) { const now = fs.existsSync(f) ? createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0,16) : ''; if (now!==sha) fail.push(`图片菜单 | ${f} 换过图了:看新图把价抄进 verify/printed-menus.json,再更新 sha`); }
  for (const x of g.items) { let p, n; if (x.id) { const i = byId.get(x.id), z = i && (x.size ? i.sizes.find(y=>y[0]===x.size) : i.sizes[0]); if (!z) { fail.push(`图片菜单 | ${g.title}「${x.name}」收银里找不到(菜号 ${x.id})`); continue; } p = z[1]; n = i.name;
      const dn = pos.dinein.filter(y=>bare(y.name)===bare(n)).map(y=>pc(y.name)).filter(Boolean), cnt = dn.length ? dn : [pc(n)].filter(Boolean); if (x.pc && cnt.length && !cnt.includes(x.pc)) fail.push(`件数 | 图片菜单 ${g.title}「${x.name}」| 图上 ${x.pc} 件 | 收银 ${cnt[0]} 件(${n})`); }   // 堂食菜单对堂食的件数
    else { const y = dine(x.dine,x.size)[0], g = tag(x.dine,x.size); if (y && g && !same(y.price,g.price)) tagOff.add(`${x.name} 实收 ${usd(y.price)}、标价 ${usd(g.price)}`); const z = y || g; if (!z) { noPos.push(x.name); continue; } if (!y) byTag++; p = z.price; n = z.name; }   // 最近没卖出过的(多半是酒)对收银里的标价
    printed++; if (!same(x.price,p)) fail.push(`价格 | 图片菜单 ${g.title}「${x.name}」| 图上 ${usd(x.price)} | 收银 ${usd(p)}(${n})`); } }
if (printed<100) fail.push(`图片菜单 | 只比到 ${printed} 条(平时 120 以上)`);
const extra = pos.online.filter(i=>!i.off && !i.soldOut && !used.has(i.id)).map(i=>i.name);
console.log(`  官网读到 ${dishes.length} 条菜 + 素食页 ${veg.length} 条,和收银比了 ${compared} 条;正文 ${inCopy} 处价格;图片菜单比了 ${printed} 条,其中 ${byTag} 条最近没卖出、对的是收银标价,两样都没有的 ${noPos.length} 条${process.env.LIST?':'+noPos.join('、'):''}`);
console.log(`  只提醒、不算错的正本差异:收银标了卖完但官网没标 ${sold.size} 道(${[...sold].join('、')||'无'});收银在卖、官网没列 ${extra.length} 道${process.env.LIST?':'+extra.join('、'):'(LIST=1 看名单)'};收银标价和实收不一样 ${tagOff.size} 个(${[...tagOff].join('、')||'无'})`);
finish('PRICES',fail);
