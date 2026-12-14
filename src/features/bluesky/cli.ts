import type { CliData, CliFlags, Plugin } from 'obsidian';

/** What the CLI handlers need; kept narrow so they can be tested without Obsidian. */
export interface CliTargets {
	appendToTimeline(text: string): Promise<boolean>;
	isBlueskyAvailable(): boolean;
	postToBluesky(text: string): Promise<void>;
}

const CONTENT_FLAGS: CliFlags = {
	content: { value: '<text>', description: 'Text to post (\\n for newline, \\t for tab)', required: true },
	raw: { description: 'Keep backslashes in content as typed, so \\n stays \\n' },
};

/** Same rule as the built-in commands: \n and \t become newline and tab unless `raw` is given. */
export function unescapeContent(content: string, raw: boolean): string {
	return raw ? content : content.replace(/\\n/g, '\n').replace(/\\t/g, '\t');
}

function readContent(params: CliData): string | null {
	const content = params.content;
	if (typeof content !== 'string' || content === 'true' || !content.trim()) {
		return null;
	}
	return unescapeContent(content, params.raw === 'true');
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

export async function handleDailyCli(params: CliData, targets: CliTargets): Promise<string> {
	const content = readContent(params);
	if (content === null) {
		return 'Error: content is empty';
	}
	try {
		const written = await targets.appendToTimeline(content);
		return written ? 'Added to daily note timeline' : 'Error: could not open the daily note';
	} catch (error) {
		return `Error: ${errorMessage(error)}`;
	}
}

export async function handleBlueskyCli(params: CliData, targets: CliTargets): Promise<string> {
	const content = readContent(params);
	if (content === null) {
		return 'Error: content is empty';
	}
	if (!targets.isBlueskyAvailable()) {
		return 'Error: Bluesky credentials are not configured';
	}
	try {
		await targets.postToBluesky(content);
		return 'Posted to Bluesky';
	} catch (error) {
		return `Error: ${errorMessage(error)}`;
	}
}

/** Register `obsidian obsidian-crystal:daily` and `obsidian obsidian-crystal:bluesky`. */
export function registerBlueskyCli(plugin: Plugin, targets: CliTargets): void {
	// registerCliHandler exists from Obsidian 1.12.2; skip quietly on older apps.
	if (typeof plugin.registerCliHandler !== 'function') {
		return;
	}
	plugin.registerCliHandler(
		'obsidian-crystal:daily',
		'Append text to the daily note timeline',
		CONTENT_FLAGS,
		params => handleDailyCli(params, targets),
	);
	plugin.registerCliHandler(
		'obsidian-crystal:bluesky',
		'Post text to Bluesky (also added to the daily note timeline when that setting is on)',
		CONTENT_FLAGS,
		params => handleBlueskyCli(params, targets),
	);
}
