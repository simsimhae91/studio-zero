// What the two guards of shell commands share: reading the call, and telling what a shell would run from the text
// it only carries.

/** The command of the Bash call on stdin, or null when there is none to judge. */
export async function readCommand() {
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  try {
    const command = JSON.parse(input)?.tool_input?.command;
    return typeof command === 'string' && command.trim() !== '' ? command : null;
  } catch {
    return null;
  }
}

/** A shell fed a here-document: a shell by its name or by a path to it, as a word of its own. */
const SHELL = /(^|[\s;&|(])(\S*\/)?(ba|z|da|k)?sh(?=[\s;&|()<>'"]|$)/;
/** What ends a word that is not quoted, and what of that also ends a command. */
const BREAK = /[\s;&|()<>`]/;
const SEPARATOR = /[\n;&|()`]/;

/** Where a command word may begin. */
export const START = '(^|[\\s;&|(`])';

/**
 * What a shell would run, without the text it only carries: a here-document that is not fed to a shell (a commit
 * message, a file being written) and quoted words with no command inside them. A commit that says "not with
 * pkill" is not a pkill; a quoted option ('--linked') is still an option. A script handed to `sh -c` or `eval` is a
 * command line of its own and is read as one.
 */
export function runs(text, depth = 0) {
  const bare = text.replace(/<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1[^\n]*\n[\s\S]*?\n[ \t]*\2[ \t]*(?=\n|$)/g, (whole, _quote, _tag, at) => {
    const before = text.slice(text.lastIndexOf('\n', at - 1) + 1, at);
    return new RegExp(`${SHELL.source}[^|;&]*$`).test(before) ? whole : whole.slice(0, whole.indexOf('\n'));
  });
  let kept = '';
  // The word being read, unquoted (null between words), and whether it is a script: it comes after `eval`, or after a
  // shell's `-c` with only the shell's other options and their values between them. A script word may be several
  // pieces with no space between them ('echo '\''hi'\''; pkill node') and is read whole when it ends. Four scripts
  // deep, the rest is kept with its quotes taken out.
  let word = null;
  let script = false;
  // The command so far: its last two words, whether every word since a shell's name is an option or its value, and
  // whether `eval` was one of its words.
  let last = null;
  let previous = null;
  let options = false;
  let evaluated = false;
  const end = () => {
    if (word === null) return;
    if (script) kept += ` ${depth < 4 ? runs(word, depth + 1) : word.replace(/['"\\]/g, ' ')} `;
    options = /(^|\/)(ba|z|da|k)?sh$/.test(word) || (options && (word.startsWith('-') || last?.startsWith('-') === true));
    evaluated ||= word === 'eval';
    [previous, last] = [last, word];
    word = null;
    script = false;
  };
  const handsOn = () => evaluated || (options && /^-\w*c$/.test((last === '--' ? previous : last) ?? ''));
  for (let i = 0; i < bare.length; i++) {
    const char = bare[i];
    if (char === '\\' && bare[i + 1] === '\n') {
      i += 1;
      continue;
    }
    if (BREAK.test(char)) {
      end();
      if (SEPARATOR.test(char)) [previous, last, options, evaluated] = [null, null, false, false];
      kept += char;
      continue;
    }
    if (word === null) {
      word = '';
      script = handsOn();
    }
    if (char === '\\' && i + 1 < bare.length) {
      word += bare[++i];
      if (!script) kept += bare[i];
      continue;
    }
    if (char !== "'" && char !== '"') {
      // $'…' and $"…" are quoted pieces.
      if (char === '$' && (bare[i + 1] === "'" || bare[i + 1] === '"')) continue;
      word += char;
      if (!script) kept += char;
      continue;
    }
    let close = i + 1;
    while (close < bare.length && bare[close] !== char) close += char === '"' && bare[close] === '\\' ? 2 : 1;
    const inside = bare.slice(i + 1, close);
    word += char === '"' ? inside.replace(/\\(["\\$`])/g, '$1') : inside;
    // Kept when a shell will run it or it is an option: a string with a command in it, or one word that starts with
    // a dash. A script is read when its word ends.
    if (!script && ((char === '"' && /\$\(|`/.test(inside)) || /^-\S*$/.test(inside))) kept += ` ${inside} `;
    i = close;
  }
  end();
  return kept;
}
