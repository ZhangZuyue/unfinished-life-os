import sys, json
from playwright.sync_api import sync_playwright
import os
URL='file://'+os.path.abspath(sys.argv[1] if len(sys.argv)>1 else os.path.join(os.path.dirname(__file__),'..','src','index.html'))
res=[]
def ok(n,c,x=''): res.append(bool(c)); print(('PASS' if c else 'FAIL'),n,x)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1440,'height':900})
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(500)
    ok('toast hidden when idle',pg.evaluate("getComputedStyle(document.getElementById('toast')).visibility")=='hidden')
    pg.click('#demo'); pg.evaluate("location.hash='#projects'"); pg.wait_for_timeout(500)
    card='.pc[data-id="1"]'
    ok('count mode text',('累计 7 / 30 次' in pg.inner_text(card)),pg.inner_text(card)[:80])
    pg.locator(card+' [data-a="inc"]').click(); pg.wait_for_timeout(300)
    ok('+1 increments',('累计 8 / 30 次' in pg.inner_text(card)))
    pg.click('#undo'); pg.wait_for_timeout(300)
    ok('undo +1',('累计 7 / 30 次' in pg.inner_text(card)))
    c2='.pc[data-id="2"]'
    ok('check mode text',('里程碑 2 / 5' in pg.inner_text(c2)))
    pg.locator(c2+' [data-a="ms"]').click(); pg.wait_for_timeout(200)
    ok('milestone list opens',pg.locator(c2+' .ms li').count()==5)
    pg.locator(c2+' .ms li >> nth=2 >> button').click(); pg.wait_for_timeout(300)
    ok('milestone toggle 3/5',('里程碑 3 / 5' in pg.inner_text(c2)))
    c3='.pc[data-id="3"]'
    ok('tasks mode derived',('任务 0 / 2' in pg.inner_text(c3)),pg.inner_text(c3)[:90])
    # edit project: switch to manual
    pg.locator('.pc[data-id="4"] [data-a="edit"]').click(); pg.wait_for_timeout(200)
    pg.select_option('#f_pmode','manual'); pg.wait_for_timeout(100)
    ok('manual field visible only for manual',pg.is_visible('#f_pvm') and not pg.is_visible('#f_pcur'))
    pg.fill('#f_pvm','40'); pg.click('#qs'); pg.wait_for_timeout(400)
    ok('manual 40%',('手动 40%' in pg.inner_text('.pc[data-id="4"]')))
    # create project with count mode in real mode
    pg.click('#dx'); pg.wait_for_timeout(300)
    pg.evaluate("location.hash='#projects'"); pg.click('#fab'); pg.wait_for_timeout(200)
    pg.fill('#f_n','读书'); pg.select_option('#f_pmode','count'); pg.fill('#f_ptar','12'); pg.fill('#f_punit','本'); pg.click('#qs'); pg.wait_for_timeout(400)
    ok('new count project',('累计 0 / 12 本' in pg.inner_text('#board')))
    pg.wait_for_timeout(1200); pg.reload(); pg.wait_for_timeout(500); pg.evaluate("location.hash='#projects'"); pg.wait_for_timeout(300)
    ok('mode persists after reload',('累计 0 / 12 本' in pg.inner_text('#board')))
    # mobile header
    pg.set_viewport_size({'width':375,'height':800}); pg.evaluate("location.hash='#today'"); pg.wait_for_timeout(300)
    h=pg.evaluate("Array.from(document.querySelectorAll('.top .pill')).map(e=>e.getBoundingClientRect().height)")
    ok('mobile pills not vertical',all(x<60 for x in h),str(h))
    ok('no page errors',not errs,str(errs[:2]))
    b.close()
    # day rollover via fake clock
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1440,'height':900}); pg=ctx.new_page()
    pg.clock.install(time='2026-12-02T23:58:00'); pg.goto(URL); pg.wait_for_timeout(400)
    t0=pg.evaluate("TK"); pg.clock.fast_forward(180000); pg.wait_for_timeout(800)
    t1=pg.evaluate("TK"); ok('rollover reload updates TK',t0=='2026-12-02' and t1=='2026-12-03',f'{t0}->{t1}')
    b.close()
print('NEW',sum(res),'/',len(res))
