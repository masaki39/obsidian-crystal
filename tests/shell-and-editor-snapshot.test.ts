import { execFileSync } from 'child_process';
import type { Editor, EditorPosition, MarkdownView } from 'obsidian';
import { shellQuote } from '../src/shared/shell';
import { snapshotDocument, snapshotLine, snapshotSelection } from '../src/shared/editor-snapshot';

describe('shellQuote', () => {
	const roundTrip = (value: string) =>
		execFileSync('/bin/sh', ['-c', `printf %s ${shellQuote(value)}`]).toString();

	it.each([
		'plain.md',
		'with space.md',
		'$(touch pwned).md',
		'`touch pwned`.md',
		"it's.md",
		'"quoted" $HOME \\ ; & | > *',
	])('passes %s to the shell literally', (value) => {
		expect(roundTrip(value)).toBe(value);
	});
});

/** Minimal line-based editor fake: just what the snapshot helpers use. */
function fakeEditor(initial: string, selection?: [EditorPosition, EditorPosition]) {
	let lines = initial.split('\n');
	const offset = (pos: EditorPosition) =>
		lines.slice(0, pos.line).reduce((sum, l) => sum + l.length + 1, 0) + pos.ch;
	const editor = {
		getRange: (from: EditorPosition, to: EditorPosition) => lines.join('\n').slice(offset(from), offset(to)),
		getLine: (n: number) => lines[n],
		lastLine: () => lines.length - 1,
		getCursor: (which: 'from' | 'to') => (selection ? (which === 'from' ? selection[0] : selection[1]) : { line: 0, ch: 0 }),
	} as unknown as Editor;
	return { editor, set: (text: string) => { lines = text.split('\n'); } };
}

describe('editor snapshots', () => {
	const view = (path: string | null) => ({ file: path ? { path } : null }) as unknown as MarkdownView;

	it('stays fresh while the text and file are unchanged', () => {
		const { editor } = fakeEditor('a\nb\nc');
		expect(snapshotDocument(editor, view('n.md')).isStale()).toBe(false);
		expect(snapshotLine(editor, view('n.md'), 1).text).toBe('b');
	});

	it('goes stale when the view shows another file', () => {
		const { editor } = fakeEditor('a\nb');
		const v = view('n.md');
		const snap = snapshotDocument(editor, v);
		(v as any).file = { path: 'other.md' };
		expect(snap.isStale()).toBe(true);
	});

	it('goes stale when the document or line changes', () => {
		const { editor, set } = fakeEditor('a\nb\nc');
		const doc = snapshotDocument(editor, view('n.md'));
		const line = snapshotLine(editor, view('n.md'), 1);
		set('a\nB\nc');
		expect(doc.isStale()).toBe(true);
		expect(line.isStale()).toBe(true);
	});

	it('ignores edits outside a selection snapshot', () => {
		const { editor, set } = fakeEditor('hello\nworld', [{ line: 1, ch: 0 }, { line: 1, ch: 5 }]);
		const snap = snapshotSelection(editor, view('n.md'));
		expect(snap.text).toBe('world');
		set('hellX\nworld');
		expect(snap.isStale()).toBe(false);
	});
});
