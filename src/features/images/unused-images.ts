import { App, Notice, TFile } from 'obsidian';
import { promptForConfirmation } from '../../shared/ui/confirm-modal';

export const IMAGE_EXTENSIONS = new Set([
	'png', 'jpg', 'jpeg', 'gif', 'bmp', 'svg', 'webp', 'avif', 'tif', 'tiff', 'ico', 'heic',
]);

export function isImagePath(path: string): boolean {
	const dot = path.lastIndexOf('.');
	return dot !== -1 && IMAGE_EXTENSIONS.has(path.substring(dot + 1).toLowerCase());
}

/**
 * Image paths that no note links to. `resolvedLinks` is Obsidian's
 * `metadataCache.resolvedLinks` (source path → target path → count), which
 * already covers wikilinks, Markdown links, embeds and frontmatter links.
 * `extraRefs` adds paths referenced from places it doesn't index (canvases).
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

/** Link paths written inside canvas text: `[[x]]`, `![[x|alias]]`, `[a](x)`, `![a](<x y>)`. */
export function extractLinkpaths(text: string): string[] {
	const result: string[] = [];
	for (const m of text.matchAll(/\[\[([^\]|#^]+)[^\]]*\]\]/g)) result.push(m[1].trim());
	for (const m of text.matchAll(/\]\(\s*(?:<([^>]+)>|([^)\s]+))[^)]*\)/g)) {
		const raw = (m[1] ?? m[2]).split('#')[0];
		if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) continue; // external URL
		try {
			result.push(decodeURIComponent(raw));
		} catch {
			result.push(raw);
		}
	}
	return result;
}

interface CanvasNode {
	type?: string;
	file?: string;
	text?: string;
}

/** Vault paths referenced by canvas files (file nodes and links in text nodes). */
async function collectCanvasRefs(app: App): Promise<Set<string>> {
	const refs = new Set<string>();
	const canvases = app.vault.getFiles().filter(f => f.extension === 'canvas');
	for (const canvas of canvases) {
		let nodes: CanvasNode[];
		try {
			nodes = JSON.parse(await app.vault.cachedRead(canvas))?.nodes ?? [];
		} catch {
			// Can't tell what an unreadable canvas references; refuse rather than over-delete.
			throw new Error(`Failed to read canvas: ${canvas.path}`);
		}
		for (const node of nodes) {
			if (node.type === 'file' && typeof node.file === 'string') {
				refs.add(node.file);
			} else if (node.type === 'text' && typeof node.text === 'string') {
				for (const linkpath of extractLinkpaths(node.text)) {
					const dest = app.metadataCache.getFirstLinkpathDest(linkpath, canvas.path);
					if (dest) refs.add(dest.path);
				}
			}
		}
	}
	return refs;
}

/**
 * Find images no note or canvas links to, show the count and the list, and
 * move them to trash (honoring Obsidian's "Deleted files" setting) only after
 * the user confirms.
 */
export async function deleteUnusedImages(app: App): Promise<void> {
	const files = app.vault.getFiles();

	// resolvedLinks is incomplete until every note is indexed (e.g. right after startup).
	const unindexed = files.some(f => f.extension === 'md' && !app.metadataCache.getFileCache(f));
	if (unindexed) {
		new Notice('Notes are still being indexed. Try again in a moment.');
		return;
	}

	let canvasRefs: Set<string>;
	try {
		canvasRefs = await collectCanvasRefs(app);
	} catch (error) {
		console.error(error);
		new Notice(`${error.message}. No images were deleted.`);
		return;
	}

	const unusedPaths = findUnusedImagePaths(
		files.map(f => f.path),
		app.metadataCache.resolvedLinks,
		canvasRefs,
	);
	if (unusedPaths.length === 0) {
		new Notice('No unused images found.');
		return;
	}

	const confirmed = await promptForConfirmation(
		app,
		'Delete unused images',
		`${unusedPaths.length} image(s) aren't linked from any note or canvas. They will be moved to trash according to Settings → Files and links → Deleted files.`,
		`Delete ${unusedPaths.length} image(s)`,
		unusedPaths,
	);
	if (!confirmed) return;

	let deleted = 0;
	const failed: string[] = [];
	for (const path of unusedPaths) {
		const file = app.vault.getAbstractFileByPath(path);
		if (!(file instanceof TFile)) continue;
		// Re-check: a link may have been added while the dialog was open.
		if (Object.values(app.metadataCache.resolvedLinks).some(targets => path in targets)) continue;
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
