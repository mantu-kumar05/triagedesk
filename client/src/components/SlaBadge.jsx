const TEXT = { on_track: 'On track', at_risk: 'At risk', breached: 'Breached', met: 'SLA met', missed: 'SLA missed' };

// Shows the SLA state, plus time left (or how late) for unresolved issues.
export default function SlaBadge({ issue }) {
  let extra = '';
  if (issue.hoursLeft != null) {
    const h = Math.abs(issue.hoursLeft);
    const text = h >= 48 ? `${Math.round(h / 24)}d` : `${h}h`;
    extra = issue.hoursLeft >= 0 ? ` · ${text} left` : ` · ${text} late`;
  }
  return <span className={`badge sla-${issue.sla}`}>{TEXT[issue.sla]}{extra}</span>;
}
