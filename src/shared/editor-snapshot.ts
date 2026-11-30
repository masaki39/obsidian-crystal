import type { Editor, EditorPosition, MarkdownView } from 'obsidian';

export const STALE_EDITOR_NOTICE = '⚠️ The note changed while waiting, so the result was not applied';

/**
 * A range of the editor captured before an async step (AI request, upload).
 * `isStale()` is true when the view now shows another file or the text in the
 * range changed, so writing the result back would overwrite the wrong text.
 */
export interface RangeSnapshot {
	from: EditorPosition;
	to: EditorPosition;
	text: string;
	isStale(): boolean;
}

export function snapshotRange(editor: Editor, view: MarkdownView, from: EditorPosition, to: EditorPosition): RangeSnapshot {
	const path = view.file?.path;
	const text = editor.getRange(from, to);
	return {
		from,
		to,
		text,
		isStale: () => {
			if (!path || view.file?.path !== path) return true;
			try {
				return editor.getRange(from, to) !== text;
			} catch {
				return true;
			}
		},
	};
}

/** Snapshot of the whole document. */
export function snapshotDocument(editor: Editor, view: MarkdownView): RangeSnapshot {
	const lastLine = editor.lastLine();
	return snapshotRange(editor, view, { line: 0, ch: 0 }, { line: lastLine, ch: editor.getLine(lastLine).length });
}

/** Snapshot of one whole line. */
export function snapshotLine(editor: Editor, view: MarkdownView, line: number): RangeSnapshot {
	return snapshotRange(editor, view, { line, ch: 0 }, { line, ch: editor.getLine(line).length });
}

/** Snapshot of the main selection (empty range at the cursor when nothing is selected). */
export function snapshotSelection(editor: Editor, view: MarkdownView): RangeSnapshot {
	const anchor = editor.getCursor('from');
	const head = editor.getCursor('to');
	return snapshotRange(editor, view, anchor, head);
}

/** True when the view still shows the file at `path`. */
export function viewShowsFile(view: MarkdownView, path: string): boolean {
	return view.file?.path === path;
}
