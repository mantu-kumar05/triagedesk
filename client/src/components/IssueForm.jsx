import { useState } from 'react';
import { api } from '../api.js';

const SLA_TEXT = { critical: 'fix within 4 hours', high: 'fix within 24 hours', medium: 'fix within 3 days', low: 'fix within 7 days' };

export default function IssueForm({ user, users, onClose, onSaved }) {
  const [form, setForm] = useState({ title: '', description: '', severity: 'medium', assignee: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const body = { title: form.title, description: form.description, severity: form.severity };
      if (form.assignee) body.assignee = form.assignee;
      await api('/issues', { method: 'POST', body });
      onSaved();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <form className="card modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>New issue</h2>
        <input name="title" placeholder="Title (what is broken?)" value={form.title} onChange={change} required />
        <textarea name="description" rows="4" placeholder="Steps to reproduce, expected vs actual…" value={form.description} onChange={change} />
        <label className="small muted">Severity: {SLA_TEXT[form.severity]}</label>
        <select name="severity" value={form.severity} onChange={change}>
          {['critical', 'high', 'medium', 'low'].map((s) => <option key={s}>{s}</option>)}
        </select>
        {user.role === 'lead' && (
          <select name="assignee" value={form.assignee} onChange={change}>
            <option value="">Unassigned</option>
            {users.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
          </select>
        )}
        {error && <p className="error">{error}</p>}
        <div className="row">
          <button type="button" onClick={onClose}>Cancel</button>
          <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Create issue'}</button>
        </div>
      </form>
    </div>
  );
}
