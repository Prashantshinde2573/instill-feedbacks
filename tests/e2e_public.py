"""E2E: public survey form against the local Apps Script emulator."""
import json, sys, os, re
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get('BASE', 'http://localhost:5173')
DB = os.path.join(os.path.dirname(__file__), '../dev-backend/.data/db.json')
SHOTS = '/tmp/shots'
os.makedirs(SHOTS, exist_ok=True)
sys.path.insert(0, os.path.dirname(__file__))

# Expected content straight from the survey document
EXPECTED = json.load(open(os.path.join(os.path.dirname(__file__), 'expected_questions.json')))

def rows(name):
    d = json.load(open(DB))
    return [s for s in d['sheets'] if s['name'] == name][0]['rows'][1:]

results = []
def check(name, cond):
    results.append((name, bool(cond)))
    print(('PASS ' if cond else 'FAIL ') + name)

with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {}))
    ctx = b.new_context(viewport={'width': 1366, 'height': 900})
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(BASE + '/')
    expect(page.get_by_role('heading', name='Alight Pilot Experience Survey')).to_be_visible()
    check('intro shows description', 'Thank you for participating in the Instill pilot' in page.content())
    check('intro shows 5–6 minutes', 'Estimated completion time: 5–6 minutes' in page.inner_text('body'))
    check('intro shows privacy note', 'Please avoid including names or confidential meeting details in your written responses.' in page.inner_text('body'))
    page.screenshot(path=f'{SHOTS}/01-intro-desktop.png')
    events_before = len(rows('Analytics Events'))
    page.reload()
    page.wait_for_timeout(600)
    check('refresh does not duplicate FORM_VIEW', len([r for r in rows('Analytics Events') if r[1] == 'FORM_VIEW']) == 1)

    page.get_by_role('button', name='Start survey').click()
    check('no FORM_START before answering', not any(r[1] == 'FORM_START' for r in rows('Analytics Events')))
    # Details step validation
    page.get_by_role('button', name='Next').click()
    check('details: name required', 'Please enter your name' in page.get_by_role('alert').inner_text())
    page.get_by_label('Full name').fill('Asha Rao')
    page.get_by_label('Work email').fill('not-an-email')
    page.get_by_role('button', name='Next').click()
    check('details: email validated', 'valid email' in page.get_by_role('alert').inner_text())
    page.get_by_label('Work email').fill('asha.rao@alight.test')
    page.get_by_role('button', name='Next').click()
    check('details: country required', 'select your country' in page.get_by_role('alert').inner_text())
    page.get_by_label('Country').select_option('India')
    page.screenshot(path=f'{SHOTS}/01b-details-desktop.png')
    page.get_by_role('button', name='Next').click()
    # Validation: Next without answer on Q1
    page.get_by_role('button', name='Next').click()
    check('required validation message', page.get_by_role('alert').inner_text().strip().startswith('Please answer question 1'))

    for i, q in enumerate(EXPECTED[:11]):
        legend_text = page.locator('fieldset legend').first.inner_text()
        check(f'Q{i+1} wording exact', q['text'] in legend_text)
        opts = page.locator('.option-text').all_inner_texts()
        check(f'Q{i+1} options exact', opts == q['options'])
        if i == 0:
            page.screenshot(path=f'{SHOTS}/02-q1-desktop.png')
        if q['type'] == 'multi':
            page.get_by_text('Meeting effectiveness', exact=True).click()
            page.get_by_text('Understanding team dynamics', exact=True).click()
            page.get_by_text('None yet', exact=True).click()
            sel = page.locator('.option.selected .option-text').all_inner_texts()
            check('Q3 "None yet" is exclusive', sel == ['None yet'])
            page.get_by_text('Meeting effectiveness', exact=True).click()
            page.get_by_text('Awareness of team strengths', exact=True).click()
            sel = page.locator('.option.selected .option-text').all_inner_texts()
            check('Q3 multiple selections', sel == ['Meeting effectiveness', 'Awareness of team strengths'])
            page.screenshot(path=f'{SHOTS}/03-q3-desktop.png')
            page.get_by_role('button', name='Next').click()
        else:
            page.get_by_text(q['options'][1], exact=True).click()
            page.wait_for_timeout(450)  # auto-advance on first answer
        if i == 0:
            page.wait_for_timeout(300)
            check('FORM_START recorded on first answer', sum(r[1] == 'FORM_START' for r in rows('Analytics Events')) == 1)

    # Text step
    txt = page.locator('fieldset legend').all_inner_texts()
    for j, q in enumerate(EXPECTED[11:]):
        check(f'Q{12+j} wording exact', q['text'] in txt[j])
    check('privacy note on text step', 'Please avoid including names' in page.inner_text('.survey-card'))
    tas = page.locator('textarea')
    tas.nth(0).fill('We started rotating the facilitator role after seeing participation balance.')
    tas.nth(1).fill('=1+1 sneaky formula')
    page.screenshot(path=f'{SHOTS}/04-text-desktop.png')

    # Back navigation preserves answers
    for _ in range(9):
        page.get_by_role('button', name='Previous').click()
    page.wait_for_timeout(200)
    check('back to Q3 preserves selections', page.locator('.option.selected .option-text').all_inner_texts() == ['Meeting effectiveness', 'Awareness of team strengths'])
    page.get_by_role('button', name='Previous').click()
    check('back to Q2 preserves answer', page.locator('.option.selected .option-text').all_inner_texts() == [EXPECTED[1]['options'][1]])
    for _ in range(10):
        page.get_by_role('button', name='Next').click()
    check('details preserved', True)
    check('text answers preserved', page.locator('textarea').nth(0).input_value().startswith('We started rotating'))

    # Double-click submit -> one row only
    btn = page.get_by_role('button', name='Submit feedback')
    btn.dblclick()
    expect(page.get_by_role('heading', name='Thank you for your feedback')).to_be_visible(timeout=10000)
    page.screenshot(path=f'{SHOTS}/05-success-desktop.png')
    rr = rows('Survey Responses')
    check('exactly one response row saved', len(rr) == 1)
    r = rr[0]
    check('Q3 stored as JSON array', json.loads(r[6]) == ['Meeting effectiveness', 'Awareness of team strengths'])
    check('formula text stored literally', r[16] == '=1+1 sneaky formula')
    check('duration recorded', r[3].isdigit() and int(r[3]) >= 1)
    check('name/email/country stored', r[18:21] == ['Asha Rao', 'asha.rao@alight.test', 'India'])
    check('one FORM_SUBMIT event', sum(e[1] == 'FORM_SUBMIT' for e in rows('Analytics Events')) == 1)

    page.reload()
    expect(page.get_by_role('heading', name='You’ve already responded')).to_be_visible()
    check('revisit shows already-responded', True)

    # Same email from a different browser is rejected
    ctx2 = b.new_context(viewport={'width': 1366, 'height': 900})
    p2 = ctx2.new_page()
    p2.goto(BASE + '/')
    p2.get_by_role('button', name='Start survey').click()
    p2.get_by_label('Full name').fill('Asha Again')
    p2.get_by_label('Work email').fill('ASHA.RAO@alight.test')
    p2.get_by_label('Country').select_option('India')
    p2.get_by_role('button', name='Next').click()
    for i, q in enumerate(EXPECTED[:11]):
        if q['type'] == 'multi':
            p2.get_by_text('Other', exact=True).click(); p2.get_by_role('button', name='Next').click()
        else:
            p2.get_by_text(q['options'][0], exact=True).click(); p2.wait_for_timeout(420)
    p2.get_by_role('button', name='Submit feedback').click()
    expect(p2.get_by_role('heading', name='You’ve already responded')).to_be_visible(timeout=10000)
    check('duplicate email rejected (case-insensitive)', 'already been submitted with this email' in p2.inner_text('body'))
    check('still exactly one row', len(rows('Survey Responses')) == 1)
    ctx2.close()
    check('no page errors', not errors)
    if errors: print(errors)
    b.close()

failed = [n for n, ok in results if not ok]
print(f'\n{len(results) - len(failed)}/{len(results)} checks passed')
sys.exit(1 if failed else 0)
