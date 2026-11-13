export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let quoteClosed = false;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (character === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
          quoteClosed = true;
        }
      } else {
        cell += character;
      }
      continue;
    }

    if (character === ',' || character === '\r' || character === '\n') {
      row.push(cell);
      cell = '';
      quoteClosed = false;
      if (character === ',') continue;
      if (character === '\r' && source[index + 1] === '\n') index += 1;
      rows.push(row);
      row = [];
      continue;
    }

    if (character === '"') {
      if (cell.length > 0 || quoteClosed) throw new Error('A quote must begin at the start of a CSV cell.');
      quoted = true;
      continue;
    }
    if (quoteClosed) {
      if (/\s/.test(character)) continue;
      throw new Error('Only a comma or a new line may follow a quoted CSV cell.');
    }
    cell += character;
  }

  if (quoted) throw new Error('The CSV file ends inside a quoted cell.');
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((item) => item.some((value) => value !== ''));
}

export function encodeCsv(rows: readonly (readonly unknown[])[]): string {
  return rows.map((row) => row.map((value) => {
    const cell = value == null ? '' : String(value);
    return /[",\r\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
  }).join(',')).join('\r\n');
}
