import { execFileSync } from 'child_process';
import type { Editor, EditorPosition, MarkdownView, TFile } from 'obsidian';
import { expandHome, shellQuote } from '../src/shared/shell';
import {
	hasMultipleSelections, mapRange, snapshotDocument, snapshotLine, snapshotSelection, viewStillShows,
} from '../src/shared/editor-snapshot';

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

describe('expandHome', () => {
	it.each([
		['~/quartz', '/Users/me/quartz'],
		['$HOME/quartz', '/Users/me/quartz'],
		['${HOME}/quartz', '/Users/me/quartz'],
		['~', '/Users/me'],
		['Slides/themes', 'Slides/themes'],
		['~other/x', '~other/x'],
		['$HOMEX/x', '$HOMEX/x'],
		['a/$HOME', 'a/$HOME'],
	])('%s -> %s', (input, expected) => {
		expect(expandHome(input, '/Users/me')).toBe(expected);
	});

	it('treats a missing setting as empty', () => {
		expect(expandHome(undefined, '/Users/me')).toBe('');
	});
});

describe('mapRange', () => {
	const doc = 'line one\nline two\nline three';
	const two = { from: 9, to: 17 }; // "line two"

	it('keeps the range when nothing changed', () => {
		expect(mapRange(doc, doc, two.from, two.to)).toEqual(two);
	});

	it('shifts the range past an edit before it', () => {
		const after = 'NEW\n' + doc;
		expect(mapRange(doc, after, two.from, two.to)).toEqual({ from: 13, to: 21 });
	});

	it('keeps the range for an edit after it', () => {
		expect(mapRange(doc, doc + '\nmore', two.from, two.to)).toEqual(two);
	});

	it('is stale when the range itself changed', () => {
		expect(mapRange(doc, doc.replace('two', 'TWO'), two.from, two.to)).toBeNull();
	});

	it('is stale when text is typed right after the range', () => {
		expect(mapRange(doc, doc.replace('line two', 'line two and more'), two.from, two.to)).toBeNull();
	});

	it('is stale when an empty range gets text', () => {
		const before = 'a\n\nc';
		expect(mapRange(before, 'a\nother\nc', 2, 2)).toBeNull();
	});

	it('is stale when an empty line moved under other text', () => {
		// The empty line 2 is gone and line 2 now holds another paragraph.
		expect(mapRange('a\n\nb\nc', 'a\nb\nc', 2, 2)).toBeNull();
	});
});

/** Minimal editor fake over a string: just what the snapshot helpers use. */
function fakeEditor(initial: string, selections: [EditorPosition, EditorPosition][] = []) {
	let text = initial;
	const lines = () => text.split('\n');
	const posToOffset = (pos: EditorPosition) =>
		lines().slice(0, pos.line).reduce((sum, l) => sum + l.length + 1, 0) + pos.ch;
	const offsetToPos = (offset: number): EditorPosition => {
		const before = text.slice(0, offset).split('\n');
		return { line: before.length - 1, ch: before[before.length - 1].length };
	};
	const editor = {
		getValue: () => text,
		getLine: (n: number) => lines()[n],
		lastLine: () => lines().length - 1,
		posToOffset,
		offsetToPos,
		getCursor: (which: 'from' | 'to') => selections[0]?.[which === 'from' ? 0 : 1] ?? { line: 0, ch: 0 },
		listSelections: () => selections.map(([anchor, head]) => ({ anchor, head })),
	} as unknown as Editor;
	return { editor, set: (next: string) => { text = next; } };
}

describe('editor snapshots', () => {
	const fileA = { path: 'a.md' } as TFile;
	const makeView = (file: TFile | null) => {
		const view: any = { file, containerEl: { isConnected: true } };
		view.leaf = { view };
		return view as MarkdownView;
	};

	it('resolves to the same range while nothing changed', () => {
		const { editor } = fakeEditor('a\nb\nc');
		const snap = snapshotLine(editor, makeView(fileA), 1);
		expect(snap.text).toBe('b');
		expect(snap.resolve()).toEqual({ from: { line: 1, ch: 0 }, to: { line: 1, ch: 1 } });
	});

	it('survives a rename (same TFile, new path)', () => {
		const file = { path: 'a.md' } as TFile;
		const { editor } = fakeEditor('a\nb');
		const snap = snapshotDocument(editor, makeView(file));
		(file as any).path = 'renamed.md';
		expect(snap.resolve()).not.toBeNull();
	});

	it('is stale when the view shows another file', () => {
		const { editor } = fakeEditor('a\nb');
		const view = makeView(fileA);
		const snap = snapshotDocument(editor, view);
		(view as any).file = { path: 'a.md' };
		expect(snap.resolve()).toBeNull();
	});

	it('is stale when the view was closed or replaced', () => {
		const { editor } = fakeEditor('a');
		const closed = makeView(fileA);
		const replaced = makeView(fileA);
		const s1 = snapshotDocument(editor, closed);
		const s2 = snapshotDocument(editor, replaced);
		(closed as any).containerEl.isConnected = false;
		(replaced as any).leaf.view = {};
		expect(s1.resolve()).toBeNull();
		expect(s2.resolve()).toBeNull();
		expect(viewStillShows(makeView(fileA), fileA)).toBe(true);
	});

	it('follows a selection when a line is added above it', () => {
		const { editor, set } = fakeEditor('hello\nworld', [[{ line: 1, ch: 0 }, { line: 1, ch: 5 }]]);
		const snap = snapshotSelection(editor, makeView(fileA));
		expect(snap.text).toBe('world');
		set('new line\nhello\nworld');
		expect(snap.resolve()).toEqual({ from: { line: 2, ch: 0 }, to: { line: 2, ch: 5 } });
	});

	it('is stale when the empty target line now holds other text', () => {
		const { editor, set } = fakeEditor('Hello\n\nnext');
		const snap = snapshotLine(editor, makeView(fileA), 1);
		set('Hello\nnext');
		expect(snap.resolve()).toBeNull();
	});

	it('detects multiple selections', () => {
		const one = fakeEditor('ab', [[{ line: 0, ch: 0 }, { line: 0, ch: 1 }]]).editor;
		const two = fakeEditor('ab', [
			[{ line: 0, ch: 0 }, { line: 0, ch: 1 }],
			[{ line: 0, ch: 1 }, { line: 0, ch: 2 }],
		]).editor;
		expect(hasMultipleSelections(one)).toBe(false);
		expect(hasMultipleSelections(two)).toBe(true);
	});
});
