"""E2E: admin login, protected routes, dashboard pages, filters, CSV export, settings, logout."""
import json, os, sys, csv, io
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get('BASE', 'http://localhost:5173')
EMAIL, PW = 'admin@alight-pilot.test', 'Pilot-Admin-2026!'
DB = os.path.join(os.path.dirname(__file__), '../dev-backend/.data/db.json')
SHOTS = '/tmp/shots'
results = []
def check(name, cond):
    results.append((name, bool(cond)))
    print(('PASS ' if cond else 'FAIL ') + name)
def nrows(name):
    d = json.load(open(DB)); return len([s for s in d['sheets'] if s['name'] == name][0]['rows']) - 1

with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {}))
    ctx = b.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True)
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    # 1. Protected routes redirect
    page.goto(BASE + '/admin/responses')
    page.wait_for_url('**/admin/login')
    check('unauthenticated /admin/responses redirects to login', page.url.endswith('/admin/login'))

    # 2. Wrong password
    page.get_by_label('Email').fill(EMAIL)
    page.locator('input[autocomplete="current-password"]').fill('wrong-password')
    page.get_by_role('button', name='Sign in').click()
    expect(page.get_by_role('alert')).to_contain_text('Incorrect email or password', timeout=8000)
    check('wrong password shows error', True)
    page.screenshot(path=f'{SHOTS}/10-login-error.png')

    # 3. Show/hide password
    pw = page.locator('input[autocomplete="current-password"]')
    pw.fill(PW)
    page.get_by_role('button', name='Show password').click()
    check('show password toggles type', pw.get_attribute('type') == 'text')
    page.get_by_role('button', name='Hide password').click()

    # 4. Login -> returns to originally requested page
    page.get_by_role('button', name='Sign in').click()
    page.wait_for_url('**/admin/responses')
    check('login redirects back to requested page', page.url.endswith('/admin/responses'))
    total = nrows('Survey Responses')
    expect(page.get_by_role('heading', name=f'Responses [{total}]')).to_be_visible(timeout=8000)
    check(f'responses count matches sheet ({total})', True)
    page.wait_for_selector('.responses-table tbody tr')
    check('table shows first page', page.locator('.responses-table tbody tr').count() == min(25, total))
    check('respondent names shown', page.locator('.responses-table tbody .respondent').first.inner_text().strip() not in ('', '—'))
    page.select_option('.toolbar select.filter-select', 'India')
    page.wait_for_timeout(900)
    cvals = page.locator('.responses-table tbody tr td:nth-child(3)').all_inner_texts()
    check('country filter applied', len(cvals) > 0 and all(v.strip() == 'India' for v in cvals))
    page.select_option('.toolbar select.filter-select', '')
    page.wait_for_timeout(900)
    page.screenshot(path=f'{SHOTS}/11-responses.png')

    # search
    page.get_by_placeholder('Search responses').fill('sneaky formula')
    page.wait_for_timeout(900)
    check('search narrows to 1 result', page.locator('.responses-table tbody tr').count() == 1)
    page.get_by_placeholder('Search responses').fill('')
    page.wait_for_timeout(900)

    # question filter
    page.get_by_role('button', name='Filters').click()
    page.locator('.filter-options').get_by_text('Several times a week', exact=True).click()
    page.get_by_role('button', name='Done').click()
    page.wait_for_timeout(900)
    vals = page.locator('.responses-table tbody tr td:nth-child(6)').all_inner_texts()
    check('Q1 filter applied', len(vals) > 0 and all(v.strip() == 'Several times a week' for v in vals))
    page.screenshot(path=f'{SHOTS}/12-responses-filtered.png')
    page.locator('.active-filters button').first.click()
    page.wait_for_timeout(900)

    # sort ascending by time
    page.locator('th.col-time button').click()
    page.wait_for_timeout(900)
    first_dates = page.locator('.responses-table tbody tr td:nth-child(4)').all_inner_texts()
    page.locator('th.col-time button').click()
    page.wait_for_timeout(900)
    desc_dates = page.locator('.responses-table tbody tr td:nth-child(4)').all_inner_texts()
    check('sorting toggles order', first_dates[0] != desc_dates[0])

    # detail drawer
    page.locator('.responses-table tbody tr').first.click()
    expect(page.get_by_role('dialog')).to_be_visible()
    page.wait_for_selector('.answer-list li')
    check('drawer shows all 14 answers', page.locator('.answer-list li').count() == 14)
    page.screenshot(path=f'{SHOTS}/13-drawer.png')
    page.keyboard.press('Escape')

    # CSV export
    with page.expect_download() as dl:
        page.get_by_role('button', name='Export CSV').click()
    path = dl.value.path()
    text = open(path, encoding='utf-8-sig').read()
    rows = list(csv.reader(io.StringIO(text)))
    check(f'CSV has header + {total} rows', len(rows) == total + 1)
    check('CSV has Name/Email/Country', rows[0][1:4] == ['Name', 'Email', 'Country'])
    check('CSV contains question text header', rows[0][8].startswith('Q1. How frequently'))
    check('CSV neutralises formula text', any(c == "'=1+1 sneaky formula" for r in rows for c in r))

    # select + export selected
    page.locator('.responses-table tbody tr td.col-check input').nth(0).check()
    page.locator('.responses-table tbody tr td.col-check input').nth(1).check()
    with page.expect_download() as dl2:
        page.get_by_role('button', name='Export 2 selected').click()
    rows2 = list(csv.reader(io.StringIO(open(dl2.value.path(), encoding='utf-8-sig').read())))
    check('export selected gives 2 rows', len(rows2) == 3)

    # Summary
    page.get_by_role('link', name='Response Summary').click()
    page.wait_for_selector('.q-card')
    check('summary has 14 question cards', page.locator('.q-card').count() == 14)
    first_card = page.locator('#card-q1').inner_text()
    check('Q1 card shows answered count', f'{total} out of {total} people answered' in first_card)
    check('Q12 counts only non-blank', 'out of' in page.locator('#card-q12').inner_text())
    page.screenshot(path=f'{SHOTS}/14-summary.png', full_page=False)
    page.locator('#card-q3').scroll_into_view_if_needed()
    check('Q3 shows selections vs respondents', 'total selections across' in page.locator('#card-q3').inner_text())
    page.locator('#card-q3').screenshot(path=f'{SHOTS}/15-summary-q3.png')
    page.get_by_role('radio', name='%').click()
    page.wait_for_timeout(300)
    page.locator('#card-q1').get_by_role('radio', name='Trends').click()
    page.wait_for_timeout(300)
    check('trends heatmap renders', page.locator('#card-q1 .heatmap').count() == 1)
    page.locator('#card-q1').screenshot(path=f'{SHOTS}/16-summary-trend.png')
    page.locator('#card-q12').screenshot(path=f'{SHOTS}/17-summary-text.png')

    # Performance
    page.get_by_role('link', name='Form Performance').click()
    page.wait_for_selector('.stat-tile .stat-value')
    page.wait_for_timeout(800)
    vals = page.locator('.stat-tile .stat-value').all_inner_texts()
    ev = json.load(open(DB))
    events = [s for s in ev['sheets'] if s['name'] == 'Analytics Events'][0]['rows'][1:]
    v = sum(e[1] == 'FORM_VIEW' for e in events); s = sum(e[1] == 'FORM_START' for e in events); sub = sum(e[1] == 'FORM_SUBMIT' for e in events)
    check(f'performance views/starts/subs = {v}/{s}/{sub}', vals[:3] == [str(v), str(s), str(sub)])
    rate = round(sub / s * 100, 1)
    check(f'completion rate = {rate}%', vals[3].rstrip('%') in (str(rate), str(int(rate)) if rate == int(rate) else str(rate)))
    page.screenshot(path=f'{SHOTS}/18-performance.png', full_page=True)
    page.select_option('select.filter-select', 'mobile')
    page.wait_for_timeout(1000)
    mob = page.locator('.stat-tile .stat-value').all_inner_texts()
    check('device filter changes numbers', mob[0] != vals[0])

    # Overview
    page.get_by_role('link', name='Overview').click()
    page.wait_for_selector('.meters')
    page.wait_for_timeout(500)
    ov = page.locator('.stat-tile .stat-value').all_inner_texts()
    check('overview totals match performance', ov[:3] == vals[:3])
    check('insights rendered', page.locator('.insights li').count() >= 4)
    check('country breakdown rendered', 'India' in page.inner_text('body') and page.get_by_text('Respondents by country').count() == 1)
    page.screenshot(path=f'{SHOTS}/19-overview.png', full_page=True)

    # Settings: deactivate survey -> public closed -> reactivate
    page.get_by_role('link', name='Settings').click()
    page.wait_for_selector('.switch')
    page.get_by_role('switch', name='Survey is active').click()
    page.get_by_role('button', name='Save changes').click()
    expect(page.get_by_text('Saved to Google Sheets')).to_be_visible(timeout=8000)
    pub = ctx.new_page()
    pub.goto(BASE + '/')
    expect(pub.get_by_text('You’ve already responded').or_(pub.get_by_text('This survey is currently closed'))).to_be_visible()
    ctx2 = b.new_context()
    fresh = ctx2.new_page()
    fresh.goto(BASE + '/')
    expect(fresh.get_by_role('heading', name='This survey is currently closed')).to_be_visible(timeout=8000)
    check('inactive survey shows closed message', True)
    fresh.screenshot(path=f'{SHOTS}/20-closed.png')
    page.get_by_role('switch', name='Survey is active').click()
    page.get_by_role('button', name='Save changes').click()
    expect(page.get_by_text('Saved to Google Sheets')).to_be_visible(timeout=8000)
    page.wait_for_timeout(300)
    fresh.reload()
    expect(fresh.get_by_role('button', name='Start survey')).to_be_visible(timeout=8000)
    check('reactivated survey is open again', True)
    page.screenshot(path=f'{SHOTS}/21-settings.png', full_page=True)

    # Email notifications
    MAIL = os.path.join(os.path.dirname(__file__), '../dev-backend/.data/mail.log')
    if os.path.exists(MAIL): os.remove(MAIL)
    page.get_by_role('switch', name='Send an e-mail for each new response').click()
    page.get_by_placeholder('name@company.com, teammate@company.com').fill('ops@alight.test, not-an-email')
    page.get_by_role('button', name='Save changes').click()
    expect(page.get_by_text('One or more notification email addresses are not valid.')).to_be_visible(timeout=8000)
    check('invalid notification email rejected', True)
    page.get_by_placeholder('name@company.com, teammate@company.com').fill('ops@alight.test, lead@alight.test')
    page.get_by_role('button', name='Save changes').click()
    expect(page.get_by_text('Saved to Google Sheets')).to_be_visible(timeout=8000)
    page.get_by_role('button', name='Send test email').click()
    expect(page.get_by_text('Test e-mail sent to ops@alight.test, lead@alight.test')).to_be_visible(timeout=8000)
    check('test e-mail sent', 'R-TEST' in open(MAIL).read())
    import urllib.request
    body = {'action': 'public.submit', 'payload': {'sessionId': 'mailtest-0001', 'submissionKey': 'mailtest-0001', 'device': 'desktop',
            'respondent': {'name': 'Mail <Tester>', 'email': 'mail.tester@alight.test', 'country': 'India'},
            'answers': {'q1': 'Occasionally', 'q2': 'Slightly', 'q3': ['Other'], 'q4': 'No', 'q5': 'Slightly', 'q6': 'Unsure', 'q7': 'Neutral', 'q8': 'Neutral', 'q9': 'Probably yes', 'q10': 'Very likely', 'q11': 'Not disappointed'}}}
    r = json.load(urllib.request.urlopen(urllib.request.Request('http://localhost:8787', data=json.dumps(body).encode(), headers={'content-type': 'text/plain'})))
    log = [json.loads(l) for l in open(MAIL).read().splitlines()]
    check('new submission triggers notification e-mail', r['ok'] and log[-1]['subject'] == 'New survey response: Mail <Tester> (India)' and log[-1]['to'] == 'ops@alight.test,lead@alight.test')

    # Thank-you e-mail to respondent
    page.reload(); page.wait_for_selector('text=Thank-you email')
    page.get_by_role('switch', name='Send a thank-you email to respondents').click()
    page.get_by_role('button', name='Save changes').click()
    expect(page.get_by_text('Saved to Google Sheets')).to_be_visible(timeout=8000)
    page.get_by_role('button', name='Send preview to me').click()
    expect(page.get_by_text('Preview sent to admin@alight-pilot.test')).to_be_visible(timeout=8000)
    body['payload'].update({'sessionId': 'mailtest-0002', 'submissionKey': 'mailtest-0002', 'respondent': {'name': 'Neha Kulkarni', 'email': 'neha.k@alight.test', 'country': 'India'}})
    r = json.load(urllib.request.urlopen(urllib.request.Request('http://localhost:8787', data=json.dumps(body).encode(), headers={'content-type': 'text/plain'})))
    log = [json.loads(l) for l in open(MAIL).read().splitlines()]
    ty = [m for m in log if m['to'] == 'neha.k@alight.test']
    check('thank-you e-mail sent to respondent with first name', r['ok'] and len(ty) == 1 and ty[0]['body'].startswith('Hi Neha,'))
    check('admin also notified for that response', any(m['subject'] == 'New survey response: Neha Kulkarni (India)' for m in log))

    # Persistence after refresh
    page.goto(BASE + '/admin/responses')
    expect(page.get_by_role('heading', name=f'Responses [{total + 2}]')).to_be_visible(timeout=8000)
    check('session persists across reload; data persists', True)

    # Logout
    page.get_by_role('button', name='Account menu').click()
    page.get_by_role('menuitem', name='Log out').click()
    page.wait_for_url('**/admin/login')
    page.goto(BASE + '/admin')
    page.wait_for_url('**/admin/login')
    check('after logout dashboard is protected', page.url.endswith('/admin/login'))
    check('no page errors', not errors)
    if errors: print(errors[:3])
    b.close()

failed = [n for n, ok in results if not ok]
print(f'\n{len(results) - len(failed)}/{len(results)} checks passed')
sys.exit(1 if failed else 0)
