"""Responsive checks: no horizontal page overflow; nav works; screenshots at mobile/tablet."""
import os, sys
from playwright.sync_api import sync_playwright, expect
BASE='http://localhost:5173'; S='/tmp/shots'
res=[]
def check(n,c): res.append((n,bool(c))); print(('PASS ' if c else 'FAIL ')+n)
overflow = "document.documentElement.scrollWidth <= window.innerWidth + 1"
with sync_playwright() as p:
    b=p.chromium.launch(**({'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {}))
    for name, vp, mobile in [('mobile', {'width':390,'height':844}, True), ('tablet', {'width':820,'height':1180}, True)]:
        ctx=b.new_context(viewport=vp, is_mobile=mobile, has_touch=True, device_scale_factor=2)
        pg=ctx.new_page()
        pg.goto(BASE+'/'); pg.get_by_role('button', name='Start survey').click()
        check(f'{name}: survey no horizontal overflow', pg.evaluate(overflow))
        pg.screenshot(path=f'{S}/m-{name}-details.png')
        pg.get_by_label('Full name').fill('Test User'); pg.get_by_label('Work email').fill('t@alight.test'); pg.get_by_label('Country').select_option('India')
        pg.get_by_role('button', name='Next').click()
        pg.get_by_text('Several times a week', exact=True).click(); pg.wait_for_timeout(500)
        check(f'{name}: question step no overflow', pg.evaluate(overflow))
        pg.screenshot(path=f'{S}/m-{name}-q2.png')
        pg.goto(BASE+'/admin/login')
        pg.get_by_label('Email').fill('admin@alight-pilot.test')
        pg.locator('input[autocomplete="current-password"]').fill('Pilot-Admin-2026!')
        pg.get_by_role('button', name='Sign in').click(); pg.wait_for_url('**/admin')
        pg.wait_for_selector('.meters'); pg.wait_for_timeout(500)
        check(f'{name}: overview no horizontal overflow', pg.evaluate(overflow))
        pg.screenshot(path=f'{S}/m-{name}-overview.png')
        pg.get_by_role('button', name='Open menu').click(); pg.wait_for_timeout(350)
        pg.screenshot(path=f'{S}/m-{name}-menu.png')
        pg.get_by_role('link', name='Responses', exact=True).click(); pg.wait_for_selector('.responses-table tbody tr')
        check(f'{name}: responses page no overflow (table scrolls inside)', pg.evaluate(overflow))
        check(f'{name}: table container scrolls horizontally', pg.evaluate("(()=>{const e=document.querySelector('.table-card .table-scroll');return e.scrollWidth>e.clientWidth})()"))
        pg.screenshot(path=f'{S}/m-{name}-responses.png')
        for path in ['summary','performance','settings']:
            pg.goto(BASE+'/admin/'+path); pg.wait_for_timeout(1200)
            check(f'{name}: {path} no overflow', pg.evaluate(overflow))
        pg.goto(BASE+'/admin/summary'); pg.wait_for_selector('.q-card'); pg.wait_for_timeout(500)
        pg.screenshot(path=f'{S}/m-{name}-summary.png')
        ctx.close()
    b.close()
f=[n for n,o in res if not o]; print(f'{len(res)-len(f)}/{len(res)} passed'); sys.exit(1 if f else 0)
