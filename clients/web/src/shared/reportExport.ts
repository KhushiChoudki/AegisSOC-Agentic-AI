function csvCell(value: unknown): string {
  const text = typeof value === 'string' && /^\s*[=+\-@]/.test(value)
    ? `'${value}`
    : typeof value === 'string'
      ? value
      : value == null
        ? ''
        : typeof value === 'object'
          ? JSON.stringify(value)
          : String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function buildReportCsv(sections: object): string {
  const rows: unknown[][] = [['Section', 'Metric', 'Value']]
  for (const [section, rawMetrics] of Object.entries(sections)) {
    const metrics = rawMetrics as Record<string, unknown>
    for (const [metric, value] of Object.entries(metrics)) {
      if (Array.isArray(value)) {
        if (value.length === 0) rows.push([section, metric, ''])
        else value.forEach((item, index) => rows.push([section, `${metric} ${index + 1}`, item]))
      } else {
        rows.push([section, metric, value])
      }
    }
  }
  return `${rows.map((row) => row.map(csvCell).join(',')).join('\n')}\n`
}

export function downloadReportCsv(filename: string, sections: object): void {
  const blob = new Blob([buildReportCsv(sections)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
