// 像客人一样走一遍:①每页 × 4 种屏幕:破图、横向溢出、404、报错 ②每个按钮的文字和去向 ③手机和电脑各走一趟并截图录屏:首页(午市弹窗)→菜单→点单→订位→地址电话营业时间 ④外部链接真的打开 ⑤营业时间和 Google 商家页对
// Yelp、TripAdvisor、Uber Eats 走数据接口看,不用这台 Mac 连着开:会被拦,而这台 Mac 平时还要登 Yelp 给店里回评论、管订位
// 用法: node verify/check-walk.mjs    (VERIFY_BASE=网址 测线上;EVIDENCE=目录 存截图和录屏,不给就只查不存)
import fs from 'node:fs'; import path from 'node:path'; import {webkit,devices} from 'playwright'; import {site,context,finish,chromium,truth,NBSP} from './lib.mjs';
// 第二份事实:故意不从 content/restaurant.json 读,那边改错这里会红。店里真改了,两边一起改
const FACT = {address:'145 Mulberry St, New York, NY 10013', phone:'(929) 243-6130', tel:'19292436130', hours:'Mon - Sun: 10:00 AM - 10:30 PM', opens:'10:00', closes:'22:30',
  order:'https://order.mealkeyway.com/customer/release/index?mid=35554f7339436751782f466c5152626a423569654a773d3d#/main', reserve:'https://www.yelp.com/reservations/easy-joy-dim-sum-and-ayce-hot-pot-new-york', lunch:/Mon–Fri · 11 AM–4 PM/};
const EV = process.env.EVIDENCE; if (EV) fs.mkdirSync(EV,{recursive:true});
const {base,close} = await site(4600+process.pid%300), fail = [], warn = [], ok = (c,m) => { if (!c) fail.push(m); }, digits = s => s.replace(/\D/g,'');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const cr = await chromium.launch(), wk = await webkit.launch(), routes = [...(await (await fetch(base+'/sitemap.xml')).text()).matchAll(/<loc>https?:\/\/[^/]+([^<]*)/g)].map(m=>m[1]), PAGES = [...routes,'/no-such-page/'];
const small = {...devices['Pixel 5'],viewport:{width:360,height:740},screen:{width:360,height:740}};
const SCREENS = [['iPhone 390',wk,devices['iPhone 13']],['安卓 360',cr,small],['平板 768',cr,{viewport:{width:768,height:1024}}],['电脑 1440',cr,{viewport:{width:1440,height:900}}]]; let visited = 0, imgs = 0; const links = new Map();

