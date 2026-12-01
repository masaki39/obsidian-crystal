import { App, Notice, Plugin, TFile } from 'obsidian';
import { promptForConfirmation } from '../../shared/ui/confirm-modal';

export const IMAGE_EXTENSIONS = new Set([
	'png', 'jpg', 'jpeg', 'gif', 'bmp', 'svg', 'webp', 'avif', 'tif', 'tiff', 'ico', 'heic',
]);

export function isImagePath(path: string): boolean {
	const dot = path.lastIndexOf('.');
	return dot !== -1 && IMAGE_EXTENSIONS.has(path.substring(dot + 1).toLowerCase());
}

/**
 * Image paths that nothing references. `resolvedLinks` is Obsidian's
 * `metadataCache.resolvedLinks` (source path → target path → count), which
 * covers wikilinks, Markdown links, embeds and frontmatter links.
 * `extraRefs` adds paths referenced from places it doesn't index.
 */
export function findUnusedImagePaths(
	allPaths: string[],
	resolvedLinks: Record<string, Record<string, number>>,
	extraRefs: Iterable<string> = [],
): string[] {
	const used = new Set<string>(extraRefs);
	for (const targets of Object.values(resolvedLinks)) {
		for (const target of Object.keys(targets)) used.add(target);
	}
	return allPaths.filter(path => isImagePath(path) && !used.has(path)).sort();
}

function decodeLinkpath(raw: string): string {
	try {
		return decodeURIComponent(raw);
	} catch {
		return raw;
	}
}

const isExternal = (raw: string) => /^[a-z][a-z0-9+.-]*:/i.test(raw);

/**
 * Link paths written in text: `[[x]]`, `![[x|alias]]`, `![[x\|alias]]` (in
 * tables), `[a](x)`, `![a](<x y>)`, `![a](x (1).png)` and `<img src="x">`.
 * Errs toward finding too much: anything extra only keeps an image.
 */
