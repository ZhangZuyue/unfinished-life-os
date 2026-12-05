import json, sys
from playwright.sync_api import sync_playwright
import os
URL='file://'+os.path.abspath(sys.argv[1] if len(sys.argv)>1 else os.path.join(os.path.dirname(__file__),'..','src','index.html'))
res=[]
def ok(n,c,extra=''): res.append((n,bool(c),extra)); print(('PASS' if c else 'FAIL'),n,extra)
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={'width':1440,'height':900}); pg=ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m:errs.append(m.text) if m.type=='error' and 'fonts' not in m.text and 'ERR_' not in m.text else None)
    pg.goto(URL); pg.wait_for_timeout(600)
    ok('load no page errors',not errs,str(errs[:3]))
    ok('empty start: no tasks',pg.locator('#tasks .task').count()==0)
    ok('empty start: ring shows dash',pg.inner_text('#pct').strip() in ('—','0%'),pg.inner_text('#pct'))
    # add task via fab
    pg.click('#fab'); pg.fill('#f_t','写周报'); pg.click('#qs'); pg.wait_for_timeout(300)
    ok('quick add task appears on Today',pg.locator('#tasks .task').count()==1)
    pg.click('#tasks .chk'); pg.wait_for_timeout(700)
    ok('complete 1/1 => 100%',pg.inner_text('#pct').strip()=='100%',pg.inner_text('#pct'))
    pg.click('#undo'); pg.wait_for_timeout(700)
    ok('undo => 0%',pg.inner_text('#pct').strip()=='0%',pg.inner_text('#pct'))
    pg.wait_for_timeout(1300)
    pg.reload(); pg.wait_for_timeout(600)
    ok('persist after reload',pg.locator('#tasks .task').count()==1)
    # settings backup
    pg.evaluate("location.hash='#settings'"); pg.wait_for_timeout(200)
    pg.click('#bk'); data=json.loads(pg.input_value('#bkt'))
    ok('backup json valid',data.get('app')=='unfinished' and len(data['tasks'])==1)
    # demo mode
    pg.evaluate("location.hash='#today'"); pg.click('#demo'); pg.wait_for_timeout(400)
    ok('demo shows 5 tasks',pg.locator('#tasks .task').count()==5,str(pg.locator('#tasks .task').count()))
    pg.click('#tasks .task >> nth=0 >> .chk'); pg.wait_for_timeout(700)
    ok('demo 1/5 => 20%',pg.inner_text('#pct').strip()=='20%',pg.inner_text('#pct'))
    # projects sleep
    pg.evaluate("location.hash='#projects'"); pg.wait_for_timeout(300)
    pg.locator('.pc[data-id="1"] [data-a="sleep"]').click(); pg.click('.pc[data-id="1"] [data-a="sleepok"]'); pg.wait_for_timeout(500)
    pg.evaluate("location.hash='#today'"); pg.wait_for_timeout(300)
    ok('dormant project hides its task (4 left)',pg.locator('#tasks .task').count()==4,str(pg.locator('#tasks .task').count()))
    pg.evaluate("location.hash='#projects'"); pg.wait_for_timeout(200)
    pg.locator('.pc[data-id="1"] [data-a="wake"]').click(); pg.click('.pc[data-id="1"] [data-a="wakeok"]'); pg.wait_for_timeout(400)
    pg.evaluate("location.hash='#today'"); pg.wait_for_timeout(300)
    ok('resume restores task (5)',pg.locator('#tasks .task').count()==5)
    # habits
    pg.evaluate("location.hash='#habits'"); pg.wait_for_timeout(300)
    ok('habit cards render',pg.locator('#hg .card').count()>=4,str(pg.locator('#hg .card').count()))
    # plan
    pg.evaluate("location.hash='#plan'"); pg.wait_for_timeout(300)
    ok('plan columns 8',pg.locator('#wgrid .wcol').count()==8,str(pg.locator('#wgrid .wcol').count()))
    # review
    pg.evaluate("location.hash='#review'"); pg.wait_for_timeout(700)
    ok('review stats cards 4',pg.locator('#rvs .rs').count()==4)
    pg.fill('#q1','测试'); pg.click('#rvsv'); pg.wait_for_timeout(300)
    ok('review snapshot saved',pg.locator('#rvh details').count()>=2,str(pg.locator('#rvh details').count()))
    # fireworks: complete all in demo
    pg.evaluate("location.hash='#today'"); pg.wait_for_timeout(200)
    while pg.locator('#tasks .task:not(.done) .chk').count():
        pg.locator('#tasks .task:not(.done) .chk').first.click(); pg.wait_for_timeout(500)
    pg.wait_for_timeout(1200)
    ok('all done => 100% and party',pg.inner_text('#pct').strip()=='100%' and pg.evaluate("document.body.classList.contains('party')"))
    pg.wait_for_timeout(1500); pg.mouse.click(700,200); pg.wait_for_timeout(1500)
    ok('no errors after fireworks',not errs,str(errs[:3]))
    pg.click('#dx'); pg.wait_for_timeout(400)
    ok('exit demo restores my 1 task',pg.locator('#tasks .task').count()==1)
    # overflow checks
    for w,h in [(1440,900),(375,800)]:
        pg.set_viewport_size({'width':w,'height':h})
        for hsh in ['today','projects','habits','plan','review','settings']:
            pg.evaluate(f"location.hash='#{hsh}'"); pg.wait_for_timeout(250)
            ov=pg.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")
            ok(f'overflow {w}px #{hsh}',ov<=1,f'extra={ov}')
    b.close()
print('SUMMARY',sum(1 for r in res if r[1]),'/',len(res))
