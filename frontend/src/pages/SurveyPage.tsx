import { useCallback, useEffect, useRef, useState } from 'react';
import { apiCall, ApiError } from '../lib/api';
import type { PublicConfig, Respondent } from '../lib/types';
import { COUNTRIES } from '../survey/countries';
import { deviceType, installAbandonTracking, markSubmitted, sessionId, startedAt, trackStart, trackView, uuid } from '../lib/tracking';
import { EXCLUSIVE_OPTION, MAX_TEXT, PRIVACY_NOTE, QUESTION_BY_ID, QUESTIONS, STEPS, type Answers, type Question, type QuestionId } from '../survey/questions';
import { Button, Logo, Spinner } from '../components/ui';
import { IconAlert, IconArrowRight, IconCheck, IconChevronLeft, IconClock, IconLock, IconShield } from '../components/Icons';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOTAL_STEPS = STEPS.length + 1; // step 0 = respondent details, then the question steps

const STORE_ANSWERS = 'ia.answers';
const STORE_STEP = 'ia.step';
const STORE_SUBKEY = 'ia.subkey';
const STORE_DONE = 'ia.submitted';
const STORE_RESPONDENT = 'ia.respondent';

type Phase = 'intro' | 'questions' | 'done' | 'already';

const readJSON = <T,>(store: Storage, k: string, fallback: T): T => {
  try { const v = store.getItem(k); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
};

function isAnswered(q: Question, a: Answers): boolean {
  const v = a[q.id];
  if (q.type === 'multi') return Array.isArray(v) && v.length > 0;
  return typeof v === 'string' && v.trim() !== '';
}

export default function SurveyPage() {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>(() => (readJSON(localStorage, STORE_DONE, null) ? 'already' : 'intro'));
  const [answers, setAnswers] = useState<Answers>(() => readJSON(sessionStorage, STORE_ANSWERS, {}));
  const [step, setStep] = useState<number>(() => Math.min(readJSON(sessionStorage, STORE_STEP, 0), TOTAL_STEPS - 1));
  const [dir, setDir] = useState<'fwd' | 'back'>('fwd');
  const [stepError, setStepError] = useState<string | null>(null);
  const [respondent, setRespondent] = useState<Respondent>(() => readJSON(sessionStorage, STORE_RESPONDENT, { name: '', email: '', country: '' }));
  const [alreadyMsg, setAlreadyMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const advanceTimer = useRef<number | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const stepRef = useRef(step);
  const answersRef = useRef(answers);
  stepRef.current = step;
  answersRef.current = answers;

  const loadConfig = useCallback(() => {
    setConfigError(null);
    apiCall<PublicConfig>('public.config', {}, { retries: 2 })
      .then(setConfig)
      .catch((e: Error) => setConfigError(e.message));
  }, []);
  useEffect(loadConfig, [loadConfig]);

  useEffect(() => { if (config?.status === 'active' && phase !== 'already') trackView(); }, [config, phase]);
  useEffect(() => { if (config?.title) document.title = `${config.title} · Instill`; }, [config]);
  useEffect(() => installAbandonTracking(() => stepRef.current + 1, () => QUESTIONS.filter((q) => isAnswered(q, answersRef.current)).length), []);
  useEffect(() => { try { sessionStorage.setItem(STORE_ANSWERS, JSON.stringify(answers)); } catch { /* ignore */ } }, [answers]);
  useEffect(() => { try { sessionStorage.setItem(STORE_STEP, JSON.stringify(step)); } catch { /* ignore */ } }, [step]);
  useEffect(() => { try { sessionStorage.setItem(STORE_RESPONDENT, JSON.stringify(respondent)); } catch { /* ignore */ } }, [respondent]);
  useEffect(() => { if (phase === 'questions') headingRef.current?.focus({ preventScroll: true }); }, [step, phase]);
  useEffect(() => () => { if (advanceTimer.current) clearTimeout(advanceTimer.current); }, []);

  const isDetails = step === 0;
  const stepQuestions = isDetails ? [] : STEPS[step - 1].map((id) => QUESTION_BY_ID[id]);
  const isLast = step === TOTAL_STEPS - 1;
  const answeredCount = QUESTIONS.filter((q) => isAnswered(q, answers)).length;
  const progress = phase === 'questions' ? Math.round(((step + (isLast ? 1 : 0)) / TOTAL_STEPS) * 100) : phase === 'intro' ? 0 : 100;

  const validateDetails = (r: Respondent) => {
    if (!r.name.trim()) return 'Please enter your name.';
    if (!EMAIL_RE.test(r.email.trim())) return 'Please enter a valid email address.';
    if (!COUNTRIES.includes(r.country)) return 'Please select your country.';
    return null;
  };

  const validateStep = (idx: number, a: Answers) => {
    if (idx === 0) return validateDetails(respondent);
    const missing = STEPS[idx - 1].map((id) => QUESTION_BY_ID[id]).filter((q) => q.required && !isAnswered(q, a));
    return missing.length ? `Please answer question ${missing.map((q) => q.number).join(', ')} to continue.` : null;
  };

  const goTo = (idx: number, direction: 'fwd' | 'back') => {
    if (advanceTimer.current) { clearTimeout(advanceTimer.current); advanceTimer.current = null; }
    setDir(direction);
    setStepError(null);
    setStep(idx);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const next = () => {
    const err = validateStep(step, answers);
    if (err) { setStepError(err); return; }
    if (!isLast) goTo(step + 1, 'fwd');
  };

  const setAnswer = (id: QuestionId, value: string | string[]) => {
    trackStart();
    setStepError(null);
    setAnswers((prev) => ({ ...prev, [id]: value }));
  };

  const chooseSingle = (q: Question, option: string) => {
    const wasAnswered = isAnswered(q, answers);
    setAnswer(q.id, option);
    // Gentle auto-advance on first answer only, so changing an answer never jumps away.
    if (!wasAnswered && !isDetails && STEPS[step - 1].length === 1 && !isLast) {
      const from = step;
      advanceTimer.current = window.setTimeout(() => { if (stepRef.current === from) goTo(from + 1, 'fwd'); }, 320);
    }
  };

  const toggleMulti = (q: Question, option: string) => {
    const cur = (answers[q.id] as string[] | undefined) || [];
    let nextVal: string[];
    if (cur.includes(option)) nextVal = cur.filter((o) => o !== option);
    else if (option === EXCLUSIVE_OPTION) nextVal = [EXCLUSIVE_OPTION];
    else nextVal = [...cur.filter((o) => o !== EXCLUSIVE_OPTION), option];
    nextVal = q.options!.filter((o) => nextVal.includes(o));
    setAnswer(q.id, nextVal);
  };

  const submit = async () => {
    if (submitting) return;
    for (let i = 0; i < TOTAL_STEPS; i++) {
      const err = validateStep(i, answers);
      if (err) { goTo(i, 'back'); setStepError(err); return; }
    }

    let key = sessionStorage.getItem(STORE_SUBKEY);
    if (!key) { key = uuid(); sessionStorage.setItem(STORE_SUBKEY, key); }
    const started = startedAt();
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await apiCall<{ responseId: string }>('public.submit', {
        sessionId: sessionId(),
        submissionKey: key,
        device: deviceType(),
        clientDurationSec: started ? Math.round((Date.now() - started) / 1000) : undefined,
        respondent: { name: respondent.name.trim(), email: respondent.email.trim(), country: respondent.country },
        answers
      }, { retries: 3 });
      markSubmitted();
      localStorage.setItem(STORE_DONE, JSON.stringify({ at: Date.now(), id: res.responseId }));
      sessionStorage.removeItem(STORE_ANSWERS);
      sessionStorage.removeItem(STORE_STEP);
      sessionStorage.removeItem(STORE_SUBKEY);
      sessionStorage.removeItem(STORE_RESPONDENT);
      setPhase('done');
      window.scrollTo({ top: 0 });
    } catch (e) {
      const err = e as ApiError;
      if (err.code === 'SURVEY_INACTIVE') setConfig((c) => (c ? { ...c, status: 'inactive' } : c));
      if (err.code === 'ALREADY_SUBMITTED') {
        markSubmitted();
        setAlreadyMsg(err.message);
        setPhase('already');
        window.scrollTo({ top: 0 });
        return;
      }
      setSubmitError(err.message || 'We could not submit your response. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !(e.target instanceof HTMLTextAreaElement) && !(e.target instanceof HTMLButtonElement) && phase === 'questions') {
      e.preventDefault();
      if (isLast) void submit(); else next();
    }
  };

  const shell = (children: React.ReactNode) => (
    <div className="survey-shell" onKeyDown={onKeyDown}>
      <header className="survey-top">
        <a href="https://instill.ai" target="_blank" rel="noreferrer" aria-label="Instill website"><Logo inverted /></a>
        <span className="survey-top-title">Experience survey</span>
      </header>
      {phase === 'questions' && (
        <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label="Survey progress">
          <div className="progress-fill" style={{ width: `${Math.max(progress, 2)}%` }} />
        </div>
      )}
      <main className="survey-main">{children}</main>
      <footer className="survey-footer">
        <IconLock size={13} />
        <span>Responses are kept confidential and reported in aggregate.</span>
      </footer>
    </div>
  );

  if (!config) {
    return shell(
      <div className="survey-card center-card">
        {configError ? (
          <>
            <IconAlert size={28} />
            <h2>We couldn’t load the survey</h2>
            <p className="muted">{configError}</p>
            <Button variant="primary" onClick={loadConfig}>Try again</Button>
          </>
        ) : <Spinner />}
      </div>
    );
  }

  if (config.status === 'inactive' && phase !== 'done') {
    return shell(
      <div className="survey-card center-card">
        <div className="status-icon muted-icon"><IconClock size={26} /></div>
        <h2>This survey is currently closed</h2>
        <p className="muted">{config.title} is not accepting responses right now. Thank you for your interest — please check back later or contact your Instill pilot coordinator.</p>
      </div>
    );
  }

  if (phase === 'already' || phase === 'done') {
    return shell(
      <div className="survey-card center-card success-card">
        <div className="status-icon success-icon"><IconCheck size={28} /></div>
        <h2>{phase === 'done' ? 'Thank you for your feedback' : 'You’ve already responded'}</h2>
        <p className="muted">
          {phase === 'done'
            ? 'Your response has been recorded. Your candid input will help shape how Instill could support teams at Alight.'
            : alreadyMsg || 'A response has already been submitted from this browser. Thank you for taking part in the Instill pilot.'}
        </p>
        <a className="btn btn-secondary btn-md" href="https://instill.ai" target="_blank" rel="noreferrer"><span>Learn more about Instill</span></a>
      </div>
    );
  }

  if (phase === 'intro') {
    return shell(
      <div className="survey-card intro-card">
        <span className="eyebrow">Instill pilot · Alight</span>
        <h1 className="intro-title">{config.title}</h1>
        <p className="intro-desc">{config.description}</p>
        <div className="intro-meta">
          <span><IconClock size={15} /> Estimated completion time: 5–6 minutes</span>
          <span><IconShield size={15} /> Confidential</span>
          <span>14 questions · 3 optional</span>
        </div>
        <div className="privacy-note"><IconLock size={15} /><span>{PRIVACY_NOTE}</span></div>
        <Button variant="primary" size="lg" onClick={() => { setPhase('questions'); window.scrollTo({ top: 0 }); }} icon={undefined}>
          {answeredCount ? 'Continue survey' : 'Start survey'} <IconArrowRight size={16} />
        </Button>
      </div>
    );
  }

  const first = stepQuestions[0];
  const counter = isDetails
    ? 'Your details'
    : stepQuestions.length > 1
      ? `Questions ${first.number}–${stepQuestions[stepQuestions.length - 1].number} of ${QUESTIONS.length}`
      : `Question ${first.number} of ${QUESTIONS.length}`;
  const setField = (k: keyof Respondent, v: string) => { trackStart(); setStepError(null); setRespondent((r) => ({ ...r, [k]: v })); };

  return shell(
    <div className="survey-card">
      <div key={step} className={`step step-${dir}`}>
        <div className="step-meta">
          <span>{counter}</span>
          <span>{Math.round((step / TOTAL_STEPS) * 100)}% complete</span>
        </div>

        {isDetails && (
          <div className="details-step">
            <h2 className="step-heading" tabIndex={-1} ref={headingRef}>Tell us about you</h2>
            <p className="muted details-intro">All fields are required. Your details are only visible to the survey administrators.</p>
            <label className="field">
              <span className="field-label">Full name <span className="req">*</span></span>
              <input className="input" autoComplete="name" value={respondent.name} maxLength={120} onChange={(e) => setField('name', e.target.value)} placeholder="Your full name" />
            </label>
            <label className="field">
              <span className="field-label">Work email <span className="req">*</span></span>
              <input className="input" type="email" autoComplete="email" value={respondent.email} maxLength={254} onChange={(e) => setField('email', e.target.value)} placeholder="name@company.com" />
            </label>
            <label className="field">
              <span className="field-label">Country <span className="req">*</span></span>
              <select className={`input select-input ${respondent.country ? '' : 'is-placeholder'}`} autoComplete="country-name" value={respondent.country} onChange={(e) => setField('country', e.target.value)}>
                <option value="" disabled>Select your country</option>
                {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          </div>
        )}

        {stepQuestions.length > 1 && (
          <>
            <h2 className="step-heading" tabIndex={-1} ref={headingRef}>Your written feedback</h2>
            <div className="privacy-note"><IconLock size={15} /><span>{PRIVACY_NOTE}</span></div>
          </>
        )}

        {stepQuestions.map((q, i) => (
          <fieldset key={q.id} className="question" aria-describedby={stepError ? 'step-error' : undefined}>
            <legend>
              <span className="qbadge">{q.number}</span>
              {stepQuestions.length === 1
                ? <h2 className="qtext" tabIndex={-1} ref={i === 0 ? headingRef : undefined}>{q.text}{q.required && <span className="req" aria-label="required"> *</span>}</h2>
                : <span className="qtext qtext-sm">{q.text}</span>}
            </legend>

            {q.type === 'single' && (
              <div className="options" role="radiogroup" aria-required={q.required}>
                {q.options!.map((o) => {
                  const checked = answers[q.id] === o;
                  return (
                    <label key={o} className={`option ${checked ? 'selected' : ''}`}>
                      <input type="radio" name={q.id} value={o} checked={checked} onChange={() => chooseSingle(q, o)} />
                      <span className="option-mark radio" aria-hidden />
                      <span className="option-text">{o}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {q.type === 'multi' && (
              <>
                <p className="hint">Select all that apply.</p>
                <div className="options">
                  {q.options!.map((o) => {
                    const checked = ((answers[q.id] as string[] | undefined) || []).includes(o);
                    return (
                      <label key={o} className={`option ${checked ? 'selected' : ''}`}>
                        <input type="checkbox" name={q.id} value={o} checked={checked} onChange={() => toggleMulti(q, o)} />
                        <span className="option-mark checkbox" aria-hidden><IconCheck size={12} /></span>
                        <span className="option-text">{o}</span>
                      </label>
                    );
                  })}
                </div>
              </>
            )}

            {q.type === 'text' && (
              <div className="textarea-wrap">
                <textarea
                  className="textarea"
                  rows={4}
                  maxLength={MAX_TEXT}
                  value={(answers[q.id] as string) || ''}
                  onChange={(e) => setAnswer(q.id, e.target.value)}
                  placeholder="Type your answer (optional)"
                  aria-label={q.text}
                />
                <span className="char-count">{((answers[q.id] as string) || '').length}/{MAX_TEXT}</span>
              </div>
            )}
          </fieldset>
        ))}

        {(stepError || submitError) && (
          <div id="step-error" className="form-error" role="alert"><IconAlert size={16} /> {stepError || submitError}</div>
        )}

        <div className="step-nav">
          <Button variant="ghost" onClick={() => (step === 0 ? setPhase('intro') : goTo(step - 1, 'back'))} icon={<IconChevronLeft size={16} />}>Previous</Button>
          {isLast ? (
            <Button variant="primary" size="lg" onClick={submit} loading={submitting}>{submitting ? 'Submitting…' : 'Submit feedback'}</Button>
          ) : (
            <Button variant="primary" size="lg" onClick={next}>Next <IconArrowRight size={16} /></Button>
          )}
        </div>
      </div>
    </div>
  );
}

