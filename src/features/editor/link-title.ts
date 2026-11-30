import { EditorView } from '@codemirror/view';
import { type App, type Editor, type MarkdownFileInfo, type Plugin, type TFile, requestUrl } from 'obsidian';
import type { CrystalPluginSettings } from '../../settings';
import { isImageUrl, isNonHtmlFileUrl, parseHttpUrl } from '../../shared/url';
import { isUrlOnlyContext } from './link-title-context';
import { detectCharset, escapeLinkText, extractPageTitle } from './link-title-parse';

const PLACEHOLDER_TEXT = 'Fetching title…';
const FETCH_TIMEOUT_MS = 15000;
/** Cmd/Ctrl+Shift+V followed by a paste within this time is a plain paste. */
const PLAIN_PASTE_WINDOW_MS = 1000;

/** The URL to link to if `text` is one http(s) URL that isn't an image or a file download, else null. */
export function linkableUrl(text: string): string | null {
	const trimmed = text.trim();
	if (!parseHttpUrl(trimmed) || isImageUrl(trimmed) || isNonHtmlFileUrl(trimmed)) return null;
	return trimmed;
}

/** Make `url` safe inside `(…)`: unbalanced parentheses would end the link early. */
export function linkTarget(url: string): string {
	let depth = 0;
	for (const char of url) {
		if (char === '(') depth++;
		else if (char === ')' && --depth < 0) break;
	}
	return depth === 0 ? url : url.replace(/\(/g, '%28').replace(/\)/g, '%29');
}

/**
 * "Auto link title": pasting or dropping a URL inserts `[page title](url)`.
 * A placeholder goes in at once and is replaced when the title arrives (or by
 * the bare URL if it can't be fetched). With text selected, the selection
 * becomes the title and nothing is fetched. Shift+paste stays a plain paste.
 *
 * Uses the `editor-paste` / `editor-drop` workspace events, which run after
 * the image handler's capture-phase listeners: images are handled (and the
 * event `defaultPrevented`) there first, so the two never both act.
 */
export class LinkTitleService {
	/** When Cmd/Ctrl+Shift+V was last pressed in an editor (plain paste). */
	private plainPasteAt = 0;
	/** A drag started inside an editor (moving text, not dropping a new URL). */
	private internalDrag = false;

	constructor(private app: App, private plugin: Plugin, private settings: CrystalPluginSettings) {}

	updateSettings(settings: CrystalPluginSettings) {
		this.settings = settings;
	}

	onload() {
		const { workspace } = this.app;
		this.plugin.registerEvent(workspace.on('editor-paste', (evt, editor, info) => this.handlePaste(evt, editor, info)));
		this.plugin.registerEvent(workspace.on('editor-drop', (evt, editor, info) => this.handleDrop(evt, editor, info)));
		// Editor-level DOM handlers work in pop-out windows too and are removed on unload.
		this.plugin.registerEditorExtension(EditorView.domEventHandlers({
			keydown: (evt) => {
				if (evt.shiftKey && (evt.metaKey || evt.ctrlKey) && evt.key.toLowerCase() === 'v') this.plainPasteAt = Date.now();
				return false;
			},
			dragstart: () => { this.internalDrag = true; return false; },
			dragend: () => { this.internalDrag = false; return false; },
		}));
	}

	private handlePaste(evt: ClipboardEvent, editor: Editor, info: MarkdownFileInfo) {
		const plainPaste = Date.now() - this.plainPasteAt < PLAIN_PASTE_WINDOW_MS;
		this.plainPasteAt = 0;
		if (!this.settings.autoLinkTitleEnabled || evt.defaultPrevented || plainPaste) return;
		const url = linkableUrl(evt.clipboardData?.getData('text/plain') ?? '');
		if (!url) return;
		const offset = editor.posToOffset(editor.getCursor('from'));
		if (isUrlOnlyContext(editor.getValue(), offset)) return;

		evt.preventDefault();
		const selection = editor.getSelection();
		if (selection.trim() && !parseHttpUrl(selection)) {
			editor.replaceSelection(`[${escapeLinkText(selection)}](${linkTarget(url)})`);
			return;
		}
		this.insertWithTitle(editor, info, url);
	}

