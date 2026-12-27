type JsonFormatResult = { output: string } | { error: string };

function syntaxErrorMessage(source: string, { message }: SyntaxError): string {
  const location = /\bline (\d+) column (\d+)(?:\)| of the JSON data)?$/i.exec(message);
  if (location) {
    return `JSON 语法错误（第 ${location[1]} 行，第 ${location[2]} 列）。`;
  }

  const position = /\bat position (\d+)$/i.exec(message);
  if (position) {
    const lines = source.slice(0, Number(position[1])).split(/\r\n|\r|\n/);
    return `JSON 语法错误（第 ${lines.length} 行，第 ${(lines.at(-1)?.length ?? 0) + 1} 列）。`;
  }

  return 'JSON 语法错误，请检查输入。';
}

/** Scan validated JSON text or a formatted line with complete strings. */
export function* jsonTokens(source: string) {
  const pattern = /["{}[\],:]|[^ \t\r\n"{}[\],:]+/g;

  for (let match = pattern.exec(source); match; match = pattern.exec(source)) {
    if (match[0] !== '"') {
      yield { text: match[0], start: match.index };
      continue;
    }

    // The source is validated. Skip escaped characters while finding the closing quote.
    let end = pattern.lastIndex;
    while (source[end] !== '"') {
      end += source[end] === '\\' ? 2 : 1;
    }
    pattern.lastIndex = end + 1;
    yield { text: source.slice(match.index, pattern.lastIndex), start: match.index };
  }
}

export function formatJson(source: string, indent: '' | '  ' | '    '): JsonFormatResult {
  if (/^[ \t\r\n]*$/.test(source)) return { error: '请输入 JSON。' };

  try {
    JSON.parse(source);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return { error: syntaxErrorMessage(source, error) };
  }

  const tokens = jsonTokens(source);
  if (!indent) return { output: Array.from(tokens, ({ text }) => text).join('') };

  const parts: string[] = [];
  let depth = 0;
  let previous = '';

  for (const { text: token } of tokens) {
    if (token === '}' || token === ']') {
      depth--;
      if (previous !== '{' && previous !== '[') parts.push('\n', indent.repeat(depth));
    } else if (previous === ':') {
      parts.push(' ');
    } else if (previous === '{' || previous === '[' || previous === ',') {
      parts.push('\n', indent.repeat(depth));
    }

    parts.push(token);
    if (token === '{' || token === '[') depth++;
    previous = token;
  }

  return { output: parts.join('') };
}
