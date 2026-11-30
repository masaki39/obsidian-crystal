import { EditorView } from '@codemirror/view';
import { type App, type Editor, type Plugin, requestUrl } from 'obsidian';
import type { CrystalPluginSettings } from '../../settings';
import { isImageUrl, parseHttpUrl } from '../../shared/url';
import { isUrlOnlyContext } from './link-title-context';
import { detectCharset, escapeLinkText, extractPageTitle, formatLinkTitle } from './link-title-parse';

const PLACEHOLDER_TEXT = 'Fetching title…';
const FETCH_TIMEOUT_MS = 15000;

/** The URL to link to if `text` is one http(s) URL that isn't an image, else null. */
export function linkableUrl(text: string): string | null {
	const trimmed = text.trim();
	if (!parseHttpUrl(trimmed) || isImageUrl(trimmed)) return null;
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
	/** Shift is down in an editor (so Cmd/Ctrl+Shift+V is a plain paste). */
	private shiftHeld = false;
	/** A drag started inside an editor (moving text, not dropping a new URL). */
	private internalDrag = false;

	constructor(private app: App, private plugin: Plugin, private settings: CrystalPluginSettings) {}

	updateSettings(settings: CrystalPluginSettings) {
		this.settings = settings;
	}

	onload() {
		const { workspace } = this.app;
		this.plugin.registerEvent(workspace.on('editor-paste', (evt, editor) => this.handlePaste(evt, editor)));
		this.plugin.registerEvent(workspace.on('editor-drop', (evt, editor) => this.handleDrop(evt, editor)));
		// Editor-level DOM handlers work in pop-out windows too and are removed on unload.
		this.plugin.registerEditorExtension(EditorView.domEventHandlers({
			keydown: (evt) => { this.shiftHeld = evt.shiftKey; return false; },
			keyup: (evt) => { if (evt.key === 'Shift') this.shiftHeld = false; return false; },
			blur: () => { this.shiftHeld = false; return false; },
			dragstart: () => { this.internalDrag = true; return false; },
			dragend: () => { this.internalDrag = false; return false; },
		}));
	}

	private handlePaste(evt: ClipboardEvent, editor: Editor) {
		if (!this.settings.autoLinkTitleEnabled || evt.defaultPrevented || this.shiftHeld) return;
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
		this.insertWithTitle(editor, url);
	}

	private handleDrop(evt: DragEvent, editor: Editor) {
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
		this.insertWithTitle(editor, url);
	}

	private async insertWithTitle(editor: Editor, url: string) {
		const target = linkTarget(url);
		const placeholder = `[${PLACEHOLDER_TEXT}](${target})`;
		editor.replaceSelection(placeholder);

		let title = '';
		try {
			title = await this.fetchTitle(url);
		} catch (error) {
			console.debug('Crystal: could not fetch link title', url, error);
		}
		replaceFirst(editor, placeholder, title ? `[${title}](${target})` : url);
	}

	/** The formatted title of the page at `url`, or '' if it has none. */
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
		return formatLinkTitle(extractPageTitle(html), { removeSiteName: this.settings.autoLinkTitleRemoveSiteName });
	}
}

/** Replace the first occurrence of `search` in the note; no-op if it's gone (e.g. the user deleted it). */
function replaceFirst(editor: Editor, search: string, replacement: string) {
	const index = editor.getValue().indexOf(search);
	if (index < 0) return;
	editor.replaceRange(replacement, editor.offsetToPos(index), editor.offsetToPos(index + search.length));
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
