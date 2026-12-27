import { Icon } from '../../shared/icons'
import { EmptyState } from '../../shared/ui'
import { downloadReportCsv } from '../../shared/reportExport'
import { Pie, GroupedBars, Trend } from '../../shared/charts'
import { useCaseMetrics, type CaseMetricsData } from './useCaseMetrics'

const PRIORITY_LABELS: [string, string][] = [
  ['critical', 'Critical'],
  ['high', 'High'],
  ['medium', 'Medium'],
  ['low', 'Low'],
]

const STATUS_COLOR: Record<string, string> = {
  open: 'var(--med)',
  new: 'var(--accent)',
  investigating: 'var(--high)',
  resolved: 'var(--ok)',
  closed: 'var(--tx-faint)',
  unknown: 'var(--tx-faint)',
}

function formatDuration(hours: number): string {
  if (!hours || hours <= 0) return '0m'
  if (hours < 1 / 60) return `${Math.max(1, Math.round(hours * 3600))}s`
  if (hours < 1) return `${Math.round(hours * 60)}m`
  if (hours < 24) return `${hours.toFixed(1)}h`
  return `${(hours / 24).toFixed(1)}d`
}

function successRate(resolved: number, assigned: number): number {
  if (!assigned) return 0
  return Math.round((resolved / assigned) * 100)
}

export default function MetricsScreen() {
  const { data, phase, error, reload } = useCaseMetrics()
  const hasCases = data ? data.totalCases > 0 || data.byPriority.some((p) => p.count > 0) || data.byStatus.some((s) => s.count > 0) : false

  return (
    <>
      <div className="flex items-center gap-3 flex-wrap px-[22px] py-[13px] border-b border-line">
        <span className="text-[11px] font-semibold tracking-[0.06em] uppercase text-tx-3">All-time case metrics</span>
        <div className="flex-1" />
        <button className="btn ghost icon" title="Refresh" onClick={reload}><Icon name="refresh" /></button>
        <button
          className="btn primary"
          disabled={!data || phase !== 'ready'}
          onClick={() => data && downloadReportCsv('vigil-case-metrics-all-time.csv', data)}
        ><Icon name="download" /> Export report</button>
      </div>

      {phase === 'loading' && <EmptyState loading icon="bars" title="Loading case metrics…" />}
      {phase === 'error' && <EmptyState error icon="alert" title="Couldn’t load case metrics" body={error} primary={{ label: 'Retry', onClick: reload, icon: 'refresh' }} />}
      {phase === 'ready' && data && (hasCases ? (
        <MetricsBody data={data} />
      ) : (
        <EmptyState
          icon="bars"
          title="No case metrics yet"
          body="Create or import cases to populate priority, status, response time, and analyst performance metrics."
        />
      ))}
    </>
  )
}

