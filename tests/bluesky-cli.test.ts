import { handleBlueskyCli, handleDailyCli, type CliTargets } from '../src/features/bluesky/cli';

function targets(overrides: Partial<CliTargets> = {}) {
	const calls = { daily: [] as string[], bluesky: [] as string[] };
	const t: CliTargets = {
		appendToTimeline: async text => { calls.daily.push(text); return true; },
		isBlueskyAvailable: () => true,
		postToBluesky: async text => { calls.bluesky.push(text); },
		...overrides,
	};
	return { t, calls };
}

describe('obsidian-crystal:daily', () => {
	it('appends the content to the timeline', async () => {
		const { t, calls } = targets();
		expect(await handleDailyCli({ content: 'hello' }, t)).toBe('Added to daily note timeline');
		expect(calls.daily).toEqual(['hello']);
	});

	it('rejects empty or missing content without writing', async () => {
		const { t, calls } = targets();
		expect(await handleDailyCli({}, t)).toBe('Error: content is empty');
		expect(await handleDailyCli({ content: '  ' }, t)).toBe('Error: content is empty');
		expect(await handleDailyCli({ content: 'true' }, t)).toBe('Error: content is empty');
		expect(calls.daily).toEqual([]);
	});

	it('reports a daily note that could not be written', async () => {
		const { t } = targets({ appendToTimeline: async () => false });
		expect(await handleDailyCli({ content: 'x' }, t)).toBe('Error: could not open the daily note');
	});
});

describe('obsidian-crystal:bluesky', () => {
	it('posts the content', async () => {
		const { t, calls } = targets();
		expect(await handleBlueskyCli({ content: 'hi' }, t)).toBe('Posted to Bluesky');
		expect(calls.bluesky).toEqual(['hi']);
	});

	it('refuses without credentials', async () => {
		const { t, calls } = targets({ isBlueskyAvailable: () => false });
		expect(await handleBlueskyCli({ content: 'hi' }, t)).toBe('Error: Bluesky credentials are not configured');
		expect(calls.bluesky).toEqual([]);
	});

	it('returns the post error as text', async () => {
		const { t } = targets({ postToBluesky: async () => { throw new Error('boom'); } });
		expect(await handleBlueskyCli({ content: 'hi' }, t)).toBe('Error: boom');
	});
});

describe('content escapes', () => {
	it('turns \\n and \\t into newline and tab', async () => {
		const { t, calls } = targets();
		await handleDailyCli({ content: 'a\\nb\\tc' }, t);
		expect(calls.daily).toEqual(['a\nb\tc']);
	});

	it('keeps backslashes with raw', async () => {
		const { t, calls } = targets();
		await handleBlueskyCli({ content: 'a\\nb', raw: 'true' }, t);
		expect(calls.bluesky).toEqual(['a\\nb']);
	});
});
