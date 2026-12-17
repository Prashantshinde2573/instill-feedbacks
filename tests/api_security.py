"""API-level security checks against the emulator (same Code.gs that runs in Apps Script)."""
import json, sys, urllib.request, base64
API = 'http://localhost:8787'
def call(action, payload=None, token=None):
    body = json.dumps({'action': action, 'payload': payload or {}, 'token': token}).encode()
    return json.load(urllib.request.urlopen(urllib.request.Request(API, data=body, headers={'content-type': 'text/plain'})))
res = []
def check(n, c): res.append((n, bool(c))); print(('PASS ' if c else 'FAIL ') + n)
ADMIN = ['admin.overview', 'admin.responses', 'admin.response', 'admin.summary', 'admin.performance', 'admin.settings.get', 'admin.settings.update', 'admin.export', 'admin.session', 'admin.logout']
for a in ADMIN:
    r = call(a, {'id': 'x', 'title': 'pwned'})
    check(f'{a} without token -> UNAUTHORIZED', not r['ok'] and r['error']['code'] == 'UNAUTHORIZED')
tok = call('admin.login', {'email': 'admin@alight-pilot.test', 'password': 'Pilot-Admin-2026!'})['data']['token']
body, sig = tok.split('.')
claims = json.loads(base64.urlsafe_b64decode(body + '=' * (-len(body) % 4)))
claims['exp'] += 10**10
forged = base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip('=') + '.' + sig
check('tampered token rejected', call('admin.responses', token=forged)['error']['code'] == 'UNAUTHORIZED')
check('valid token accepted', call('admin.responses', token=tok)['ok'])
check('public cannot send FORM_SUBMIT', call('public.track', {'type': 'FORM_SUBMIT', 'sessionId': 'abcdefgh1'})['error']['code'] == 'VALIDATION')
check('unknown action rejected', call('admin.dropTables')['error']['code'] == 'UNAUTHORIZED' or call('nope')['error']['code'] == 'UNKNOWN_ACTION')
check('invalid answer rejected', call('public.submit', {'sessionId': 'abcdefgh2', 'submissionKey': 'abcdefgh2', 'answers': {'q1': 'Hacked'}})['error']['code'] == 'VALIDATION')
check('public.config exposes no secrets', set(call('public.config')['data'].keys()) == {'title', 'description', 'status'})
ok_ans = {f'q{i}': None for i in range(1, 15)}
check('submit without respondent details rejected', call('public.submit', {'sessionId': 'abcdefgh3', 'submissionKey': 'abcdefgh3', 'answers': {'q1': 'Occasionally', 'q2': 'Slightly', 'q3': ['Other'], 'q4': 'No', 'q5': 'Slightly', 'q6': 'Unsure', 'q7': 'Neutral', 'q8': 'Neutral', 'q9': 'Unsure', 'q10': 'Very likely', 'q11': 'Not disappointed'}, 'respondent': {'name': 'X', 'email': 'x@y.z', 'country': 'Narnia'}})['error']['message'] == 'Please select your country.')
codes = [call('admin.login', {'email': 'admin@alight-pilot.test', 'password': 'nope'})['error']['code'] for _ in range(6)]
check('lockout after 5 failed logins', codes[:5] == ['INVALID_CREDENTIALS'] * 5 and codes[5] == 'TOO_MANY_ATTEMPTS')
check('logout revokes token', call('admin.logout', token=tok)['ok'] and call('admin.responses', token=tok)['error']['code'] == 'UNAUTHORIZED')
f = [n for n, o in res if not o]; print(f'{len(res)-len(f)}/{len(res)} passed'); sys.exit(1 if f else 0)
