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

/**
 * Under this many characters that are not space a section says nothing yet: a dash, "해당 없음", "추후 작성". Korean
 * says much in few characters, and a section that has none of its part with the reason is whole: "없다. 끝나는
 * 게임이다." is eleven.
 */
export const SAYS_SOMETHING = 10;

/** One of the sections a page is held to, as the page has it. */
export type FixedSection = {
  heading: string;
  holds: string;
  state: 'there' | 'missing' | 'empty' | 'twice' | 'out of order';
  chars: number;
  /** For a section that is missing: a heading of the page that is plainly meant to be it, written otherwise. */
  written: string | null;
};

/** A heading as it would read without its numbering and spacing: `## 1. 한 줄 피치` and `##한 줄` both begin with `한 줄`. */
const loosely = (heading: string): string => heading.replace(/^#+\s*/, '').replace(/^[\d.)\s]+/, '').replace(/\s+/g, ' ').trim();

/** Of positions on the page, the longest run that already stands in order: what is outside it is what was moved. */
function inOrder(positions: readonly number[]): Set<number> {
  const best = positions.map((_, i) => ({ length: 1, before: -1, at: i }));
  for (let i = 0; i < positions.length; i++)
    for (let j = 0; j < i; j++) if (positions[j]! < positions[i]! && best[j]!.length + 1 > best[i]!.length) best[i] = { length: best[j]!.length + 1, before: j, at: i };
  let last = best.reduce((a, b) => (b.length > a.length ? b : a), best[0] ?? { length: 0, before: -1, at: -1 });
  const kept = new Set<number>();
  while (last && last.at >= 0) {
    kept.add(positions[last.at]!);
    last = best[last.before]!;
  }
  return kept;
}

/**
 * A page held to fixed headings in a fixed order (the plan of a game, the record of an evolve): each heading as the
 * page has it, and what stands under each one that is there once and in its place.
 */
export function readFixed(page: string, spec: readonly (readonly [heading: string, holds: string])[]): { whole: boolean; sections: FixedSection[]; bodies: Map<string, string> } {
  // A page typed on a Mac may hold its Hangul decomposed: the same heading, another sequence of code points.
  const found = sections(page.normalize('NFC'));
  const headings = found.map((section) => section.heading);
  const once = spec.map(([heading]) => headings.indexOf(heading)).filter((index, n) => index >= 0 && headings.lastIndexOf(spec[n]![0]) === index);
  const placed = inOrder(once);
  const bodies = new Map<string, string>();
  const read = spec.map(([heading, holds]): FixedSection => {
    const index = headings.indexOf(heading);
    if (index < 0) {
      const near = headings.find((other) => loosely(other).startsWith(loosely(heading)) && !spec.some(([known]) => known === other));
      return { heading, holds, state: 'missing', chars: 0, written: near ?? null };
    }
    bodies.set(heading, found[index]!.body);
    const chars = found[index]!.body.replace(/\s/g, '').length;
    if (headings.lastIndexOf(heading) !== index) return { heading, holds, state: 'twice', chars, written: null };
    if (!placed.has(index)) return { heading, holds, state: 'out of order', chars, written: null };
    return { heading, holds, state: chars < SAYS_SOMETHING ? 'empty' : 'there', chars, written: null };
  });
  return { whole: read.every((section) => section.state === 'there'), sections: read, bodies };
}

/** A line for each section that is not there as it should be; `whose` is what may have none of a part ("the game"). */
export function fixedLines(read: readonly FixedSection[], whose: string): string[] {
  const said: Record<Exclude<FixedSection['state'], 'there'>, string> = {
    missing: 'is not there',
    empty: `says nothing yet (a section may say ${whose} has none of it, with the owner's words or the reason)`,
    twice: 'is there more than once',
    'out of order': 'is not in its place among the others',
  };
  return read
    .filter((section) => section.state !== 'there')
    .map((section) => `  ${section.heading} ${said[section.state as Exclude<FixedSection['state'], 'there'>]}${section.written ? ` (the page has "${section.written}": write the heading exactly as here)` : ''}: ${section.holds}`);
}
