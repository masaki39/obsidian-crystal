import { App, Editor, MarkdownView, Notice, Plugin } from 'obsidian';
import type { CrystalPluginSettings } from '../../settings';
import { ImageProcessor } from '../../shared/image-processor';
import { resolveAttachmentFolder } from './attachment-folder';
import { promptMultipleImagePaste } from './multi-image-paste';
import { deleteUnusedImages, trackLinksResolved } from './unused-images';

export class ImagePasteAndDropHandler {
	private app: App;
	private plugin: Plugin;
	private settings: CrystalPluginSettings;
	private imageProcessor: ImageProcessor;
	private boundPasteHandler: (event: ClipboardEvent) => Promise<void>;
	private boundDragOverHandler: (event: DragEvent) => void;
	private boundDropHandler: (event: DragEvent) => Promise<void>;

	constructor(app: App, settings: CrystalPluginSettings, plugin: Plugin) {
		this.app = app;
		this.settings = settings;
		this.imageProcessor = new ImageProcessor(settings);
		this.boundPasteHandler = this.handlePaste.bind(this);
		this.boundDragOverHandler = this.handleDragOver.bind(this);
		this.boundDropHandler = this.handleDrop.bind(this);
		this.plugin = plugin;
	}

	updateSettings(settings: CrystalPluginSettings) {
		this.settings = settings;
		this.imageProcessor.updateSettings(settings);
	}

	private handleDragOver(event: DragEvent): void {
		// Only handle drag over in markdown views
		const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (!activeView) {
			return;
		}

		// Check if drag contains image files
		const dataTransfer = event.dataTransfer;
		if (!dataTransfer) {
			return;
		}

		const hasImageFiles = Array.from(dataTransfer.items).some(item =>
			item.kind === 'file' && item.type.startsWith('image/')
		);

		if (hasImageFiles) {
			// Prevent default to allow drop
			event.preventDefault();
			event.stopPropagation();
		}
	}

	private async handleDrop(event: DragEvent): Promise<void> {
		// Only handle drop in markdown views
		const markdownView = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (!markdownView) {
			return;
		}
		const editor = markdownView.editor;

		// Check if drop contains image data
		const dataTransfer = event.dataTransfer;
		if (!dataTransfer) {
			return;
		}

		let imageFile: File | null = null;
		for (let i = 0; i < dataTransfer.files.length; i++) {
			const file = dataTransfer.files[i];
			if (file.type.startsWith('image/')) {
				imageFile = file;
				break;
			}
		}

		if (!imageFile) {
			return; // No image found, let default drop behavior handle it
		}

		// Prevent default drop behavior for images
		event.preventDefault();
		event.stopPropagation();

		try {
			await this.processImagePaste(imageFile, editor);
		} catch (error) {
			console.error('Failed to process image drop:', error);
			console.log(`Failed to process image: ${error.message}`);
		}
	}

	private async handlePaste(event: ClipboardEvent): Promise<void> {
		// Only handle paste in markdown views
		const markdownView = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (!markdownView) {
			return;
		}
		const editor = markdownView.editor;

		// Check if clipboard contains data
		const clipboardData = event.clipboardData;
		if (!clipboardData) {
			return;
		}

		// First priority: Check for plain text content
		// This prevents rich text (like from Word) from being treated as an image
		const textData = clipboardData.getData('text/plain');
		if (textData && textData.trim()) {
			// If there's text content, let the default paste behavior handle it
			return;
		}

		// Second priority: Check for HTML content that should be treated as text
		const htmlData = clipboardData.getData('text/html');
		if (htmlData && htmlData.trim()) {
			// Extract text content from HTML and paste as plain text.
			// DOMParser builds an inert document: unlike innerHTML on a live
			// element, it never loads images or runs handlers such as onerror.
			const parsed = new DOMParser().parseFromString(htmlData, 'text/html');
			const textContent = parsed.body?.textContent || '';

			if (textContent.trim()) {
				event.preventDefault();
				event.stopPropagation();
				editor.replaceSelection(textContent);
				return;
			}
		}

		// Third priority: Check for actual image files
		let imageFile: File | null = null;
		for (let i = 0; i < clipboardData.files.length; i++) {
			const file = clipboardData.files[i];
			if (file.type.startsWith('image/')) {
				imageFile = file;
				break;
			}
		}

		// Also check for image items in clipboard data
		if (!imageFile) {
			for (let i = 0; i < clipboardData.items.length; i++) {
				const item = clipboardData.items[i];
				if (item.type.startsWith('image/')) {
					const file = item.getAsFile();
					if (file) {
						imageFile = file;
						break;
					}
				}
			}
		}

		if (!imageFile) {
			return; // No image found, let default paste behavior handle it
		}

		// Prevent default paste behavior for images
		event.preventDefault();
		event.stopPropagation();

		try {
			await this.processImagePaste(imageFile, editor);
		} catch (error) {
			console.error('Failed to process image paste:', error);
			console.log(`Failed to process image: ${error.message}`);
		}
	}

