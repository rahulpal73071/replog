export type CsvCell = unknown

function escapeCsvCell(value: CsvCell): string {
  if (value === null || value === undefined) return ''
  const str = typeof value === 'object' ? JSON.stringify(value) : String(value)
  // Guard against CSV formula injection in spreadsheets while keeping clean numbers untouched
  const safe = /^[=+\-@]/.test(str) && Number.isNaN(Number(str)) ? `'${str}` : str
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`
  }
  return safe
}

export function serializeToCsv<T extends object>(
  rows: readonly T[],
  columns: readonly { key: keyof T; header: string }[]
): string {
  const headerLine = columns.map((c) => escapeCsvCell(c.header)).join(',')
  const bodyLines = rows.map((row) =>
    columns.map((c) => escapeCsvCell(row[c.key])).join(',')
  )
  return [headerLine, ...bodyLines].join('\r\n')
}

export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []
  let currentRow: string[] = []
  let currentField = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    const next = text[i + 1]

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        currentField += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      currentRow.push(currentField)
      currentField = ''
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentField)
      rows.push(currentRow)
      currentRow = []
      currentField = ''
      i++
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentField)
      rows.push(currentRow)
      currentRow = []
      currentField = ''
    } else {
      currentField += ch
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField)
    rows.push(currentRow)
  }

  if (rows.length < 2) return []
  const headers = rows[0].map((h) => h.trim())
  return rows
    .slice(1)
    .filter((r) => r.some((cell) => cell.trim() !== ''))
    .map((cells) => {
      const record: Record<string, string> = {}
      headers.forEach((header, idx) => {
        record[header] = cells[idx] ?? ''
      })
      return record
    })
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/csv;charset=utf-8;'): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
