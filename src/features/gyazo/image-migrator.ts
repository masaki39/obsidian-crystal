import { Editor, MarkdownView, Notice, TFile } from 'obsidian';
import type { GyazoService } from './service';
import { viewStillShows } from '../../shared/editor-snapshot';

/**
 * Scans the active note for external image URLs, re-uploads them to Gyazo,
 * and replaces the originals in place. Prevents broken image links by
 * rehosting remote images on Gyazo.
 */
export class GyazoImageMigrator {
	private gyazoService: GyazoService;

	constructor(gyazoService: GyazoService) {
		this.gyazoService = gyazoService;
	}

	async replaceExternalImagesInActiveNote(editor: Editor, view: MarkdownView): Promise<void> {
		if (!view.file) {
			new Notice('⚠️ No file is currently open');
			return;
		}

		const sourceFile = view.file;
		const urls = this.collectImageUrls(editor.getValue());

		if (urls.length === 0) {
			new Notice('⚠️ No image URLs to replace');
			return;
		}

		new Notice(`⏳ Uploading ${urls.length} image(s) to Gyazo…`);

		const mapping = new Map<string, string>();
		let failed = 0;

		for (const url of urls) {
			try {
				const newUrl = await this.gyazoService.uploadFromUrl(url);
				mapping.set(url, newUrl);
			} catch (error) {
				console.error(`Failed to migrate image to Gyazo: ${url}`, error);
				failed++;
			}
		}

		if (mapping.size === 0) {
			new Notice(`❌ Failed to upload images (${failed} failed)`);
			return;
		}

		// Replace longest URLs first so shorter URLs that are prefixes of others are not corrupted.
		const sortedUrls = Array.from(mapping.keys()).sort((a, b) => b.length - a.length);
		const replaceUrls = (text: string): string => {
			let result = text;
			for (const oldUrl of sortedUrls) {
				result = result.split(oldUrl).join(mapping.get(oldUrl)!);
			}
			return result;
		};

		// The uploads take a while: apply the replacement to the note as it is
		// now (not the snapshot from before), so edits made meanwhile survive.
		if (viewStillShows(view, sourceFile)) {
			const current = editor.getValue();
			const newContent = replaceUrls(current);
			if (newContent !== current) {
				const cursor = editor.getCursor();
				editor.setValue(newContent);
				editor.setCursor(cursor);
				requestAnimationFrame(() => {
					editor.scrollIntoView({ from: cursor, to: cursor }, true);
				});
			}
		} else {
			// The view was closed or switched to another note: write to the original file instead.
			try {
				if (!(view.app.vault.getAbstractFileByPath(sourceFile.path) instanceof TFile)) {
					throw new Error('the note no longer exists');
				}
				await view.app.vault.process(sourceFile, replaceUrls);
			} catch (error) {
				console.error('Failed to write Gyazo URLs to the note:', error);
				new Notice(`❌ Uploaded to Gyazo, but could not update ${sourceFile.basename}: ${error.message}`);
				return;
			}
		}

		const summary = failed > 0
			? `⚠️ Replaced ${mapping.size} image(s) with Gyazo, ${failed} failed`
			: `✅ Replaced ${mapping.size} image(s) with Gyazo`;
		new Notice(summary);
	}

	/**
	 * Collect unique external image URLs from markdown images, HTML <img> tags,
	 * and bare image URLs. Gyazo-hosted URLs are skipped.
	 */
	private collectImageUrls(content: string): string[] {
		const urls = new Set<string>();

		// Markdown image: ![alt](https://...) — stops the URL at whitespace (optional title) or ')'
		const markdownImageRegex = /!\[[^\]]*\]\((https?:\/\/[^\s)]+)/g;
		// HTML <img src="https://...">
		const htmlImageRegex = /<img\b[^>]*?\bsrc\s*=\s*["'](https?:\/\/[^"']+)["']/gi;
		// Bare image URL with a known extension, bounded by whitespace/delimiters
		const bareImageRegex = /https?:\/\/[^\s<>)"'\]]+\.(?:png|jpe?g|gif|webp|bmp|svg)(?:\?[^\s<>)"'\]]*)?(?=$|[\s<>)"'\]])/gi;

		let match: RegExpExecArray | null;
		while ((match = markdownImageRegex.exec(content)) !== null) {
			urls.add(match[1]);
		}
		while ((match = htmlImageRegex.exec(content)) !== null) {
			urls.add(match[1]);
		}
		while ((match = bareImageRegex.exec(content)) !== null) {
			urls.add(match[0]);
		}

		return Array.from(urls).filter(url => !this.isGyazoUrl(url));
	}

	private isGyazoUrl(url: string): boolean {
		return /^https?:\/\/(?:[a-z0-9-]+\.)?gyazo\.com\//i.test(url);
	}
}
