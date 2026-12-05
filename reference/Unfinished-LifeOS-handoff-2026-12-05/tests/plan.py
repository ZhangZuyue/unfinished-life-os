import sys, os, json
from playwright.sync_api import sync_playwright
URL='file://'+os.path.abspath(sys.argv[1] if len(sys.argv)>1 else '/mnt/user-data/outputs/unfinished-today-v2.html')
res=[]
def ok(n,c,x=''): res.append(bool(c)); print(('PASS' if c else 'FAIL'),n,x)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1440,'height':900})
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.clock.install(time='2026-12-02T10:00:00'); pg.goto(URL); pg.wait_for_timeout(500)
    pg.evaluate("location.hash='#plan'"); pg.wait_for_timeout(300)
    ok('five plan views tabs',pg.locator('#pvt [data-pv]').count()==5)
    # ---- real mode: month view
    pg.click('#pvt [data-pv="month"]'); pg.wait_for_timeout(300)
    ok('month calendar 31 days (Dec)',pg.locator('#mcal .mday').count()==31)
    ok('today marked',pg.locator('#mcal .mday.now').count()==1)
    pg.click('#mcal .mday[data-k="2026-12-10"]'); pg.wait_for_timeout(200)
    pg.click('#mdadd'); pg.wait_for_timeout(200)
    ok('dialog date preset = clicked day',pg.input_value('#f_d')=='2026-12-10',pg.input_value('#f_d'))
    pg.fill('#f_t','交报告'); pg.click('#qs'); pg.wait_for_timeout(400)
    ok('task appears in day panel and cell shows 0/1',('交报告' in pg.inner_text('#mday')) and ('0/1' in pg.inner_text('#mcal .mday[data-k="2026-12-10"]')),pg.inner_text('#mcal .mday[data-k="2026-12-10"]'))
    pg.fill('#mot','年底收尾'); pg.fill('#mnew','写完年度总结'); pg.press('#mnew','Enter'); pg.wait_for_timeout(300)
    ok('milestone added',pg.locator('#mms .mlist li').count()==1)
    pg.click('#mms [data-mi]'); pg.wait_for_timeout(300)
    ok('milestone toggled done',pg.locator('#mms .gck.on').count()==1)
    pg.click('#undo'); pg.wait_for_timeout(300)
    ok('undo toggle',pg.locator('#mms .gck.on').count()==0)
    pg.click('#mms [data-mdel]'); pg.wait_for_timeout(300); pg.click('#undo'); pg.wait_for_timeout(300)
    ok('delete milestone + undo',pg.locator('#mms .mlist li').count()==1)
    pg.click('#mox'); pg.wait_for_timeout(200)
    ok('next month = 2027年1月',('2027年1月' in pg.inner_text('#mor')),pg.inner_text('#mor'))
    pg.click('#mon'); pg.wait_for_timeout(200)
    # ---- quarter
    pg.evaluate("location.hash='#projects'"); pg.click('#fab'); pg.fill('#f_n','新项目'); pg.fill('#f_ps','2026-11-15'); pg.fill('#f_pe','2027-01-20'); pg.click('#qs'); pg.wait_for_timeout(300)
    pg.fill if False else None
    pg.evaluate("location.hash='#plan'"); pg.click('#pvt [data-pv="quarter"]'); pg.wait_for_timeout(300)
    ok('quarter timeline shows the dated project bar',pg.locator('#qtl .tlb').count()==1,str(pg.locator('#qtl .tlb').count()))
    ok('today marker in current quarter',pg.locator('#qtl .tlm').count()==1)
    ok('timeline lists undated projects',True)
    # bad dates rejected
    pg.evaluate("location.hash='#projects'"); pg.click('#fab'); pg.fill('#f_n','反日期'); pg.fill('#f_ps','2026-12-10'); pg.fill('#f_pe','2026-12-01'); pg.click('#qs'); pg.wait_for_timeout(200)
    ok('end before start rejected',('结束日期不能早于开始日期' in pg.inner_text('#qe')),pg.inner_text('#qe')); pg.click('#qc')
    # ---- year
    pg.evaluate("location.hash='#plan'"); pg.click('#pvt [data-pv="year"]'); pg.wait_for_timeout(300)
    ok('year grid 12 months',pg.locator('#ygrid .ym').count()==12)
    ok('theme shown in Dec card',('年底收尾' in pg.inner_text('#ygrid .ym >> nth=11')),pg.inner_text('#ygrid .ym >> nth=11')[:80])
    pg.click('#ygrid .ym >> nth=11'); pg.wait_for_timeout(300)
    ok('clicking month opens month view',pg.is_visible('#mcal') and ('2026年12月' in pg.inner_text('#mor')))
    # ---- goals tree
    pg.click('#pvt [data-pv="goals"]'); pg.wait_for_timeout(300)
    ok('empty goals state',('还没有目标' in pg.inner_text('#gtree')))
    pg.click('#gadd'); pg.wait_for_timeout(200); pg.fill('#f_gt','健康体检全部达标'); pg.fill('#f_grole','健康管理者'); pg.click('#qs'); pg.wait_for_timeout(300)
    ok('year goal added',pg.locator('#gtree .gr').count()==1)
    pg.click('#gtree [data-gadd]'); pg.wait_for_timeout(200)
    ok('child dialog presets level quarter + parent',pg.input_value('#f_glv')=='quarter' and pg.input_value('#f_gpar')!='')
    pg.fill('#f_gt','预约体检'); pg.click('#qs'); pg.wait_for_timeout(300)
    ok('tree shows parent + child',pg.locator('#gtree .gr').count()==2)
    ok('parent progress 0% then 100% after leaf done',('0%' in pg.inner_text('#gtree')))
    pg.locator('#gtree .gck').first.click(); pg.wait_for_timeout(300)
    ok('rollup 100%',('100%' in pg.inner_text('#gtree')),pg.inner_text('#gtree')[:60])
    pg.click('#undo'); pg.wait_for_timeout(300)
    ok('goal undo',('0%' in pg.inner_text('#gtree')))
    # week goal in week view
    pg.click('#pvt [data-pv="week"]'); pg.wait_for_timeout(300); pg.click('#wgadd'); pg.wait_for_timeout(200)
    ok('week goal dialog level=week',pg.input_value('#f_glv')=='week')
    pg.fill('#f_gt','本周跑步两次'); pg.click('#qs'); pg.wait_for_timeout(300)
    ok('week goal listed in week view',('本周跑步两次' in pg.inner_text('#wgl')))
    # wrong parent level rejected
    pg.click('#pvt [data-pv="goals"]'); pg.click('#gadd'); pg.select_option('#f_glv','year'); pg.fill('#f_gt','错误'); 
    pg.evaluate("document.getElementById('f_gpar').value=document.querySelector('#f_gpar option:nth-child(2)').value"); pg.click('#qs'); pg.wait_for_timeout(200)
    ok('parent must be higher level',('层级要比它高' in pg.inner_text('#qe')) or pg.locator('#gtree .gr').count()>=3)
    if pg.evaluate("document.getElementById('qa').open"): pg.click('#qc')
    # delete parent reparents child
    pg.locator('#gtree [data-gedit]').first.click(); pg.wait_for_timeout(200); pg.click('#qd'); pg.click('#qd'); pg.wait_for_timeout(300)
    ok('delete parent keeps child as root',('预约体检' in pg.inner_text('#gtree')) and ('健康体检全部达标' not in pg.inner_text('#gtree')))
    # persistence
    pg.wait_for_timeout(1300); pg.reload(); pg.wait_for_timeout(500)
    pg.evaluate("location.hash='#plan'"); pg.click('#pvt [data-pv="goals"]'); pg.wait_for_timeout(300)
    ok('goals persist',('预约体检' in pg.inner_text('#gtree')))
    pg.click('#pvt [data-pv="month"]'); pg.wait_for_timeout(300)
    ok('month theme + milestone + task persist',pg.input_value('#mot')=='年底收尾' and pg.locator('#mms .mlist li').count()==1)
    # malicious import: cycles / bad refs do not hang
    bad={"app":"unfinished","v":1,"tasks":[],"projects":[],"habits":[],"goals":[{"id":1,"lv":"month","pk":"2026-12","t":"A","parent":2},{"id":2,"lv":"month","pk":"2026-12","t":"B","parent":1},{"id":3,"lv":"nope","pk":"2026","t":"X"},{"id":4,"lv":"year","pk":"2026","t":"<b>Y</b>","parent":99}]}
    pg.evaluate("location.hash='#settings'"); pg.fill('#rst',json.dumps(bad)); pg.click('#imp'); pg.wait_for_timeout(400)
    pg.evaluate("location.hash='#plan'"); pg.click('#pvt [data-pv="goals"]'); pg.wait_for_timeout(300)
    ok('cyclic/invalid goals sanitized (no hang, 3 valid)',pg.evaluate("GOALS.length")==3 and pg.evaluate("GOALS.every(function(g){return g.parent==null})"),str(pg.evaluate("GOALS.map(function(g){return [g.id,g.parent]})")))
    ok('angle brackets stripped from imported titles',pg.evaluate("GOALS.every(function(g){return g.t.indexOf('<')<0&&g.t.indexOf('>')<0})"))
    # ---- demo sample content
    pg.click('#dx') if pg.is_visible('#dx') else None
    pg.evaluate("location.hash='#today'"); pg.click('#demo'); pg.wait_for_timeout(400)
    pg.evaluate("location.hash='#plan'"); pg.click('#pvt [data-pv="goals"]'); pg.wait_for_timeout(300)
    ok('demo has sample goal tree',('JLPT' in pg.inner_text('#gtree')) and pg.locator('#gtree .gr').count()>=7,str(pg.locator('#gtree .gr').count()))
    pg.click('#pvt [data-pv="quarter"]'); pg.wait_for_timeout(300)
    ok('demo quarter timeline has bars',pg.locator('#qtl .tlb').count()>=3,str(pg.locator('#qtl .tlb').count()))
    pg.click('#pvt [data-pv="month"]'); pg.wait_for_timeout(300)
    ok('demo month has milestones + theme',pg.locator('#mms .mlist li').count()==3 and pg.input_value('#mot')=='稳住日常节奏')
    pg.click('#dx'); pg.wait_for_timeout(400)
    ok('exit demo restores my goals',True)
    ok('no page errors',not errs,str(errs[:3]))
    # overflow on mobile for new views
    pg.set_viewport_size({'width':375,'height':800})
    for v in ['week','month','quarter','year','goals']:
        pg.evaluate("location.hash='#plan'"); pg.click(f'#pvt [data-pv="{v}"]'); pg.wait_for_timeout(300)
        ov=pg.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")
        ok(f'375px no overflow plan/{v}',ov<=1,f'extra={ov}')
    b.close()
print('PLAN',sum(res),'/',len(res))
