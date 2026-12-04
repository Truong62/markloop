import { VOID_ELEMENTS } from './html-validate';

const MAX_OUTLINE_NODES = 4000;
const MAX_TREE_CHARS = 8000;
const MAX_CLASSES_PER_NODE = 6;

interface OutlineNode {
  tag: string;
  depth: number;
  id?: string | null;
  classes: string[];
  start: number;
  end: number;
  children: OutlineNode[];
}

interface OutlineSections {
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
    tree: renderTree(tree).join('\n').slice(0, MAX_TREE_CHARS),
  };
}

function scanTree(html: string, maxDepth: number) {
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
  while ((m = tagRe.exec(html)) !== null && nodes < MAX_OUTLINE_NODES) {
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
    const isVoid = VOID_ELEMENTS.has(tag);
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
      classes: classMatch ? classMatch[1].trim().split(/\s+/).slice(0, MAX_CLASSES_PER_NODE) : [],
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

function measureBlocks(html: string, tagName: 'script' | 'style'): { count: number; total_bytes: number } {
  const blocks: string[] = html.match(new RegExp(`<${tagName}\\b[^>]*>[\\s\\S]*?</${tagName}>`, 'gi')) ?? [];
  return { count: blocks.length, total_bytes: blocks.reduce((total, block) => total + block.length, 0) };
}

function sectionSizes(html: string): OutlineSections {
  const sections: OutlineSections = {};
  const headMatch = /<head\b[^>]*>([\s\S]*?)<\/head>/i.exec(html);
  const bodyMatch = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html);
  if (headMatch) sections.head = { offset: headMatch.index, length: headMatch[0].length };
  if (bodyMatch) sections.body = { offset: bodyMatch.index, length: bodyMatch[0].length };
  sections.scripts = measureBlocks(html, 'script');
  sections.styles = measureBlocks(html, 'style');
  return sections;
}
