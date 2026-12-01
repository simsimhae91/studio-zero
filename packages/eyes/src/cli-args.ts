/** `--flag value` pairs and bare words, in order. A flag given twice is a list. */
export function parse(argv: string[], booleans: string[]): { words: string[]; flags: Map<string, string[]>; has: (name: string) => boolean; one: (name: string) => string | undefined; all: (name: string) => string[] } {
  const words: string[] = [];
  const flags = new Map<string, string[]>();
  for (let i = 0; i < argv.length; i++) {
    const word = argv[i]!;
    if (!word.startsWith('-') || word === '-') {
      words.push(word);
      continue;
    }
    if (booleans.includes(word)) flags.set(word, ['true']);
    else flags.set(word, [...(flags.get(word) ?? []), argv[++i] ?? '']);
  }
  return { words, flags, has: (name) => flags.has(name), one: (name) => flags.get(name)?.at(-1), all: (name) => flags.get(name) ?? [] };
}
