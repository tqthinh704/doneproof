// Atlassian Document Format -> plain text with the line structure parseCriteria expects.
// Headings become "## text", list items become "- text" / "1. text", task items "- [ ] text".
export function adfToText(node) {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  const lines = [];
  walk(node, lines, 0);
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function inline(n) {
  if (!n) return '';
  if (n.type === 'text') {
    const link = (n.marks || []).find((m) => m.type === 'link');
    const href = link?.attrs?.href;
    return href ? `${href === n.text ? '' : n.text + ' '}${href} ` : n.text || '';
  }
  if (n.type === 'hardBreak') return '\n';
  if (n.type === 'inlineCard' || n.type === 'blockCard') return n.attrs?.url ? ` ${n.attrs.url} ` : '';
  if (n.type === 'mention') return n.attrs?.text || '@user';
  if (n.type === 'emoji') return n.attrs?.text || '';
  return (n.content || []).map(inline).join('');
}

function walk(n, lines, depth) {
  const pad = '  '.repeat(depth);
  switch (n.type) {
    case 'doc':
      (n.content || []).forEach((c) => walk(c, lines, depth));
      return;
    case 'heading':
      lines.push('', `${'#'.repeat(n.attrs?.level || 2)} ${inline(n)}`);
      return;
    case 'paragraph':
      lines.push(pad + inline(n).trimEnd());
      return;
    case 'bulletList':
    case 'orderedList':
    case 'taskList': {
      let i = n.attrs?.order || 1;
      for (const item of n.content || []) {
        const blocks = item.type === 'taskItem' ? [{ type: 'paragraph', content: item.content }] : item.content || [];
        const mark = n.type === 'orderedList' ? `${i++}.` : n.type === 'taskList' ? `- [${item.attrs?.state === 'DONE' ? 'x' : ' '}]` : '-';
        const [first, ...rest] = blocks;
        if (first?.type === 'paragraph') {
          lines.push(`${pad}${mark} ${inline(first).replace(/\n/g, `\n${pad}  `)}`);
        } else if (first) {
          walk(first, lines, depth + 1);
        }
        rest.forEach((b) => walk(b, lines, depth + 1));
      }
      lines.push('');
      return;
    }
    case 'blockCard':
    case 'inlineCard':
      lines.push(pad + inline(n).trim());
      return;
    case 'table':
      for (const row of n.content || []) {
        const cells = (row.content || []).map((cell) => (cell.content || [])
          .map(inline).join(' ').replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim());
        lines.push(`${pad}| ${cells.join(' | ')} |`);
      }
      return;
    case 'blockquote':
      for (const block of n.content || []) {
        const quoted = [];
        walk(block, quoted, depth);
        lines.push(...quoted.map((line) => `> ${line}`));
      }
      return;
    case 'codeBlock':
      // Keep a boundary while excluding pasted examples from both parsers.
      lines.push(pad + '```', pad + '```');
      return;
    default:
      if (n.content) n.content.forEach((c) => walk(c, lines, depth));
      else if (n.type === 'text') lines.push(pad + inline(n));
  }
}
