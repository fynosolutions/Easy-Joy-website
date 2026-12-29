// 验收脚本共用:起本地服务器、开浏览器、挡统计代码。
import {spawn} from 'node:child_process'; import {chromium} from 'playwright';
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
export const finish = (name,fail) => { const f = [...new Set(fail)]; console.log(f.length ? `${name} FAIL x${f.length}:\n - ${f.join('\n - ')}` : `${name} PASS`); process.exit(f.length?1:0); };
export {chromium};
