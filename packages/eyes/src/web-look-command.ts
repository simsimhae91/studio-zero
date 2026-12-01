import { resolve } from 'node:path';
import { parse } from './cli-args.ts';
import { EyesError } from './ios.ts';
import { SIZES, lookAtWeb, renderLook, type Size } from './web.ts';

export async function webLookCommand(rest: string[], observe = lookAtWeb): Promise<string> {
  const a = parse(rest, ['--dark', '--house', '--json']);
  const url = a.words[0];
  if (!url) throw new EyesError('which page: sz-eyes web look <url>');
  const size = (a.one('--size') ?? 'phone') as Size;
  if (!(size in SIZES)) throw new EyesError(`--size is one of ${Object.keys(SIZES).join(', ')}`);
  const waitFor = a.one('--wait');
  const folder = a.one('--out');
  const name = a.one('--name');
  const look = await observe(url, {
    size,
    dark: a.has('--dark'),
    house: a.has('--house'),
    ...(waitFor && { waitFor }),
    ...(folder && { out: resolve(folder) }),
    ...(name && { name }),
  });
  return a.has('--json') ? JSON.stringify(look, null, 2) : renderLook(look);
}
