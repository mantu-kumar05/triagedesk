import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import SlaBadge from './SlaBadge.jsx';

// The next status buttons to show. The server still checks permission.
const NEXT = {
  open: [['in_progress', 'Start work']],
  in_progress: [['resolved', 'Mark resolved'], ['open', 'Move back to open']],
  resolved: [['closed', 'Close (lead)'], ['in_progress', 'Reopen']],
  closed: [],
};

export default function IssueDetail({ issueId, user, users, onClose, onChanged }) {
  const [issue, setIssue] = useState(null);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try { setIssue((await api(`/issues/${issueId}`)).issue); } catch (err) { setError(err.message); }
  }, [issueId]);
  useEffect(() => { load(); }, [load]);

  // Run an API call, show any error, then refresh this panel and the board.
  async function act(path, options) {
    setError('');
    try {
      const d = await api(path, options);
      setIssue(d.issue);
      onChanged();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    }
  }

  async function addComment(e) {
    e.preventDefault();
    if (await act(`/issues/${issueId}/comments`, { method: 'POST', body: { text: comment } })) setComment('');
  }

  const isLead = user.role === 'lead';

  return (
    <div className="overlay" onClick={onClose}>
      <div className="card modal wide" onClick={(e) => e.stopPropagation()}>
        {!issue ? <p>{error || 'Loading…'}</p> : (
          <>
            <div className="row">
              <h2>{issue.title}</h2>
              <button onClick={onClose}>✕</button>
            </div>
            <div className="row small">
              <span className={`sev ${issue.severity}`}>{issue.severity}</span>
              <span className="badge">{issue.status.replace('_', ' ')}</span>
              <SlaBadge issue={issue} />
              <span className="muted">Due {new Date(issue.dueAt).toLocaleString()}</span>
            </div>
            <p>{issue.description || <span className="muted">No description.</span>}</p>
            <p className="muted small">Reported by {issue.reporter?.name} · Assigned to {issue.assignee?.name || 'nobody'}</p>

            {error && <p className="error">{error}</p>}

            <div className="row">
              {NEXT[issue.status].map(([to, label]) => (
                <button key={to} className="primary" onClick={() => act(`/issues/${issueId}/status`, { method: 'POST', body: { status: to } })}>{label}</button>
              ))}
            </div>

            {isLead && issue.status !== 'closed' && (
              <div className="row lead-tools">
                <label className="small muted">Assignee
                  <select value={issue.assignee?._id || ''} onChange={(e) => act(`/issues/${issueId}`, { method: 'PATCH', body: { assignee: e.target.value || null } })}>
                    <option value="">Unassigned</option>
                    {users.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
                  </select>
                </label>
                <label className="small muted">Severity
                  <select value={issue.severity} onChange={(e) => act(`/issues/${issueId}`, { method: 'PATCH', body: { severity: e.target.value } })}>
                    {['critical', 'high', 'medium', 'low'].map((s) => <option key={s}>{s}</option>)}
                  </select>
                </label>
              </div>
            )}

            <h3>Comments</h3>
            {issue.comments.length === 0 && <p className="muted small">No comments yet.</p>}
            {issue.comments.map((c) => (
              <p key={c._id} className="comment"><strong>{c.author?.name}</strong> <span className="muted small">{new Date(c.createdAt).toLocaleString()}</span><br />{c.text}</p>
            ))}
            <form className="row" onSubmit={addComment}>
              <input placeholder="Add a comment…" value={comment} onChange={(e) => setComment(e.target.value)} />
              <button className="primary">Post</button>
            </form>

            <h3>History</h3>
            <ul className="list small">
              {issue.history.map((h, i) => (
                <li key={i}>{new Date(h.at).toLocaleString()} · {h.by?.name || 'system'} · {h.action}{h.detail ? ` (${h.detail})` : ''}</li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
