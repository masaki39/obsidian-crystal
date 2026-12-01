import { extractLinkpaths, findUnusedImagePaths, isImagePath } from '../src/features/images/unused-images';

describe('isImagePath', () => {
	it('matches image extensions case-insensitively', () => {
		expect(isImagePath('a/b.PNG')).toBe(true);
		expect(isImagePath('a/b.webp')).toBe(true);
		expect(isImagePath('a/b.md')).toBe(false);
		expect(isImagePath('a/b.pdf')).toBe(false);
		expect(isImagePath('noext')).toBe(false);
	});
});

describe('findUnusedImagePaths', () => {
	it('returns only images that nothing links to', () => {
		const all = ['note.md', 'img/used.png', 'img/unused.png', 'img/canvas.jpg', 'doc.pdf', 'img/b.webp'];
		const resolved = { 'note.md': { 'img/used.png': 1, 'doc.pdf': 1 } };
		expect(findUnusedImagePaths(all, resolved, ['img/canvas.jpg'])).toEqual(['img/b.webp', 'img/unused.png']);
	});
});

describe('extractLinkpaths', () => {
	it('extracts wikilinks and markdown links, skipping URLs', () => {
		const text = '![[a.png|100]] [[b#h]] ![x](c%20d.png) ![y](<e f.png>) ![z](https://x.com/g.png)';
		expect(extractLinkpaths(text)).toEqual(['a.png', 'b', 'c d.png', 'e f.png']);
	});
});
