interface OutlineNode {
  tag: string;
  depth: number;
  id?: string | null;
  classes: string[];
  start: number;
  end: number;
  children: OutlineNode[];
}

export interface OutlineSections {
  head?: { offset: number; length: number };
  body?: { offset: number; length: number };
  scripts?: { count: number; total_bytes: number };
  styles?: { count: number; total_bytes: number };
}

export function buildOutline(html: string, depth = 4, topClasses = 30) {
  const { tree, nodeCount } = scanTree(html, depth);
  return {
    total_size: html.length,
    node_count: nodeCount,
    depth,
    sections: sectionSizes(html),
    top_classes: classFrequency(html, topClasses),
    tree: renderTree(tree).join('\n').slice(0, 8000),
  };
}

function scanTree(html: string, maxDepth: number) {
  const MAX_NODES = 4000;
  const root: OutlineNode = {
    tag: '#root',
    depth: -1,
    classes: [],
    children: [],
    start: 0,
    end: html.length,
  };
  const stack: OutlineNode[] = [root];
  let nodes = 0;
  const tagRe = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>/g;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(html)) !== null && nodes < MAX_NODES) {
    const closing = m[1] === '/';
    const tag = m[2].toLowerCase();
    const attrs = m[3] || '';
    const at = m.index;
    if (closing) {
      for (let k = stack.length - 1; k >= 1; k--) {
        if (stack[k].tag === tag) {
          stack[k].end = at + m[0].length;
          stack.length = k;
          break;
        }
      }
      continue;
    }
    const isVoid = /^(meta|link|br|hr|img|input|source|area|base|col|embed|wbr|track|param)$/.test(tag);
    const selfClose = isVoid || /\/\s*>$/.test(m[0]);
    if (stack.length - 1 >= maxDepth + 1) {
      if (!selfClose) {
        const closeRe = new RegExp(`</${tag}\\s*>`, 'i');
        const sub = html.slice(at + m[0].length);
        const cm = closeRe.exec(sub);
        if (cm) tagRe.lastIndex = at + m[0].length + cm.index + cm[0].length;
      }
      continue;
    }
    const idMatch = /\bid\s*=\s*["']([^"']+)["']/.exec(attrs);
    const classMatch = /\bclass\s*=\s*["']([^"']+)["']/.exec(attrs);
    const node: OutlineNode = {
      tag,
      depth: stack.length - 1,
      id: idMatch ? idMatch[1] : null,
      classes: classMatch ? classMatch[1].trim().split(/\s+/).slice(0, 6) : [],
      start: at,
      end: at + m[0].length,
      children: [],
    };
    stack[stack.length - 1].children.push(node);
    nodes++;
    if (!selfClose) stack.push(node);
  }
  while (stack.length > 1) {
    stack[stack.length - 1].end = html.length;
    stack.pop();
  }
  return { tree: root, nodeCount: nodes };
}

function renderTree(node: OutlineNode, indent = 0, lines: string[] = []): string[] {
  if (node.tag !== '#root') {
    const idPart = node.id ? `#${node.id}` : '';
    const clsPart = node.classes.length ? '.' + node.classes.join('.') : '';
    const sizePart = `  [${node.start}-${node.end}, ${node.end - node.start}b]`;
    const childCount = node.children.length ? `  (${node.children.length} child)` : '';
    lines.push(`${'  '.repeat(indent)}<${node.tag}${idPart}${clsPart}>${sizePart}${childCount}`);
  }
  for (const c of node.children) renderTree(c, indent + (node.tag === '#root' ? 0 : 1), lines);
  return lines;
}

function classFrequency(html: string, top: number): { class: string; count: number }[] {
  const counts = new Map<string, number>();
  const re = /class\s*=\s*["']([^"']+)["']/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    for (const cls of m[1].trim().split(/\s+/)) counts.set(cls, (counts.get(cls) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, top)
    .map(([c, n]) => ({ class: c, count: n }));
}

function sectionSizes(html: string): OutlineSections {
  const out: OutlineSections = {};
  const headM = /<head\b[^>]*>([\s\S]*?)<\/head>/i.exec(html);
  const bodyM = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html);
  if (headM) out.head = { offset: headM.index, length: headM[0].length };
  if (bodyM) out.body = { offset: bodyM.index, length: bodyM[0].length };
  let scriptTotal = 0;
  let scriptCount = 0;
  const scriptRe = /<script\b[^>]*>[\s\S]*?<\/script>/gi;
  let sm: RegExpExecArray | null;
  while ((sm = scriptRe.exec(html)) !== null) {
    scriptCount++;
    scriptTotal += sm[0].length;
  }
  out.scripts = { count: scriptCount, total_bytes: scriptTotal };
  let styleTotal = 0;
  let styleCount = 0;
  const styleRe = /<style\b[^>]*>[\s\S]*?<\/style>/gi;
  let stm: RegExpExecArray | null;
  while ((stm = styleRe.exec(html)) !== null) {
    styleCount++;
    styleTotal += stm[0].length;
  }
  out.styles = { count: styleCount, total_bytes: styleTotal };
  return out;
}
