import type { SelectionRange, Text } from "@codemirror/state";
import type { SyntaxNode, Tree } from "@lezer/common";

const markdownEscape = /\\([!-/:-@[-`{-~])/gu;

export function fencedCodeBodyAtRange(tree: Tree, doc: Text, { from, to }: SelectionRange) {
  let node: SyntaxNode | null = tree.resolve(from, -1);
  while (node && node.name !== "FencedCode") node = node.parent;
  // An empty body line may have no CodeText node.
  if (!node || to > node.to || from <= doc.lineAt(node.from).to) {
    return null;
  }

  const [, closingFence] = node.getChildren("CodeMark");
  if (!closingFence) return node;
  const closingLineStart = doc.lineAt(closingFence.from).from;
  return from < closingLineStart && to <= closingLineStart ? node : null;
}

export function fencedCodeContinuation(doc: Text, fence: SyntaxNode) {
  const line = doc.lineAt(fence.from);
  let prefix = doc.sliceString(line.from, fence.from);
  for (let parent = fence.parent; parent; parent = parent.parent) {
    if (parent.name !== "ListItem") continue;
    const mark = parent.getChild("ListMark");
    if (mark && mark.from >= line.from) {
      const start = mark.from - line.from;
      const end = mark.to - line.from;
      prefix = prefix.slice(0, start) + " ".repeat(end - start) + prefix.slice(end);
    }
  }
  return prefix;
}

export function unescapeMarkdown(value: string) {
  return value.replace(markdownEscape, "$1");
}

export function readMarkdownDestination(value: string) {
  const source = value.trim();
  // Lezer includes the delimiters in URL nodes. Strip them before unescaping literal brackets.
  if (source.startsWith("<") && source.endsWith(">")) {
    return unescapeMarkdown(source.slice(1, -1));
  }
  return unescapeMarkdown(source);
}

export function unquoteMarkdownTitle(value: string) {
  const first = value.at(0);
  const last = value.at(-1);
  if (
    (first === '"' && last === '"') ||
    (first === "'" && last === "'") ||
    (first === "(" && last === ")")
  ) {
    return unescapeMarkdown(value.slice(1, -1));
  }
  return unescapeMarkdown(value);
}