	private async processImagePaste(imageFile: File, editor: Editor): Promise<void> {
		try {
			let processed: { blob: Blob, originalType: string, isConverted: boolean };

			if (this.settings.autoWebpPaste) {
				// Process image using shared processor (without notice since we'll show our own)
				processed = await this.imageProcessor.processImage(imageFile, false);
			} else {
				// Don't process image, just use original
				processed = {
					blob: imageFile,
					originalType: imageFile.type,
					isConverted: false
				};
			}

			// Generate filename for the vault
			const filename = this.imageProcessor.generateTimestampFilename('pasted-image', processed.blob, processed.originalType);

			// Resolve the configured attachment folder ("/", ".", "./sub" forms)
			const attachmentFolder = await resolveAttachmentFolder(this.app);
			const attachmentPath = attachmentFolder ? `${attachmentFolder}/${filename}` : filename;

			// Ensure attachment folder exists
			if (attachmentFolder && !(await this.app.vault.adapter.exists(attachmentFolder))) {
				await this.app.vault.createFolder(attachmentFolder);
			}

			// Convert blob to array buffer
			const arrayBuffer = await processed.blob.arrayBuffer();

			// Save file to vault
			await this.app.vault.createBinary(attachmentPath, arrayBuffer);

			// Insert markdown image link at cursor position
			const markdownImage = `![[${filename}]]`;
			editor.replaceSelection(markdownImage);

			// Show appropriate message
			if (this.settings.autoWebpPaste) {
				if (processed.isConverted) {
					console.log(`Converted image to WebP (quality: ${Math.round(this.settings.webpQuality * 100)}%)`);
				} else if (processed.originalType === 'image/gif') {
					console.log('Skipped conversion for GIF to keep animation');
				}
				console.log(`Saved WebP image to vault: ${filename}`);
			} else {
				console.log(`Saved image to vault: ${filename}`);
			}

		} catch (error) {
			console.error('Error processing image paste:', error);
			throw error;
		}
	}

	/**
	 * Prompt user to select multiple images from file system and paste them
	 */
	promptMultipleImagePaste(editor: Editor): Promise<void> {
		return promptMultipleImagePaste(this.app, this.settings, this.imageProcessor, editor);
	}

	async onload() {
		// Always listen (processing depends on settings). Capture phase so we
		// see paste/drop before the editor; removed automatically on unload.
		this.plugin.registerDomEvent(document, 'paste', this.boundPasteHandler, true);
		this.plugin.registerDomEvent(document, 'dragover', this.boundDragOverHandler, true);
		this.plugin.registerDomEvent(document, 'drop', this.boundDropHandler, true);

		this.plugin.addCommand({
			id: 'crystal-paste-multiple-images-from-filesyste',
			name: 'Image: Paste multiple images from file system',
			editorCallback: (editor: Editor) => {
				this.promptMultipleImagePaste(editor);
			}
		});

		const isLinksResolved = trackLinksResolved(this.plugin);
		this.plugin.addCommand({
			id: 'crystal-delete-unused-images',
			name: 'Image: Delete unused images',
			icon: 'trash-2',
			callback: async () => {
				try {
					await deleteUnusedImages(this.app, isLinksResolved);
				} catch (error) {
					console.error('Failed to delete unused images:', error);
					new Notice('Failed to delete unused images (see console).');
				}
			}
		});
	}
} 