export function extractLinkpaths(text: string): string[] {
	const result: string[] = [];
	for (const m of text.matchAll(/\[\[([^\]|#^]+)[^\]]*\]\]/g)) {
		result.push(m[1].trim().replace(/\\$/, ''));
	}
	for (const m of text.matchAll(/\]\(\s*(?:<([^>]+)>|((?:[^()\s]|\([^()\s]*\))+))/g)) {
		const raw = (m[1] ?? m[2]).split('#')[0];
		if (!isExternal(raw)) result.push(decodeLinkpath(raw));
	}
	for (const m of text.matchAll(/<img\b[^>]*?\ssrc\s*=\s*(?:"([^"]+)"|'([^']+)')/gi)) {
		const raw = (m[1] ?? m[2]).split('#')[0];
		if (!isExternal(raw)) result.push(decodeLinkpath(raw));
	}
	return result;
}

/** Every string in a frontmatter value (nested lists and objects included). */
export function collectStrings(value: unknown, out: string[] = []): string[] {
	if (typeof value === 'string') out.push(value);
	else if (Array.isArray(value)) value.forEach(item => collectStrings(item, out));
	else if (value && typeof value === 'object') Object.values(value).forEach(item => collectStrings(item, out));
	return out;
}

function resolveImage(app: App, linkpath: string, sourcePath: string): string | null {
	const clean = linkpath.trim().replace(/^\/+/, '');
	if (!isImagePath(clean)) return null;
	const dest = app.metadataCache.getFirstLinkpathDest(clean, sourcePath) ?? app.vault.getAbstractFileByPath(clean);
	return dest instanceof TFile ? dest.path : null;
}

interface CanvasNode {
	type?: unknown;
	file?: unknown;
	text?: unknown;
	background?: unknown;
}

function parseCanvasNodes(content: string): CanvasNode[] {
	// A canvas that was created but never edited can be an empty file.
	if (content.trim() === '') return [];
	const nodes = JSON.parse(content)?.nodes;
	if (!Array.isArray(nodes)) return [];
	return nodes.filter((node): node is CanvasNode => !!node && typeof node === 'object');
}

/**
 * Image paths referenced where `resolvedLinks` doesn't look: frontmatter
 * strings (`cover: img/a.png`), `<img src>` in notes, and canvases (file
 * nodes, group backgrounds, links in text nodes). Throws if a canvas can't
 * be parsed, since its references would be unknown.
 */
async function collectExtraRefs(app: App): Promise<Set<string>> {
	const refs = new Set<string>();
	const add = (linkpath: string, sourcePath: string) => {
		const path = resolveImage(app, linkpath, sourcePath);
		if (path) refs.add(path);
	};

	for (const file of app.vault.getFiles()) {
		if (file.extension === 'md') {
			const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
			for (const value of collectStrings(frontmatter)) {
				const links = extractLinkpaths(value);
				(links.length > 0 ? links : [value]).forEach(link => add(link, file.path));
			}
			for (const link of extractLinkpaths(await app.vault.cachedRead(file))) add(link, file.path);
		} else if (file.extension === 'canvas') {
			let nodes: CanvasNode[];
			try {
				nodes = parseCanvasNodes(await app.vault.cachedRead(file));
			} catch {
				// Can't tell what an unreadable canvas references; refuse rather than over-delete.
				throw new Error(`Failed to read canvas: ${file.path}`);
			}
			for (const node of nodes) {
				if (typeof node.file === 'string') add(node.file, file.path);
				if (typeof node.background === 'string') add(node.background, file.path);
				if (typeof node.text === 'string') {
					for (const link of extractLinkpaths(node.text)) add(link, file.path);
				}
			}
		}
	}
	return refs;
}

/**
 * Tracks whether Obsidian has finished resolving links. Right after startup
 * notes already have a (persisted) cache but `resolvedLinks` may still be
 * incomplete; it is complete once `resolved` fires. If the plugin loads after
 * the layout is ready (enabled later), the initial resolve is long done.
 */
export function trackLinksResolved(plugin: Plugin): () => boolean {
	let resolved = plugin.app.workspace.layoutReady;
	plugin.registerEvent(plugin.app.metadataCache.on('resolved', () => { resolved = true; }));
	return () => resolved;
}

async function findUnusedImages(app: App): Promise<string[]> {
	const extraRefs = await collectExtraRefs(app);
	return findUnusedImagePaths(app.vault.getFiles().map(f => f.path), app.metadataCache.resolvedLinks, extraRefs);
}

/**
 * Find images nothing references, show the count and the list, and move them
 * to trash (honoring Obsidian's "Deleted files" setting) only after the user
 * confirms.
 */
export async function deleteUnusedImages(app: App, isLinksResolved: () => boolean): Promise<void> {
	const unindexed = app.vault.getFiles().some(f => f.extension === 'md' && !app.metadataCache.getFileCache(f));
	if (!isLinksResolved() || unindexed) {
		new Notice('Notes are still being indexed. Try again in a moment.');
		return;
	}

	let unusedPaths: string[];
	try {
		unusedPaths = await findUnusedImages(app);
	} catch (error) {
		console.error(error);
		new Notice(`${error.message}. No images were deleted.`);
		return;
	}
	if (unusedPaths.length === 0) {
		new Notice('No unused images found.');
		return;
	}

	const confirmed = await promptForConfirmation(
		app,
		'Delete unused images',
		`${unusedPaths.length} image(s) aren't referenced from any note or canvas. They will be moved to trash according to Settings → Files and links → Deleted files.`,
		`Delete ${unusedPaths.length} image(s)`,
		unusedPaths,
	);
	if (!confirmed) return;

	// Re-check: a note or canvas may have started using an image while the dialog was open.
	let stillUnused: Set<string>;
	try {
		stillUnused = new Set(await findUnusedImages(app));
	} catch (error) {
		console.error(error);
		new Notice(`${error.message}. No images were deleted.`);
		return;
	}

	let deleted = 0;
	const failed: string[] = [];
	for (const path of unusedPaths) {
		if (!stillUnused.has(path)) continue;
		const file = app.vault.getAbstractFileByPath(path);
		if (!(file instanceof TFile)) continue;
		try {
			await app.fileManager.trashFile(file);
			deleted++;
		} catch (error) {
			console.error(`Failed to delete unused image: ${path}`, error);
			failed.push(path);
		}
	}

	new Notice(failed.length > 0
		? `Deleted ${deleted} image(s). Failed to delete ${failed.length} (see console).`
		: `Deleted ${deleted} unused image(s).`);
}
