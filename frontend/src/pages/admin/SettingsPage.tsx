import { useEffect, useState } from 'react';
import { useAuth } from '../../lib/auth';
import { useAdminData } from '../../lib/useAdminData';
import type { Settings } from '../../lib/types';
import { Button, Card, CardHeader, ErrorState, PageHeader, Skeleton, Toggle } from '../../components/ui';
import { IconCheck, IconCopy, IconExternal, IconLock } from '../../components/Icons';
import { useRefreshKey } from './AdminLayout';

export default function SettingsPage() {
  const { request, invalidate } = useAuth();
  const refreshKey = useRefreshKey();
  const { data, error, loading, reload } = useAdminData<Settings>('admin.settings.get', {}, refreshKey);
  const [form, setForm] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [testState, setTestState] = useState<{ status: 'idle' | 'sending' | 'sent' | 'error'; message?: string }>({ status: 'idle' });

  useEffect(() => { if (data) setForm(data); }, [data]);
  const dirty = !!form && !!data && JSON.stringify(form) !== JSON.stringify(data);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => { setSaved(false); setForm((f) => (f ? { ...f, [k]: v } : f)); };
  const siteLink = `${window.location.origin}/`;
  const link = form?.publicLink || siteLink;

  const save = async () => {
    if (!form) return;
    if (!form.title.trim()) { setSaveError('Survey title is required.'); return; }
    setSaving(true);
    setSaveError(null);
    try {
      await request<Settings>('admin.settings.update', form, { fresh: true });
      invalidate();
      reload();
      setSaved(true);
    } catch (e) {
      setSaveError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const [previewState, setPreviewState] = useState<{ status: 'idle' | 'sending' | 'sent' | 'error'; message?: string }>({ status: 'idle' });
  const sendPreview = async () => {
    setPreviewState({ status: 'sending' });
    try {
      const r = await request<{ to: string }>('admin.thankyou.test', {}, { fresh: true });
      setPreviewState({ status: 'sent', message: `Preview sent to ${r.to}` });
    } catch (e) {
      setPreviewState({ status: 'error', message: (e as Error).message });
    }
  };

  const sendTest = async () => {
    setTestState({ status: 'sending' });
    try {
      const r = await request<{ recipients: string[] }>('admin.notify.test', {}, { fresh: true });
      setTestState({ status: 'sent', message: `Test e-mail sent to ${r.recipients.join(', ')}` });
    } catch (e) {
      setTestState({ status: 'error', message: (e as Error).message });
    }
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* clipboard blocked */ }
  };

  return (
    <div className="page">
      <PageHeader
        title="Settings"
        description="Manage how the public survey is presented. Changes are saved to the Survey Settings tab in Google Sheets."
        actions={<a className="btn btn-primary btn-md" href={link} target="_blank" rel="noreferrer"><IconExternal size={15} /><span>Open form</span></a>}
      />
      {error && <ErrorState message={error} onRetry={reload} />}
      {!form && loading && <Card><Skeleton h={320} /></Card>}
      {form && (
        <>
          <div className="settings-grid">
          <div>
          <Card>
            <CardHeader title="Survey details" />
            <label className="field">
              <span className="field-label">Survey title</span>
              <input className="input" value={form.title} maxLength={200} onChange={(e) => set('title', e.target.value)} />
            </label>
            <label className="field">
              <span className="field-label">Survey description</span>
              <textarea className="textarea" rows={4} maxLength={2000} value={form.description} onChange={(e) => set('description', e.target.value)} />
            </label>
            <Toggle
              label="Survey is active"
              description={form.status === 'active' ? 'The public form is accepting responses.' : 'The public form shows a “survey closed” message and rejects submissions.'}
              checked={form.status === 'active'}
              onChange={(v) => set('status', v ? 'active' : 'inactive')}
            />
          </Card>

          <Card>
            <CardHeader title="Public survey link" />
            <div className="link-row">
              <input className="input mono" value={link} readOnly aria-label="Public survey link" />
              <Button onClick={copy} icon={copied ? <IconCheck size={15} /> : <IconCopy size={15} />}>{copied ? 'Copied' : 'Copy'}</Button>
              <a className="btn btn-secondary btn-md" href={link} target="_blank" rel="noreferrer"><IconExternal size={15} /><span>Open</span></a>
            </div>
            <label className="field">
              <span className="field-label">Custom public link (optional)</span>
              <input className="input" placeholder={siteLink} value={form.publicLink} onChange={(e) => set('publicLink', e.target.value)} />
              <span className="field-help">Use this if the form is shared through a custom domain or link shortener. Leave blank to use this site’s address.</span>
            </label>
          </Card>

          </div>
          <div>
          <Card>
            <CardHeader title="Respondent details" subtitle="Collected on the first step of the survey" />
            <ul className="plain-list">
              <li><IconCheck size={15} /> Full name — required</li>
              <li><IconCheck size={15} /> Work email — required, one response per email address</li>
              <li><IconCheck size={15} /> Country — required, chosen from a list</li>
            </ul>
          </Card>

          <Card>
            <CardHeader title="Email notifications" subtitle="Get an e-mail every time a new response is submitted" />
            <Toggle
              label="Send an e-mail for each new response"
              description={form.notifyEnabled ? 'On — recipients below are e-mailed automatically.' : 'Off — no e-mails are sent.'}
              checked={form.notifyEnabled}
              onChange={(v) => set('notifyEnabled', v)}
            />
            <label className="field" style={{ marginTop: 6 }}>
              <span className="field-label">Send to</span>
              <textarea className="textarea" rows={3} placeholder="name@company.com, teammate@company.com" value={form.notifyEmails} onChange={(e) => set('notifyEmails', e.target.value)} style={{ minHeight: 80 }} />
              <span className="field-help">Separate addresses with commas. Up to 10 recipients. Sent from the Google account that deployed the Apps Script.</span>
            </label>
            <div className="test-row">
              <Button size="sm" onClick={sendTest} loading={testState.status === 'sending'} disabled={dirty || !data?.notifyEmails}>Send test email</Button>
              {dirty && <span className="muted small">Save your changes first.</span>}
              {testState.status === 'sent' && <span className="saved small"><IconCheck size={14} /> {testState.message}</span>}
              {testState.status === 'error' && <span className="small" style={{ color: 'var(--danger)' }}>{testState.message}</span>}
            </div>
          </Card>

          <Card>
            <CardHeader title="Thank-you email" subtitle="Sent automatically to each respondent after they submit" />
            <Toggle
              label="Send a thank-you email to respondents"
              description={form.thanksEnabled ? 'On — every respondent gets this e-mail at the address they entered.' : 'Off — respondents are not e-mailed.'}
              checked={form.thanksEnabled}
              onChange={(v) => set('thanksEnabled', v)}
            />
            <label className="field" style={{ marginTop: 6 }}>
              <span className="field-label">Subject</span>
              <input className="input" maxLength={150} value={form.thanksSubject} onChange={(e) => set('thanksSubject', e.target.value)} />
            </label>
            <label className="field">
              <span className="field-label">Message</span>
              <textarea className="textarea" rows={8} maxLength={3000} value={form.thanksMessage} onChange={(e) => set('thanksMessage', e.target.value)} />
              <span className="field-help">Write <code>{'{name}'}</code> to insert the respondent’s first name. Leave a blank line between paragraphs.</span>
            </label>
            <div className="test-row">
              <Button size="sm" onClick={sendPreview} loading={previewState.status === 'sending'} disabled={dirty}>Send preview to me</Button>
              {dirty && <span className="muted small">Save your changes first.</span>}
              {previewState.status === 'sent' && <span className="saved small"><IconCheck size={14} /> {previewState.message}</span>}
              {previewState.status === 'error' && <span className="small" style={{ color: 'var(--danger)' }}>{previewState.message}</span>}
            </div>
          </Card>

          <Card className="locked-card">
            <div className="locked"><IconLock size={16} /><div><strong>Questions are locked</strong><p className="muted small">The 14 approved questions and answer options cannot be edited, so that results stay comparable across all responses.</p></div></div>
          </Card>

          </div>
          </div>

          {(dirty || saving || saveError || saved) && (
          <div className="save-bar">
            {saveError && <ErrorState message={saveError} />}
            {saved && !dirty && <span className="saved"><IconCheck size={15} /> Saved to Google Sheets</span>}
            <Button onClick={() => { setForm(data); setSaveError(null); }} disabled={!dirty || saving}>Discard</Button>
            <Button variant="primary" onClick={save} loading={saving} disabled={!dirty}>Save changes</Button>
          </div>
          )}
        </>
      )}
    </div>
  );
}
