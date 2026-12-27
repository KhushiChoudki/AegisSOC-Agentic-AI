import { describe, expect, it } from 'vitest'
import { buildReportCsv } from './reportExport'

describe('buildReportCsv', () => {
  it('exports scalar metrics and every array row', () => {
    expect(buildReportCsv({ Analytics: { total: 2, sources: [{ name: 'SIEM', count: 2 }] } })).toBe(
      'Section,Metric,Value\nAnalytics,total,2\nAnalytics,sources 1,"{""name"":""SIEM"",""count"":2}"\n',
    )
  })

  it('escapes formulas and commas in values', () => {
    expect(buildReportCsv({ Cases: { note: '=SUM(1,2)' } })).toBe(
      'Section,Metric,Value\nCases,note,"\'=SUM(1,2)"\n',
    )
  })
})
