/**
 * The `## ` sections of a page the harness holds to fixed headings (a dive's brief, the plan of a game), in the
 * order they stand: each heading as written, and what stands under it up to the next. A heading inside a code
 * fence or an HTML comment is not one.
 */
export function sections(page: string): { heading: string; body: string }[] {
  const found: { heading: string; body: string }[] = [];
  let fence = '';
  for (const line of page.replace(/<!--[\s\S]*?(?:-->|$)/g, '').split(/\r?\n/)) {
    const delimiter = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (delimiter) {
      const mark = delimiter[1]!;
      if (!fence) fence = mark;
      else if (mark.startsWith(fence) && !delimiter[2]!.trim()) fence = '';
    } else if (!fence && line.startsWith('## ')) {
      found.push({ heading: line.trimEnd(), body: '' });
      continue;
    }
    const last = found[found.length - 1];
    if (last) last.body += `${line}\n`;
  }
  return found;
}
