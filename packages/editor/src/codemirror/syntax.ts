import { ensureSyntaxTree, syntaxTree } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";
import type { SyntaxNode } from "@lezer/common";

const markdownEscape = /\\([!-/:-@[-`{-~])/gu;

export function isSelectionInFencedCodeBody(state: EditorState) {
  const { doc } = state;
  const { from, to } = state.selection.main;
  const tree = ensureSyntaxTree(state, doc.lineAt(to).to) ?? syntaxTree(state);
  let node: SyntaxNode | null = tree.resolve(from, -1);
  while (node && node.name !== "FencedCode") node = node.parent;
  // An empty body line may have no CodeText node.
  if (!node || to > node.to || from <= doc.lineAt(node.from).to) {
    return false;
  }

  const [, closingFence] = node.getChildren("CodeMark");
  if (!closingFence) return true;
  const closingLineStart = doc.lineAt(closingFence.from).from;
  return from < closingLineStart && to <= closingLineStart;
}

export function unescapeMarkdown(value: string) {
  return value.replace(markdownEscape, "$1");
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