// ── ① + 收集链接 ──
const sweep = async ([name,eng,opt]) => { const c = await context(eng,{...opt,reducedMotion:'reduce'}), q = [...PAGES];
  await Promise.all([1,2,3].map(async()=>{ const p = await c.newPage(); let at = ''; p.on('response',r=>{ if (r.status()>=400 && r.url().startsWith(base) && !r.url().includes('no-such-page')) fail.push(`页面 | ${at} ${name} 有文件 ${r.status()}:${r.url().replace(base,'')}`); }); p.on('pageerror',e=>fail.push(`页面 | ${at} ${name} 脚本报错:${e.message.split('\n')[0]}`));
    for (let u; (u=q.shift());) { at = u; const r = await p.goto(base+u,{waitUntil:'load'}); ok(r.status()===(u==='/no-such-page/'?404:200),`页面 | ${u} 打开是 ${r.status()}`);
      const st = await p.evaluate(async()=>{ const im = [...document.querySelectorAll('img')]; for (const i of im) i.loading = 'eager'; await Promise.all(im.map(i=>i.complete?0:new Promise(r=>{i.onload=i.onerror=r;setTimeout(r,8000)})));   // 懒加载的图也真的下载一次
        const vw = Math.min(innerWidth,screen.width||innerWidth), over = [];   // 手机模式页面一超宽 innerWidth 会跟着变大,所以拿屏幕本身比
        if (document.documentElement.scrollWidth>vw+1) for (const e of document.querySelectorAll('body *')) { const r = e.getBoundingClientRect(); if (!r.width || r.right<=vw+1) continue; let skip = false; for (let a=e; a&&a!==document.body; a=a.parentElement) { const s = getComputedStyle(a); if (s.position==='fixed'||(a!==e&&s.overflowX!=='visible')) { skip = true; break; } } if (!skip) { over.push((e.textContent||e.className||e.tagName).toString().trim().slice(0,24)); break; } }
        const links = [...document.querySelectorAll('a')].map(a=>({href:a.getAttribute('href'),text:(a.getAttribute('aria-label')||a.textContent||a.querySelector('img')?.alt||'').replace(/\s+/g,' ').trim()}));
        return {n:im.length,broken:im.filter(i=>!i.complete||!i.naturalWidth).map(i=>i.getAttribute('src').split('/').pop()),sw:document.documentElement.scrollWidth,vw,over,links}; });
      visited++; imgs += st.n; for (const x of st.broken) fail.push(`破图 | ${u} ${name}:${x}`); ok(st.sw<=st.vw+1,`溢出 | ${u} ${name}:页面宽 ${st.sw},屏幕只有 ${st.vw}(超出的是「${st.over[0]||'?'}」)`);
      if (name.startsWith('电脑')) for (const l of st.links) { const k = l.text+'\n'+l.href; if (!links.has(k)) links.set(k,{...l,text:NBSP(l.text),page:u}); } }
    await p.close(); })); await c.close(); };

// ── ② 按钮文字 → 应该去哪(文字对、链接错的那种坑) ──
const RULES = [[/^(?:order pickup|order online|order pickup online)/i,h=>h===FACT.order,'店里的点单页'],[/^reserve|book a table/i,h=>h===FACT.reserve,'Yelp 订位页'],[/^(?:get )?directions/i,h=>/google\.com\/maps\/dir/.test(h)&&decodeURIComponent(h).includes(FACT.address),'导航到 145 Mulberry'],
  [/^call\b|^\(?929\)?/i,h=>h?.startsWith('tel:')&&digits(h)===FACT.tel,'拨店里电话'],[/grubhub/i,h=>/grubhub\.com\/restaurant\/easy-joy/.test(h),'Grubhub 本店'],[/uber eats/i,h=>/ubereats\.com\/store\/easy-joy/.test(h),'Uber Eats 本店'],[/doordash/i,h=>/doordash\.com\/store\/35886623/.test(h),'DoorDash 本店'],[/ezcater/i,h=>/ezcater\.com\/catering\/easy-joy/.test(h),'ezCater 本店'],
  [/^(?:menu|(?:see the |explore the )?(?:full )?menu)\b(?!.*(?:drinks|PDF))/i,h=>h==='/menu/','菜单页'],[/^visit us$/i,h=>h==='/location/','到店页'],[/^our story$/i,h=>h==='/about/','关于页'],[/^gallery$/i,h=>h==='/gallery/','相册页'],[/^faq$/i,h=>h==='/faq/','常见问题']];
