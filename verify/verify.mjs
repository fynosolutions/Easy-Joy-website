// 一条命令验收官网:npm run -s verify    步骤和怎么看结果见 .claude/skills/verify/SKILL.md
// 退出码:0 = 全过 · 1 = 有新问题(先当成这次改动弄坏的) · 3 = 只剩 known.json 里登记过、等人定的老问题(也不算过) · 2 = 没跑起来
// known.json 在主仓 restaurant/easyjoy-020-verify(本仓公开,不放这里)。只有毛或店里定了「先放着」才往里加,不许为了变绿自己加。
// 登记里带 siteOk 的 = 毛或店里确认官网是对的、收银那边待改:每次照样列出来,但不算官网没过。
import {spawn} from 'node:child_process'; import fs from 'node:fs'; import net from 'node:net'; import os from 'node:os'; import path from 'node:path'; import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const DIR = process.env.POS_DIR || path.join(os.homedir(),'Desktop/CC-Max-2026/restaurant/easyjoy-020-verify'), two = n => String(n).padStart(2,'0'), now = new Date(), t0 = Date.now(), log = [];
const EV = process.env.EVIDENCE || path.join(os.homedir(),`Desktop/01_餐厅客户/020_意中人/10_官网/${two(now.getMonth()+1)}-${two(now.getDate())}-官网验收/${two(now.getHours())}${two(now.getMinutes())}`);
const kf = path.join(DIR,'known.json'), known = fs.existsSync(kf) ? JSON.parse(fs.readFileSync(kf,'utf8')).items : [];
const run = (name,args,env={}) => new Promise(res => { const s = Date.now(), c = spawn('node',args,{env:{...process.env,...env}}); let o = ''; c.stdout.on('data',d=>o+=d); c.stderr.on('data',d=>o+=d);
  const kill = setTimeout(()=>{ o += '\n - '+name+' | 超过 3 分钟没跑完'; c.kill(); },180000); c.on('close',code=>{ clearTimeout(kill); log.push(`===== ${name} exit=${code}\n${o}`); res({name,code:code??1,o,s:Math.round((Date.now()-s)/1000)}); }); });

const build = await run('构建',['scripts/build.mjs']); if (build.code) { console.log(build.o.slice(-1500)+'\n没跑:网站构建不出来'); process.exit(2); }
if (!fs.existsSync('node_modules/playwright')) { console.log('没跑:缺检查工具,先 npm ci'); process.exit(2); }
// 自己挑一个空端口,不会对着别的会话的服务器查
const port = await new Promise(r=>{ const s = net.createServer().listen(0,'127.0.0.1',()=>{ const p = s.address().port; s.close(()=>r(p)); }); }), base = `http://127.0.0.1:${port}`, srv = spawn('node',['scripts/serve.mjs'],{env:{...process.env,PORT:String(port)},stdio:'ignore'}); process.on('exit',()=>srv.kill());
let up = false; for (let i=0;i<40&&!up;i++) { try { up = (await fetch(base+'/')).ok; } catch {} if (!up) await new Promise(r=>setTimeout(r,150)); } if (!up) { console.log('没跑:本地服务器起不来'); process.exit(2); }
const res = [build,...await Promise.all([run('价格对收银',['verify/check-prices.mjs'],{VERIFY_BASE:base}),run('走一遍+按钮+破图+溢出',['verify/check-walk.mjs'],{VERIFY_BASE:base,EVIDENCE:EV}),run('仓里原有检查',['scripts/check.mjs'])])];
// 拆成一条一条;原有检查遇到第一个错就停,只取它那句话
const issues = []; for (const r of res) if (r.code) { const l = r.o.split('\n').filter(x=>/^ - /.test(x)).map(x=>x.slice(3).trim()); issues.push(...(l.length?l:[r.name+' | '+(/AssertionError[^:]*: (.+)/.exec(r.o)?.[1]||r.o.trim().split('\n').slice(-3).join(' / ')||'退出码 '+r.code).replaceAll(process.cwd()+'/','')])); }
const K = new Map(known.map(k=>[k.issue,k])), fresh = issues.filter(i=>!K.has(i)), old = issues.filter(i=>K.has(i)&&!K.get(i).siteOk), posSide = issues.filter(i=>K.get(i)?.siteOk), gone = issues.some(i=>i.startsWith('正本 | 收银系统没能现读')) ? [] : known.filter(k=>!issues.includes(k.issue));   // 正本没读到时老问题「消失」不算修好
fs.mkdirSync(EV,{recursive:true}); for (const r of res) console.log(`${r.code?'✗':'✓'} ${r.name}(${r.s}s)${(r.o.match(/^  \S.*$/gm)||[]).filter(()=>/价格|走一遍/.test(r.name)).map(x=>'\n   '+x.trim()).join('')}`);
if (fresh.length) console.log(`\n新问题 ${fresh.length} 个:\n - ${fresh.join('\n - ')}`);
if (old.length) { const by = {}; for (const i of old) { const w = K.get(i).wait; by[w] = (by[w]||0)+1; } console.log(`\n登记过、等人定的 ${old.length} 个(明细 ${kf}):${Object.entries(by).map(([w,n])=>`${w} ${n}`).join(' · ')}`); }
if (posSide.length) console.log(`\n官网是对的、等收银那边改的 ${posSide.length} 个(不算官网的问题):\n - ${posSide.join('\n - ')}`);
if (gone.length) console.log(`\n这次没再出现的登记 ${gone.length} 个(确认修好就从 known.json 删掉):\n - ${gone.map(k=>k.issue).join('\n - ')}`);
const code = fresh.length ? 1 : old.length ? 3 : 0, last = `\n${['VERIFY PASS','VERIFY FAIL:有新问题','','VERIFY 没有新问题;还有登记过的老问题等人定'][code]} · 用时 ${Math.round((Date.now()-t0)/1000)} 秒 · 截图录屏 ${EV}`; console.log(last);
fs.writeFileSync(path.join(EV,'完整输出.txt'),log.join('\n\n')+`\n\n新问题:\n${fresh.join('\n')||'无'}\n\n登记过的:\n${old.join('\n')||'无'}\n\n官网对、收银待改:\n${posSide.join('\n')||'无'}\n${last}\n`); process.exit(code);
