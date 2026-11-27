const LABEL = { open: 'Open', in_progress: 'In progress', resolved: 'Resolved', closed: 'Closed' };
export const CATEGORY = { bug: 'Bug', question: 'Question', account: 'Account', feedback: 'Feedback', other: 'Other' };
export default function StatusBadge({ status }) {
  return <span className={`st st-${status}`}>{LABEL[status] || status}</span>;
}
