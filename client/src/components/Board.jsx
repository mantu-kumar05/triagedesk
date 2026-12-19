import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import SlaBadge from './SlaBadge.jsx';
import IssueForm from './IssueForm.jsx';
import IssueDetail from './IssueDetail.jsx';

const COLUMNS = [
  { key: 'open', title: 'Open' },
  { key: 'in_progress', title: 'In progress' },
  { key: 'resolved', title: 'Resolved' },
  { key: 'closed', title: 'Closed' },
];

export default function Board({ user, users }) {
  const [issues, setIssues] = useState([]);
  const [stats, setStats] = useState(null);
  const [filters, setFilters] = useState({ severity: '', assignee: '', sla: '', q: '' });
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [openId, setOpenId] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const params = new URLSearchParams(Object.entries(filters).filter(([, v]) => v));
      const [list, st] = await Promise.all([api(`/issues?${params}`), api('/stats')]);
      setIssues(list.issues);
      setStats(st);
    } catch (err) {
      setError(err.message);
    }
  }, [filters]);

  useEffect(() => { load(); }, [load]);
  // SLA states change with time, so refresh every minute.
  useEffect(() => { const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);

  const set = (e) => setFilters({ ...filters, [e.target.name]: e.target.value });
  const hasFilters = Object.values(filters).some(Boolean);
  const clearFilters = () => setFilters({ severity: '', assignee: '', sla: '', q: '' });

  return (
    <>
      {stats && (
        <div className="summary">
          <div className="card breached"><span className="big">{stats.sla.breached}</span> breached</div>
          <div className="card at_risk"><span className="big">{stats.sla.at_risk}</span> at risk</div>
          <div className="card on_track"><span className="big">{stats.sla.on_track}</span> on track</div>
          <div className="card"><span className="big">{stats.slaMetPercent == null ? '–' : `${stats.slaMetPercent}%`}</span> resolved on time</div>
          <div className="card"><span className="big">{stats.avgResolutionHours == null ? '–' : `${stats.avgResolutionHours}h`}</span> avg fix time</div>
        </div>
      )}

      <div className="card filters">
        <input name="q" placeholder="Search title…" value={filters.q} onChange={set} />
        <select name="severity" value={filters.severity} onChange={set}>
          <option value="">All severities</option>
          {['critical', 'high', 'medium', 'low'].map((s) => <option key={s}>{s}</option>)}
        </select>
        <select name="assignee" value={filters.assignee} onChange={set}>
          <option value="">Anyone</option>
          <option value="none">Unassigned</option>
          {users.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
        </select>
        <select name="sla" value={filters.sla} onChange={set}>
          <option value="">Any SLA state</option>
          <option value="breached">Breached</option>
          <option value="at_risk">At risk</option>
          <option value="on_track">On track</option>
          <option value="met">Met</option>
          <option value="missed">Missed</option>
        </select>
        <button type="button" onClick={clearFilters} disabled={!hasFilters}>Clear filters</button>
        <button className="primary" onClick={() => setShowForm(true)}>+ New issue</button>
      </div>

      {error && <p className="error">{error}</p>}

      <div className="columns">
        {COLUMNS.map((col) => {
          const items = issues.filter((i) => i.status === col.key);
          return (
            <section key={col.key} className="column">
              <h3>{col.title} <span className="muted">({items.length})</span></h3>
              {items.length === 0 && <p className="muted small">Nothing here.</p>}
              {items.map((i) => (
                <div key={i._id} className={`card issue sev-${i.severity}`} onClick={() => setOpenId(i._id)}>
                  <strong>{i.title}</strong>
                  <div className="row small">
                    <span className={`sev ${i.severity}`}>{i.severity}</span>
                    <span className="muted">{i.assignee ? i.assignee.name : 'Unassigned'}</span>
                  </div>
                  <SlaBadge issue={i} />
                </div>
              ))}
            </section>
          );
        })}
      </div>

      {showForm && <IssueForm user={user} users={users} onClose={() => setShowForm(false)} onSaved={() => { setShowForm(false); load(); }} />}
      {openId && <IssueDetail issueId={openId} user={user} users={users} onClose={() => setOpenId(null)} onChanged={load} />}
    </>
  );
}
