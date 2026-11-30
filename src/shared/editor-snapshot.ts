import type { Editor, EditorPosition, MarkdownView, TFile } from 'obsidian';

export const STALE_EDITOR_NOTICE = '⚠️ The note changed while waiting, so the result was not applied';
export const MULTI_SELECTION_NOTICE = '⚠️ Multiple selections are not supported; select one range';

/**
 * True while `view` is still open and still shows `file`. Compares the TFile
 * itself, so a rename (Obsidian updates `file.path` in place) doesn't count as
 * a different note, and checks the view wasn't closed or replaced in its tab.
 */
export function viewStillShows(view: MarkdownView, file: TFile | null | undefined): boolean {
	if (!file || view.file !== file) return false;
	const leaf = (view as { leaf?: { view?: unknown } }).leaf;
	if (leaf && leaf.view !== view) return false;
	const container = (view as { containerEl?: { isConnected?: boolean } }).containerEl;
	if (container && container.isConnected === false) return false;
	return true;
}

/**
 * Where the range [from, to) of `before` sits in `after`, or null when an edit
 * touched it. The edit is located as the span between the longest common
 * prefix and suffix; an edit that only borders the range (typing right after a
 * line, or into an empty line) also counts as touching it. Edits entirely
 * before the range shift it; edits entirely after leave it in place.
 */
export function mapRange(before: string, after: string, from: number, to: number): { from: number; to: number } | null {
	if (before === after) return { from, to };

	const max = Math.min(before.length, after.length);
	let prefix = 0;
	while (prefix < max && before.charCodeAt(prefix) === after.charCodeAt(prefix)) prefix++;
	let suffix = 0;
	while (
		suffix < max - prefix &&
		before.charCodeAt(before.length - 1 - suffix) === after.charCodeAt(after.length - 1 - suffix)
	) suffix++;

	const changeStart = prefix;
	const changeEnd = before.length - suffix;
	if (changeStart <= to && changeEnd >= from) return null;

	const shift = changeEnd < from ? after.length - before.length : 0;
	const mapped = { from: from + shift, to: to + shift };
	return after.slice(mapped.from, mapped.to) === before.slice(from, to) ? mapped : null;
}

/**
 * A range of the editor captured before an async step (AI request, upload).
 * `resolve()` gives the range's current position, or null when the view no
 * longer shows the note or an edit touched the range, so writing the result
 * back would overwrite the wrong text.
 */
export interface RangeSnapshot {
	text: string;
	resolve(): { from: EditorPosition; to: EditorPosition } | null;
}

export function snapshotRange(editor: Editor, view: MarkdownView, from: EditorPosition, to: EditorPosition): RangeSnapshot {
	const file = view.file;
	const before = editor.getValue();
	const fromOffset = editor.posToOffset(from);
	const toOffset = editor.posToOffset(to);
	return {
		text: before.slice(fromOffset, toOffset),
		resolve: () => {
			if (!viewStillShows(view, file)) return null;
			const mapped = mapRange(before, editor.getValue(), fromOffset, toOffset);
			if (!mapped) return null;
			return { from: editor.offsetToPos(mapped.from), to: editor.offsetToPos(mapped.to) };
		},
	};
}

/** Snapshot of the whole document: any edit makes it stale. */
export function snapshotDocument(editor: Editor, view: MarkdownView): RangeSnapshot {
	const lastLine = editor.lastLine();
	return snapshotRange(editor, view, { line: 0, ch: 0 }, { line: lastLine, ch: editor.getLine(lastLine).length });
}

/** Snapshot of one whole line. */
export function snapshotLine(editor: Editor, view: MarkdownView, line: number): RangeSnapshot {
	return snapshotRange(editor, view, { line, ch: 0 }, { line, ch: editor.getLine(line).length });
}

/** Snapshot of the main selection. Callers reject multiple selections first. */
export function snapshotSelection(editor: Editor, view: MarkdownView): RangeSnapshot {
	return snapshotRange(editor, view, editor.getCursor('from'), editor.getCursor('to'));
}

export function hasMultipleSelections(editor: Editor): boolean {
	return editor.listSelections().length > 1;
}
