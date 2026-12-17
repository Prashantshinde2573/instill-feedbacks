"""Seeds the LOCAL EMULATOR ONLY with synthetic traffic across past days (via the real API) so charts can be exercised."""
import json, random, urllib.request, uuid
API = 'http://localhost:8787'
Q = json.load(open('expected_questions.json'))
random.seed(7)
def call(body, offset_ms=0):
    req = urllib.request.Request(API, data=json.dumps(body).encode(), headers={'content-type': 'text/plain', 'x-dev-offset-ms': str(offset_ms)})
    return json.load(urllib.request.urlopen(req))
texts12 = ['Our stand-ups got shorter once we saw how much time status updates took.', 'I noticed I was interrupting more than I thought and adjusted.', 'The meeting effectiveness score helped us cut a recurring meeting.']
texts13 = ['Summaries arrive a bit late after meetings.', 'Would like clearer explanations of how scores are calculated.', 'Notifications were sometimes too frequent.']
texts14 = ['Slack digest of weekly team trends.', 'Benchmarks against similar teams.', 'Coaching tips tailored to the facilitator.']
n_sub = 0
for i in range(40):
    day = random.randint(0, 13)
    off = -day * 86400000 - random.randint(0, 9) * 3600000
    sid = 'seed-' + uuid.uuid4().hex[:12]
    dev = random.choices(['desktop', 'mobile', 'tablet'], [6, 3, 1])[0]
    call({'action': 'public.track', 'payload': {'type': 'FORM_VIEW', 'sessionId': sid, 'device': dev}}, off)
    if random.random() < 0.2: continue
    call({'action': 'public.track', 'payload': {'type': 'FORM_START', 'sessionId': sid, 'device': dev}}, off)
    if random.random() < 0.25:
        call({'action': 'public.track', 'payload': {'type': 'FORM_ABANDON', 'sessionId': sid, 'device': dev, 'metadata': {'step': 4}}}, off + 60000)
        continue
    ans = {}
    for k, q in enumerate(Q):
        qid = f'q{k+1}'
        if q['type'] == 'single': ans[qid] = random.choice(q['options'][:-1] if random.random() < 0.9 else q['options'])
        elif q['type'] == 'multi': ans[qid] = random.sample(q['options'][:7], random.randint(1, 3))
    if random.random() < 0.6: ans['q12'] = random.choice(texts12)
    if random.random() < 0.5: ans['q13'] = random.choice(texts13)
    if random.random() < 0.4: ans['q14'] = random.choice(texts14)
    first = random.choice(['Priya', 'Rahul', 'Meera', 'Arjun', 'Sara', 'John', 'Emily', 'Carlos', 'Aisha', 'Kenji'])
    last = random.choice(['Shah', 'Patel', 'Iyer', 'Smith', 'Garcia', 'Khan', 'Tanaka', 'Brown'])
    country = random.choices(['India', 'United States', 'United Kingdom', 'Philippines', 'Poland'], [5, 3, 1, 1, 1])[0]
    resp = {'name': f'{first} {last}', 'email': f'{first.lower()}.{last.lower()}.{i}@alight.test', 'country': country}
    r = call({'action': 'public.submit', 'payload': {'sessionId': sid, 'submissionKey': 'k-' + sid, 'device': dev, 'answers': ans, 'respondent': resp}}, off + random.randint(150, 420) * 1000)
    assert r['ok'], r
    n_sub += 1
print('seeded submissions:', n_sub)
