from playwright.sync_api import sync_playwright
import re,sys,time
from pathlib import Path
import os
url=os.getenv('DENOVO_REVIEW_URL','http://localhost:4173/game/de-novo/')
exported=str(Path(__file__).with_name('review-test-bank.denovo'))
pw=sync_playwright().start()
browser=pw.chromium.launch(executable_path=os.getenv('DENOVO_REVIEW_BROWSER','/usr/bin/chromium'),args=['--disable-webgl'])
print(browser.version)
ctx=browser.new_context(viewport={'width':1280,'height':800})
def tab():
 p=ctx.new_page()
 p.set_default_timeout(60000)
 p.on('pageerror',lambda e:print('ERR',str(e)[:350]))
 p.on('console',lambda m:print('console',m.text[:240]) if m.type=='error' else None)
 p.on('crash',lambda p:print('CRASH'))
 return p
p=tab()
def btn(n,page=p): return page.get_by_role('button',name=n,exact=True)
def banner(page=p):return page.get_by_role('banner')
def saved(page=p):banner(page).get_by_text("Saved",exact=True).wait_for()
def body(page=p):return page.locator('body').inner_text()
def slots(page=p):return page.evaluate("""async()=>{let d=await new Promise(r=>{let q=indexedDB.open('de-novo');q.onsuccess=()=>r(q.result)});let all=await new Promise(r=>{let q=d.transaction('slots').objectStore('slots').getAll();q.onsuccess=()=>r(q.result)});d.close();return all.map(x=>[x.id,x.monthIndex,x.stateHash,x.size])}""")
def config(route):
 r=route.fetch()
 print('Applying CSP to',route.request.url)
 route.fulfill(response=r,body=b"self.violations=[];self.addEventListener('securitypolicyviolation',e=>self.violations.push([e.effectiveDirective,e.blockedURI]));\n"+r.body(),headers={**r.headers,'content-security-policy':"worker-src 'self'"})
p.route('**/assets/engine.worker*.js',config)
p.add_init_script("""window.commands=[];const post=Worker.prototype.postMessage;Worker.prototype.postMessage=function(d,...a){let cmd=d.path?.[0];if(cmd){commands.push([cmd,'request']);let done=e=>{if(e.data.id===d.id){commands.push([cmd,'response']);this.removeEventListener('message',done)}};this.addEventListener('message',done)}return post.call(this,d,...a)}""")
try:
 p.goto(url)
 p.locator('input[type=file]').set_input_files(exported)
 p.wait_for_function("commands.some(([k])=>k==='saveGame')",timeout=150000)
 w=next(x for x in p.workers if 'engine.worker' in x.url)
 print('worker still responsive',w.evaluate('[self.name,self.violations]'))
 p.wait_for_timeout(30000)
 print(p.evaluate('commands'),body()[:240])
 print('worker still responsive',w.evaluate('[self.name,self.violations]'))
except Exception as e:print(str(e)[:300],p.evaluate('commands'),body()[:230]);raise
finally:browser.close();pw.stop()