function MetricsBody({ data }: { data: CaseMetricsData }) {
  const { totalCases, openCases, criticalCases, mttdHours, mttrHours, resolvedCases, mttdByPriority, mttrByPriority, byPriority, byStatus, analysts } = data

  if (totalCases === 0) {
    return (
      <div className="text-sm text-tx-3 py-20 text-center">
        No case metrics yet. Metrics populate after findings are uploaded and cases are created.
      </div>
    )
  }

  const priorityRows = byPriority.map((p) => ({
    label: (PRIORITY_LABELS.find(([k]) => k === p.priority)?.[1]) || p.priority,
    a: p.count,
    b: p.closed_count,
  }))

  const statusTotal = byStatus.reduce((acc, s) => acc + s.count, 0)
  const statusSegs = byStatus.map((s) => ({
    v: statusTotal ? s.count / statusTotal : 0,
    color: STATUS_COLOR[s.status] || 'var(--tx-faint)',
    label: s.status,
  }))

  const rtLabels = PRIORITY_LABELS.map(([, label]) => label)
  const largestHours = Math.max(0, ...Object.values(mttdByPriority), ...Object.values(mttrByPriority))
  const trendUnit = largestHours < 1 / 60 ? 's' : largestHours < 1 ? 'm' : 'h'
  const toTrendValue = (hours: number) => {
    const value = trendUnit === 's' ? hours * 3600 : trendUnit === 'm' ? hours * 60 : hours
    return Number(value.toFixed(trendUnit === 's' ? 1 : 2))
  }
  const mttdSeries = PRIORITY_LABELS.map(([k]) => toTrendValue(mttdByPriority[k] ?? 0))
  const mttrSeries = PRIORITY_LABELS.map(([k]) => toTrendValue(mttrByPriority[k] ?? 0))
  const unassignedCases = analysts
    .filter((a) => a.analyst_id === 'unassigned')
    .reduce((total, a) => total + a.cases_assigned, 0)

  return (
    <>
      <div className="grid grid-cols-4 border-b border-line">
        <Kpi label="Total Cases" note="across all sources">
          <span className="text-[30px] font-semibold tracking-[-0.02em] leading-[1.1]">{totalCases}</span>
        </Kpi>
        <Kpi label="Open Cases" note={`${criticalCases} critical`}>
          <span className="text-[30px] font-semibold tracking-[-0.02em] leading-[1.1] text-high">{openCases}</span>
        </Kpi>
        <Kpi label="MTTD" note="saved detection time or oldest finding to case creation">
          <span className="text-[30px] font-semibold tracking-[-0.02em] leading-[1.1]">{formatDuration(mttdHours)}</span>
        </Kpi>
        <Kpi label="MTTR" note={resolvedCases ? 'mean time to resolve' : 'no resolved cases yet'}>
          <span className="text-[30px] font-semibold tracking-[-0.02em] leading-[1.1]">{resolvedCases ? formatDuration(mttrHours) : '—'}</span>
        </Kpi>
      </div>

      <div className="px-[22px] pt-5 pb-3">
        <div className="grid gap-3 grid-cols-[1.6fr_1fr]">
          <div className="card card-sq">
            <div className="card-h">
              <h3 className="text-[14.5px]">Cases by priority</h3>
              <span className="flex-1" />
              <div className="trend-legend">
                <span className="li"><span className="ln" style={{ background: 'var(--accent)' }} />Total</span>
                <span className="li"><span className="ln" style={{ background: 'var(--ok)' }} />Closed</span>
              </div>
            </div>
            <div className="card-b">
              {priorityRows.length ? (
                <GroupedBars rows={priorityRows} />
              ) : (
                <div className="text-sm text-tx-3 py-10 text-center">No cases in range.</div>
              )}
            </div>
          </div>
          <div className="card card-sq">
            <div className="card-h"><h3 className="text-[14.5px]">Status distribution</h3></div>
            <div className="card-b">
              {statusTotal ? (
                <div className="donut-wrap">
                  <Pie segs={statusSegs} size={180} />
                  <div className="legend">
                    {byStatus.map((s) => (
                      <div className="li" key={s.status}>
                        <span className="sw" style={{ background: STATUS_COLOR[s.status] || 'var(--tx-faint)' }} />
                        <span className="capitalize">{s.status}</span>
                        <span className="v">{s.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-sm text-tx-3 py-10 text-center">No cases in range.</div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="px-[22px] pb-3">
        <div className="card card-sq">
          <div className="card-h">
            <h3 className="text-[14.5px]">Response time trends (MTTD vs MTTR)</h3>
            <span className="flex-1" />
            <div className="trend-legend">
              <span className="li"><span className="ln" style={{ background: 'var(--accent)' }} />MTTD ({trendUnit})</span>
              <span className="li"><span className="ln" style={{ background: 'var(--ok)' }} />MTTR ({trendUnit})</span>
            </div>
          </div>
          <div className="card-b">
            <Trend
              seriesA={mttdSeries}
              seriesB={mttrSeries}
              labels={rtLabels}
              pointLabels={rtLabels}
              names={[`MTTD (${trendUnit})`, `MTTR (${trendUnit})`]}
            />
            {!resolvedCases && <div className="text-xs text-tx-3 pt-2">MTTD is calculated from the available finding and case timestamps. MTTR will appear after a case is resolved.</div>}
          </div>
        </div>
      </div>

      <div className="px-[22px] pb-6">
        <div className="card card-sq">
          <div className="card-h">
            <h3 className="text-[14.5px]">Analyst performance</h3>
            <span className="flex-1" />
            <span className="text-xs text-tx-3">{analysts.length} assignees · {unassignedCases} unassigned cases</span>
          </div>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Analyst</th>
                  <th>Assigned</th>
                  <th>Closed</th>
                  <th>Avg Resolution</th>
                  <th>Success Rate</th>
                </tr>
              </thead>
              <tbody>
                {analysts.length === 0 && (
                  <tr><td colSpan={5}><EmptyState table compact icon="lock" title="No analyst activity yet" body="Assigned and resolved cases will populate this table." /></td></tr>
                )}
                {analysts.map((a) => {
                  const rate = successRate(a.cases_resolved, a.cases_assigned)
                  const hasAssigned = a.analyst_id !== 'unassigned' && a.cases_assigned > 0
                  const cls = rate > 80 ? 'hot' : ''
                  return (
                    <tr key={a.analyst_id}>
                      <td>{a.analyst_name || 'Unassigned'}</td>
                      <td>{a.cases_assigned}</td>
                      <td>{a.cases_resolved}</td>
                      <td className="muted">{a.cases_resolved ? formatDuration(a.avg_resolution_time) : '—'}</td>
                      <td>
                        {hasAssigned ? <span className="scorebar">
                          <span className="track"><i className={cls} style={{ width: `${rate}%` }} /></span>
                          <span className="num">{rate}%</span>
                        </span> : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  )
}

function Kpi({ label, note, children }: { label: string; note: string; children: React.ReactNode }) {
  return (
    <div className="relative flex flex-col gap-[3px] px-[22px] py-4 border-r border-line-soft last:border-r-0">
      <span className="text-[11px] font-semibold tracking-[0.07em] uppercase text-tx-3 truncate">{label}</span>
      <div className="flex items-baseline gap-2.5">{children}</div>
      <span className="text-xs text-tx-faint">{note}</span>
    </div>
  )
}
