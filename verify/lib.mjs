// 验收脚本共用:起本地服务器、开浏览器、挡统计代码。
import {spawn} from 'node:child_process'; import os from 'node:os'; import path from 'node:path'; import {chromium} from 'playwright';
export const NBSP = s => String(s||'').replace(/[\u2060\u200b]/g,'').replace(/\u00a0/g,' ');
// VERIFY_BASE=网址 → 查那个地址(verify.mjs 给的本地服务器,或上线后测一次线上);不给就自己起一个
export async function site(port) {
  if (process.env.VERIFY_BASE) return {base:process.env.VERIFY_BASE, close(){}};
  const base = `http://127.0.0.1:${port}`, srv = spawn('node',['scripts/serve.mjs'],{env:{...process.env,PORT:String(port)},stdio:'ignore'});
  for (let i=0;i<40;i++) { try { if ((await fetch(base+'/')).ok) return {base,close:()=>srv.kill()}; } catch {} await new Promise(r=>setTimeout(r,150)); }
  srv.kill(); console.log('没跑:本地服务器起不来(先 npm run build)'); process.exit(2);
}
// 挡住统计、广告、录屏代码,免得检查时的点击被记成真客人
export const TRACK = /googletagmanager|google-analytics|doubleclick|googleadservices|clarity\.ms|bzrcdn\.openai|connect\.facebook/;
export const context = async (browser,opt={},popup=false) => { const c = await browser.newContext(opt); await c.route(TRACK,r=>r.abort()); await c.route(/^https:\/\/[^/]*yelp\.com\//,r=>r.fulfill({contentType:'text/html',body:'<title>Yelp (没真打开)</title>'})); if (!popup) await c.addInitScript(()=>{ try { localStorage.setItem('easyjoy.lunch-offer.dismissed',String(Date.now())); } catch {} }); return c; };
// 挡机器人的页面和 Google 一周营业时间:交给主仓的 site_truth.py 去看(先走数据接口,不通再开 Orca 浏览器)。只读,只在这台 Mac 上有;没跑起来就整批记「没核实」
export const truth = q => new Promise(res => { let o = ''; const c = spawn('python3',[process.env.SITE_TRUTH||path.join(os.homedir(),'Desktop/CC-Max-2026/tools/site_truth.py')],{stdio:['pipe','pipe','ignore']}), k = setTimeout(()=>c.kill(),150000); c.on('error',()=>{}); c.stdin.on('error',()=>{}); c.stdout.on('data',d=>o+=d);
  c.on('close',()=>{ clearTimeout(k); try { res(JSON.parse(o)); } catch { res({ok:[],note:[],fail:[],unread:[...(q.pages||[]).map(p=>p[0]),...(q.google||[]).map(g=>g.name+' Google 一周营业时间')].map(n=>n+'(site_truth.py 没跑起来)')}); } }); c.stdin.end(JSON.stringify(q)); });
export const finish = (name,fail) => { const f = [...new Set(fail)]; console.log(f.length ? `${name} FAIL x${f.length}:\n - ${f.join('\n - ')}` : `${name} PASS`); process.exit(f.length?1:0); };
export {chromium};
