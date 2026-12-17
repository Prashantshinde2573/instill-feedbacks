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

  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* clipboard blocked */ }
  };

  return (
    <div className="page page-narrow">
      <PageHeader title="Settings" description="Manage how the public survey is presented. Changes are saved to the Survey Settings tab in Google Sheets." />
      {error && <ErrorState message={error} onRetry={reload} />}
      {!form && loading && <Card><Skeleton h={320} /></Card>}
      {form && (
        <>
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
            <CardHeader title="Privacy" subtitle="The pilot proposes anonymous responses reported in aggregate." />
            <Toggle
              label="Anonymous response mode"
              description="When on, no identity is collected and respondent identifiers are hidden across the dashboard and exports."
              checked={form.anonymousMode}
              onChange={(v) => set('anonymousMode', v)}
            />
            <label className={`field ${form.anonymousMode ? 'disabled' : ''}`}>
              <span className="field-label">Identity collection</span>
              <select className="input" value={form.identityCollection} disabled={form.anonymousMode} onChange={(e) => set('identityCollection', e.target.value as Settings['identityCollection'])}>
                <option value="off">Off — do not ask for identity</option>
                <option value="optional">Optional — ask for work email, may be left blank</option>
                <option value="required">Required — work email must be provided</option>
              </select>
              <span className="field-help">{form.anonymousMode ? 'Turn off anonymous mode to enable identity collection.' : 'Respondents will see an email field on the final step.'}</span>
            </label>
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

          <Card className="locked-card">
            <div className="locked"><IconLock size={16} /><div><strong>Questions are locked</strong><p className="muted small">The 14 approved questions and answer options cannot be edited, so that results stay comparable across all responses.</p></div></div>
          </Card>

          <div className="save-bar">
            {saveError && <ErrorState message={saveError} />}
            {saved && !dirty && <span className="saved"><IconCheck size={15} /> Saved to Google Sheets</span>}
            <Button onClick={() => { setForm(data); setSaveError(null); }} disabled={!dirty || saving}>Discard</Button>
            <Button variant="primary" onClick={save} loading={saving} disabled={!dirty}>Save changes</Button>
          </div>
        </>
      )}
    </div>
  );
}
