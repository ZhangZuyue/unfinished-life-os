import sys, os
from playwright.sync_api import sync_playwright
URL='file://'+os.path.abspath(sys.argv[1] if len(sys.argv)>1 else '/mnt/user-data/outputs/unfinished-today-v2.html')
res=[]
def ok(n,c,x=''): res.append(bool(c)); print(('PASS' if c else 'FAIL'),n,x)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1440,'height':900}); pg=ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.clock.install(time='2026-12-05T10:00:00'); pg.goto(URL); pg.wait_for_timeout(500)   # Saturday
    ok('empty: no suggestions',pg.locator('#hsg .chip2').count()==0)
    pg.evaluate("location.hash='#habits'"); pg.click('#fab'); pg.fill('#f_n','读书'); pg.fill('#f_target','3'); pg.click('#qs'); pg.wait_for_timeout(300)
    pg.evaluate("location.hash='#today'"); pg.wait_for_timeout(300)
    ok('week habit suggested with need 3',('读书 · 本周还差 3 次' in pg.inner_text('#hsg')),pg.inner_text('#hsg'))
    ok('urgent style when days left <= need',pg.locator('#hsg .chip2.urg').count()==1)
    pg.click('#hsg .chip2'); pg.wait_for_timeout(400)
    ok('click adds linked task for today',pg.locator('#tasks .task').count()==1 and pg.evaluate("ALL[0].hab")=='读书' and pg.evaluate("ALL[0].d===TK"))
    ok('chip disappears once a task exists',pg.locator('#hsg .chip2').count()==0)
    pg.click('#undo'); pg.wait_for_timeout(400)
    ok('undo removes task and chip returns',pg.locator('#tasks .task').count()==0 and pg.locator('#hsg .chip2').count()==1)
    pg.click('#hsg .chip2'); pg.wait_for_timeout(300)
    pg.locator('#tasks .chk').first.click(); pg.wait_for_timeout(500)
    ok('completing suggested task checks habit',pg.evaluate("HB[0].w[today]")==1)
    # manual check hides chip for other habits
    pg.evaluate("location.hash='#habits'"); pg.click('#fab'); pg.fill('#f_n','拉伸'); pg.select_option('#f_type','daily'); pg.click('#qs'); pg.wait_for_timeout(300)
    pg.evaluate("location.hash='#today'"); pg.wait_for_timeout(300)
    ok('daily habit chip text',('拉伸 · 今天还没做' in pg.inner_text('#hsg')),pg.inner_text('#hsg'))
    pg.evaluate("HB[1].w[today]=1;render()"); pg.wait_for_timeout(200)
    ok('manual check removes chip',('拉伸' not in pg.inner_text('#hsg')))
    # paused habits not suggested
    pg.evaluate("location.hash='#projects'"); pg.click('#fab'); pg.fill('#f_n','项目甲'); pg.click('#qs'); pg.wait_for_timeout(300)
    pg.evaluate("HB[1].w[today]=0;HB[1].proj='项目甲';PJ[0].st='dormant';render()"); pg.wait_for_timeout(200)
    ok('paused (dormant project) habit not suggested',('拉伸' not in pg.inner_text('#hsg')))
    ok('no page errors',not errs,str(errs[:2]))
    b.close()
print('SUGGEST',sum(res),'/',len(res))
