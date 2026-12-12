import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { isYmd } from '../lib/date';
import { DESIGNATIONS, DESIG_CATEGORIES, DELIVERY_METHODS } from '../lib/constants';
import { presentationHours, presentationNote, DELIVERY_LABEL, type Delivery } from '../lib/presentation';

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="field-wrap">
      <label className="field-label">{label}</label>
      {children}
      {hint && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{hint}</div>}
    </div>
  );
}

export default function AddManualPage() {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [provider, setProvider] = useState('');
  const [date, setDate] = useState('');
  const [method, setMethod] = useState('');
  const [presenting, setPresenting] = useState(false);
  const [hours, setHours] = useState('');            // attended: credit hours
  const [minutes, setMinutes] = useState('');        // presenting: presentation length
  const [delivery, setDelivery] = useState<Delivery>('first');
  const [selected, setSelected] = useState<string[]>([]);
  const [categories, setCategories] = useState<Record<string, string>>({});
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [ethics, setEthics] = useState(false);
  const [verifiable, setVerifiable] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const calc = presenting ? presentationHours(Number(minutes), delivery) : {};

  // What each designation will be credited, unless the user has typed over it.
  function hoursFor(d: string): string {
    if (overrides[d] !== undefined) return overrides[d];
    if (presenting) return calc[d] !== undefined ? String(calc[d]) : '';
    return hours;
  }

  function toggleDesig(d: string) {
    setSelected(s => (s.includes(d) ? s.filter(x => x !== d) : [...s, d]));
  }

  async function submit() {
    setError('');
    if (!title.trim()) return setError('Title is required');
    if (!provider.trim()) return setError('Provider / sponsor is required');
    if (!isYmd(date)) return setError('Date must be YYYY-MM-DD');
    if (selected.length === 0) return setError('Pick at least one designation');
    const rows = selected.map(d => ({ designation: d, category: categories[d] || null, hours: Number(hoursFor(d)) }));
    if (rows.some(r => !Number.isFinite(r.hours) || r.hours < 0 || hoursFor(r.designation) === '')) {
      return setError('Enter hours for every selected designation');
    }

    // Keep the calculation with the record, as evidence of how the hours were derived.
    const autoNote = presenting ? presentationNote(Number(minutes), delivery, Object.fromEntries(rows.map(r => [r.designation, r.hours]))) : '';
    const finalNotes = [notes.trim(), autoNote].filter(Boolean).join('\n');

    setSaving(true);
    try {
      const { id } = await api.records.create({
        course_title: title.trim(),
        provider: provider.trim(),
        completion_date: date || null,
        delivery_method: method || (presenting ? 'Conference' : null),
        is_verifiable: verifiable,
        is_ethics: ethics,
        notes: finalNotes || null,
        designations: rows,
      });
      navigate(`/records/${id}`);
    } catch (e: any) {
      setError(e.message ?? 'Could not save');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page" style={{ maxWidth: 760 }}>
      <div className="page-header">
        <span className="eyebrow">Add</span>
        <h1>Add Manually</h1>
        <p className="sub">For anything without a certificate: a talk you gave, an exam, reading, or a course you'll attach evidence to later.</p>
      </div>

      <div className="detail-fields">
        <Field label="Title">
          <input className="field-input" value={title} onChange={e => setTitle(e.target.value)} />
        </Field>
        <div className="field-row-2">
          <Field label="Provider / Sponsor">
            <input className="field-input" value={provider} onChange={e => setProvider(e.target.value)} />
          </Field>
          <Field label="Date" hint="YYYY-MM-DD">
            <input className="field-input" type="text" inputMode="numeric" placeholder="YYYY-MM-DD" maxLength={10} value={date} onChange={e => setDate(e.target.value)} />
          </Field>
        </div>

        <Field label="Delivery Method">
          <select className="field-input" value={method} onChange={e => setMethod(e.target.value)}>
            <option value="">{presenting ? 'Conference (default)' : 'Select…'}</option>
            {DELIVERY_METHODS.map(m => <option key={m}>{m}</option>)}
          </select>
        </Field>

        <Field label="Activity">
          <label className="toggle">
            <input type="checkbox" checked={presenting} onChange={e => { setPresenting(e.target.checked); setOverrides({}); }} />
            <span>I presented or taught this (uses each body's presentation credit rules)</span>
          </label>
        </Field>

        {presenting ? (
          <div className="field-row-2">
            <Field label="Presentation length (minutes)">
              <input className="field-input" type="number" min="0" step="5" value={minutes} onChange={e => { setMinutes(e.target.value); setOverrides({}); }} />
            </Field>
            <Field label="Delivery of this material">
              <select className="field-input" value={delivery} onChange={e => { setDelivery(e.target.value as Delivery); setOverrides({}); }}>
                {(Object.keys(DELIVERY_LABEL) as Delivery[]).map(k => <option key={k} value={k}>{DELIVERY_LABEL[k]}</option>)}
              </select>
            </Field>
          </div>
        ) : (
          <Field label="Credit hours" hint="Hours credited by the provider. 1 CPE = 50 minutes for ISACA and the IIA.">
            <input className="field-input" type="number" min="0" step="0.25" value={hours} onChange={e => { setHours(e.target.value); setOverrides({}); }} />
          </Field>
        )}

        <Field label="Applies To">
          <div className="check-group">
            {DESIGNATIONS.map(d => (
              <label key={d} className={`check-chip ${selected.includes(d) ? 'active' : ''}`}>
                <input type="checkbox" checked={selected.includes(d)} onChange={() => toggleDesig(d)} />
                {d}
              </label>
            ))}
          </div>
        </Field>

        {selected.map(d => (
          <div key={d} className="field-row-2">
            <Field label={`${d} category`}>
              <select className="field-input" value={categories[d] ?? ''} onChange={e => setCategories(c => ({ ...c, [d]: e.target.value }))}>
                <option value="">Select…</option>
                {DESIG_CATEGORIES[d].map(c => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field
              label={`${d} hours`}
              hint={presenting && d === 'CISA' && delivery === 'later' ? 'ISACA gives no credit for third or later deliveries.' : undefined}
            >
              <input
                className="field-input" type="number" min="0" step="0.05"
                value={hoursFor(d)}
                onChange={e => setOverrides(o => ({ ...o, [d]: e.target.value }))}
              />
            </Field>
          </div>
        ))}

        {presenting && selected.includes('CIA') && (
          <p className="muted" style={{ fontSize: 12 }}>
            IIA caps presentation credit for CIA holders at 25 hours a year for original presentations and 5 for repeats.
          </p>
        )}

        {(selected.includes('CIA') || selected.includes('CPA')) && (
          <Field label="Ethics Hours">
            <label className="toggle">
              <input type="checkbox" checked={ethics} onChange={e => setEthics(e.target.checked)} />
              <span>Counts as ethics hours (CIA + CPA)</span>
            </label>
          </Field>
        )}

        <Field label="Verifiable (CPA Ontario)" hint="Speaking, courses and exams are verifiable. Casual reading and on-the-job learning are not.">
          <label className="toggle">
            <input type="checkbox" checked={verifiable} onChange={e => setVerifiable(e.target.checked)} />
            <span>{verifiable ? 'Verifiable' : 'Non-verifiable'}</span>
          </label>
        </Field>

        <Field label="Notes" hint={presenting ? 'The hours calculation is added to these notes automatically.' : undefined}>
          <textarea className="field-input" rows={3} value={notes} onChange={e => setNotes(e.target.value)} />
        </Field>
      </div>

      {error && <div className="error-banner" style={{ marginTop: 12 }}>{error}</div>}

      <div className="detail-actions" style={{ marginTop: 16 }}>
        <button className="btn-ghost" onClick={() => navigate('/records')} disabled={saving}>Cancel</button>
        <button className="btn-accept" onClick={submit} disabled={saving}>{saving ? 'Saving…' : 'Add record →'}</button>
      </div>
    </div>
  );
}