	private handleDrop(evt: DragEvent, editor: Editor, info: MarkdownFileInfo) {
		const dragged = this.internalDrag;
		this.internalDrag = false;
		if (!this.settings.autoLinkTitleEnabled || evt.defaultPrevented || dragged) return;
		const data = evt.dataTransfer;
		if (!data || data.files.length > 0) return;
		const uriList = data.getData('text/uri-list').split(/\r?\n/).find(line => line && !line.startsWith('#'));
		const url = linkableUrl(uriList ?? data.getData('text/plain'));
		if (!url) return;

		// Drop where the pointer is, not at the old cursor.
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const view = (editor as any).cm as EditorView | undefined;
		const dropOffset = view?.posAtCoords({ x: evt.clientX, y: evt.clientY });
		const offset = dropOffset ?? editor.posToOffset(editor.getCursor());
		if (isUrlOnlyContext(editor.getValue(), offset)) return;

		evt.preventDefault();
		editor.setCursor(editor.offsetToPos(offset));
		this.insertWithTitle(editor, info, url);
	}

	private async insertWithTitle(editor: Editor, info: MarkdownFileInfo, url: string) {
		const target = linkTarget(url);
		const placeholder = `[${PLACEHOLDER_TEXT}](${target})`;
		const file = info.file;
		// Only at the main cursor: with several cursors, replaceSelection would
		// insert a placeholder at each one and leave all but one behind.
		const from = editor.getCursor('from');
		editor.replaceRange(placeholder, from, editor.getCursor('to'));
		editor.setCursor(editor.offsetToPos(editor.posToOffset(from) + placeholder.length));

		let title = '';
		try {
			title = await this.fetchTitle(url);
		} catch (error) {
			console.debug('Crystal: could not fetch link title', url, error);
		}
		const replacement = title ? `[${title}](${target})` : url;
		// The editor may show another note by now: then fix the note on disk.
		if (info.file === file && replaceFirst(editor, placeholder, replacement)) return;
		if (file) await this.replaceInFile(file, placeholder, replacement);
	}

	private async replaceInFile(file: TFile, placeholder: string, replacement: string) {
		try {
			await this.app.vault.process(file, text => {
				const index = text.indexOf(placeholder);
				return index < 0 ? text : text.slice(0, index) + replacement + text.slice(index + placeholder.length);
			});
		} catch (error) {
			console.debug('Crystal: could not update link title in', file.path, error);
		}
	}

	/** The title of the page at `url` as link text, or '' if it has none. */
	private async fetchTitle(url: string): Promise<string> {
		const response = await withTimeout(requestUrl({ url, method: 'GET', throw: false }), FETCH_TIMEOUT_MS);
		if (response.status >= 400) return '';
		const contentType = headerValue(response.headers, 'content-type');
		if (contentType && !/html|xml/i.test(contentType)) return '';

		const bytes = response.arrayBuffer;
		const top = new TextDecoder('windows-1252').decode(bytes.slice(0, 4096));
		let html: string;
		try {
			html = new TextDecoder(detectCharset(contentType, top)).decode(bytes);
		} catch {
			html = new TextDecoder('utf-8').decode(bytes);
		}
		return escapeLinkText(extractPageTitle(html));
	}
}

/** Replace the first occurrence of `search` in the editor; false if it isn't there. */
function replaceFirst(editor: Editor, search: string, replacement: string): boolean {
	const index = editor.getValue().indexOf(search);
	if (index < 0) return false;
	editor.replaceRange(replacement, editor.offsetToPos(index), editor.offsetToPos(index + search.length));
	return true;
}

function headerValue(headers: Record<string, string>, name: string): string | undefined {
	const key = Object.keys(headers ?? {}).find(header => header.toLowerCase() === name);
	return key ? headers[key] : undefined;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
	return new Promise((resolve, reject) => {
		const timer = window.setTimeout(() => reject(new Error(`Timed out after ${ms} ms`)), ms);
		promise.then(
			value => { window.clearTimeout(timer); resolve(value); },
			error => { window.clearTimeout(timer); reject(error); },
		);
	});
}
