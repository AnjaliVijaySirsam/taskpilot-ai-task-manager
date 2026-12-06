import type { Summary } from '../api/types';

export function SummaryBar({ summary }: { summary: Summary | null }) {
  if (!summary) return null;
  const stats: Array<[string, number]> = [
    ['To do', summary.byStatus.todo],
    ['In progress', summary.byStatus.in_progress],
    ['Done', summary.byStatus.done],
    ['Overdue', summary.overdue],
    ['Due in 7 days', summary.dueThisWeek],
  ];
  return (
    <dl className="summary" aria-label="Task summary">
      {stats.map(([label, value]) => (
        <div key={label} className={label === 'Overdue' && value > 0 ? 'stat stat-alert' : 'stat'}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