const checkLinks = async () => { const inner = new Set(), pages = new Map(); let ruled = 0;
  for (const l of links.values()) { if (!l.text) fail.push(`按钮 | ${l.page} 有个没文字的链接:${l.href}`); if (!l.href || l.href==='#' || l.href.startsWith('javascript')) { fail.push(`按钮 | ${l.page}「${l.text}」点了没地方去`); continue; }
    for (const [re,good,where] of RULES) if (re.test(l.text)) { ruled++; ok(good(l.href),`按钮 | ${l.page}「${l.text.slice(0,30)}」应该去${where},实际是 ${l.href.slice(0,110)}`); break; }
    if (l.href.startsWith('tel:')) ok(digits(l.href)===FACT.tel,`按钮 | ${l.page}「${l.text}」拨的号不对:${l.href}`); if (/^[/#]/.test(l.href)) inner.add((l.href.startsWith('#')?l.page:'')+l.href); }
  for (const h of inner) { const [u,id] = h.split('#'); if (!pages.has(u)) { const r = await fetch(base+u); pages.set(u,{s:r.status,t:/html/.test(r.headers.get('content-type')||'')?await r.text():''}); } const g = pages.get(u); ok(g.s===200,`链接 | 站内 ${u} 打开是 ${g.s}`); if (id && g.s===200) ok(g.t.includes(`id="${id}"`),`链接 | ${h} 页面上没有这个位置`); }
  ok(ruled>=25,`按钮 | 只对上 ${ruled} 个按钮规则(平时 30 以上),页面可能变了`); return inner.size; };

// ── ③ 走一趟 ──
const walk = async ([tag,eng,opt]) => { const c = await context(eng,{...opt,...(EV?{recordVideo:{dir:path.join(EV,'_v'),size:opt.viewport}}:{})},true), p = await c.newPage(), phone = tag==='手机'; let k = 0;
  const shot = async (n,pg=p) => { if (EV) await pg.screenshot({path:path.join(EV,`${tag}-${++k}-${n}.png`)}); }, step = async (n,f) => { try { await f(); } catch(e) { fail.push(`走查 | ${tag}「${n}」走不下去:${e.message.split('\n')[0]}`); } }, seen = async l => l.evaluate(e=>{ const r = e.getBoundingClientRect(); return r.width>0 && r.bottom>0 && r.top<innerHeight; });
  await step('首页',async()=>{ await p.goto(base+'/',{waitUntil:'load'}); const pop = p.locator('dialog.lunch-poster'); await pop.waitFor({state:'visible',timeout:8000}); await p.waitForTimeout(900); await shot('首页-午市弹窗'); ok(FACT.lunch.test(NBSP(await pop.innerText())),`走查 | ${tag} 午市弹窗的时段不是周一到周五 11AM–4PM`); await p.locator('.lunch-close').click(); await pop.waitFor({state:'hidden'}); await p.waitForTimeout(500); await shot('首页');
    ok(await seen(phone?p.locator('.mobile-reserve'):p.locator('.hero-content .home-button').first()),`走查 | ${tag} 首屏看不到订位按钮`); if (phone) ok(await seen(p.locator('.mobile-order')),'走查 | 手机底部看不到 Order pickup'); await p.locator('#brand-intro .intro-price').scrollIntoViewIfNeeded(); await p.waitForTimeout(900); await shot('首页-自助价'); });
  await step('菜单',async()=>{ await p.evaluate(()=>scrollTo(0,0)); if (phone) { await p.locator('.mobile-nav-toggle').click(); await p.waitForTimeout(400); await shot('手机导航'); } await p.locator('#primary-nav .navlinks a[href="/menu/"]').first().click(); await p.waitForURL('**/menu/'); await p.waitForTimeout(1200); await shot('菜单');
    await p.locator('#ayce-menu figure').first().scrollIntoViewIfNeeded(); await p.waitForTimeout(700); await shot('菜单-店内自助'); await p.locator('#menu-search').fill('soup dumplings'); await p.waitForTimeout(500); const n = await p.locator('article.dish:visible').count(); ok(n>=1&&n<20,`走查 | ${tag} 搜 soup dumplings 出来 ${n} 道`); await p.locator('article.dish:visible').first().scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await shot('菜单-搜小笼包');
    await p.goto(base+'/menu/bbq/',{waitUntil:'load'}); await p.locator('article.dish').nth(2).scrollIntoViewIfNeeded(); await p.waitForTimeout(600); await shot('菜单-烧烤'); });
  await step('点单',async()=>{ await p.goto(base+'/location/',{waitUntil:'load'}); if (!phone) { await p.locator('header .delivery-menu summary').click(); await p.waitForTimeout(300); ok(await p.locator('header .delivery-panel a:visible').count()===3,'走查 | 电脑「Order Delivery」展开不是三个平台'); await shot('外卖平台下拉'); await p.keyboard.press('Escape'); await p.goto(base+'/',{waitUntil:'load'}); }
    await p.locator(phone?'.mobile-order':'header .order-pickup').first().click(); await p.waitForURL(/order\.mealkeyway\.com/,{timeout:25000}); const got = await p.waitForFunction(()=>/145 Mulberry|Easy ?Joy|意中人/i.test(document.title+document.body?.innerText),null,{timeout:20000}).then(()=>true,()=>false); await p.waitForTimeout(1500); await shot('点单页-收银系统'); ok(got,`走查 | ${tag} 点单按钮过去不是店里的点单页:${p.url().slice(0,90)}`); });
  await step('订位',async()=>{ await p.goto(base+'/',{waitUntil:'load'}); await p.waitForTimeout(400); await shot('订位按钮'); const [t] = await Promise.all([c.waitForEvent('page',{timeout:20000}),p.locator(phone?'.mobile-reserve':'header .header-reserve').first().click()]); await t.waitForLoadState('domcontentloaded',{timeout:20000}).catch(()=>{}); ok(t.url()===FACT.reserve,`走查 | ${tag} 订位按钮去的不是本店 Yelp 订位页:${t.url()}`); await t.close(); });
  await step('地址电话营业时间',async()=>{ await p.goto(base+'/location/',{waitUntil:'load'}); await p.locator('#main').getByText('145 Mulberry St',{exact:true}).first().evaluate(e=>scrollTo(0,e.getBoundingClientRect().top+scrollY-200)); await p.waitForTimeout(500); await shot('地址电话营业时间'); });
  const v = p.video(); await c.close(); if (EV && v) await v.saveAs(path.join(EV,`${tag}-录屏.webm`)); };

// 每一页页脚和到店/联系页的地址电话营业时间,连同给搜索引擎看的那份
const facts = async () => { const c = await context(cr,{viewport:{width:1440,height:900}}), p = await c.newPage(); for (const u of routes) { await p.goto(base+u,{waitUntil:'domcontentloaded'}); const d = await p.evaluate(()=>({foot:document.querySelector('.site-footer').textContent,main:document.querySelector('#main').textContent,all:document.body.textContent,ld:[...document.querySelectorAll('script[type="application/ld+json"]')].flatMap(s=>JSON.parse(s.textContent)['@graph']).find(x=>x['@type']==='Restaurant')})), f = s => NBSP(s).replace(/\s+/g,' '), flat = s => s.replace(/[\s,]/g,'');   // 地址分两行写,比的时候不管空格和逗号
    for (const [where,t] of [['页脚',f(d.foot)],...(u==='/location/'?[['正文',f(d.main)]]:[])]) for (const [n,v] of [['地址',FACT.address],['电话',FACT.phone],['营业时间',FACT.hours]]) ok(flat(t).includes(flat(v)),`信息 | ${u} ${where}的${n}不是「${v}」`);
    const h = d.ld?.openingHoursSpecification?.[0]; ok(h?.opens===FACT.opens&&h?.closes===FACT.closes&&h.dayOfWeek.length===7,`信息 | ${u} 给搜索引擎的营业时间不对`); ok(d.ld?.address.streetAddress==='145 Mulberry St'&&digits(d.ld?.telephone||'')===FACT.tel,`信息 | ${u} 给搜索引擎的地址或电话不对`);
    for (const m of f(d.all).matchAll(/\(?\b\d{3}\)?[ -.]\d{3}-\d{4}\b/g)) ok(digits(m[0])===FACT.tel.slice(1),`信息 | ${u} 出现了别的电话 ${m[0]}`); for (const m of f(d.all).matchAll(/Open daily · ([^<¶]{5,24}?PM)/g)) ok(m[1].replace(/\s/g,'')==='10AM–10:30PM',`信息 | ${u} 营业时间写成「${m[1]}」`); } await c.close(); };

// ── ④ 外部链接:真浏览器打开。401/403/429 = 对方挡机器人,换 truth 再看一次,两条路都不通才记「没核实」 ──
// 收银点单页在「走一趟」里已经点过,不重复开
const NOVISIT = /yelp\.com|tripadvisor\.com|ubereats\.com|order\.mealkeyway\.com/, again = [], seen = [], row = u => [new URL(u).hostname.replace('www.','')+(u===FACT.reserve?' 订位页':''),u,'easy ?joy|意中人','145 Mulberry'];
const told = async q => { const t = await truth(q); extOk += t.ok.length; seen.push(...t.ok,...t.note); fail.push(...t.fail); warn.push(...t.unread); };
const walled = () => { const urls = [...new Set([...links.values()].map(l=>l.href).filter(h=>/yelp\.com|tripadvisor\.com|ubereats\.com/.test(h||'')))]; ok(urls.length>=4,`外链 | Yelp、TripAdvisor、Uber Eats 的入口只找到 ${urls.length} 个(平时 4 个)`); return told({pages:urls.map(row),google:[{name:'Easy Joy',q:'Easy Joy Dim Sum & AYCE Hot Pot',ll:'40.7195,-73.9972',addr:'145 Mulberry',hours:Array(7).fill('10 AM–10:30 PM')}]}); };
let extOk = 0; const external = async () => { const urls = [...new Set([...links.values()].map(l=>l.href).filter(h=>/^https?:/.test(h) && !NOVISIT.test(h)))], q = [...urls];
  await Promise.all(Array.from({length:6},async()=>{ const c = await context(cr,{userAgent:UA}), p = await c.newPage(); for (let u; (u=q.shift());) { const n = new URL(u).hostname.replace('www.','')+(/\/(p|video)\//.test(u)?' 帖子':'');
    try { const r = await p.goto(u,{waitUntil:'domcontentloaded',timeout:20000}), s = r?.status()??200; if ([401,403,429,999].includes(s)) { (/grubhub|doordash|ezcater/.test(u) ? again.push(row(u)) : warn.push(`${n} 挡机器人(${s})`)); continue; } if (s>=400) { fail.push(`外链 | ${u.slice(0,110)} 打开是 ${s}`); continue; }
      const own = /grubhub|doordash|ezcater|maps\.app/.test(u); if (own && !await p.waitForFunction(()=>/easy ?joy|意中人/i.test(document.title+' '+(document.body?.innerText||'')),null,{timeout:10000}).then(()=>1,()=>0)) { warn.push(`${n} 打开了但没看到店名`); continue; } extOk++; }
    catch(e) { fail.push(`外链 | ${u.slice(0,110)} 打不开:${e.message.split('\n')[0]}`); } } await c.close(); })); return urls.length; };

let inner = 0, ext = 0; try { await Promise.all([(async()=>{ await sweep(SCREENS[3]); [inner,ext] = await Promise.all([checkLinks(),external(),walled()]); if (again.length) await told({pages:again}); })(),...SCREENS.slice(0,3).map(sweep),facts(),walk(['手机',wk,devices['iPhone 13']]),walk(['电脑',cr,{viewport:{width:1440,height:900},userAgent:UA}])]); }
catch(e) { fail.push('走查 | 脚本中断:'+e.message.split('\n')[0]); } finally { await cr.close(); await wk.close(); close(); if (EV) fs.rmSync(path.join(EV,'_v'),{recursive:true,force:true}); }
ok(visited===PAGES.length*4,`页面 | 只看了 ${visited} 次,应该是 ${PAGES.length*4} 次`);
console.log(`  看了 ${PAGES.length} 页 × 4 种屏幕、图 ${imgs} 张次;按钮和链接 ${links.size} 种、站内去处 ${inner} 个;外部链接 ${ext} 个,真打开 ${extOk} 个${warn.length?'\n  没核实:'+[...new Set(warn)].join(' · '):''}${seen.map(x=>'\n  '+x).join('')}`);
finish('WALK',fail);
