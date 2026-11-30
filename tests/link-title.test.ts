import { isUrlOnlyContext } from '../src/features/editor/link-title-context';
import {
	decodeHtmlEntities, detectCharset, escapeLinkText, extractPageTitle, formatLinkTitle, removeSiteName,
} from '../src/features/editor/link-title-parse';
import { linkTarget, linkableUrl } from '../src/features/editor/link-title';
import { isHttpUrl, isImageUrl } from '../src/shared/url';

describe('url helpers', () => {
	it('accepts only single http(s) URLs', () => {
		expect(isHttpUrl('https://example.com/a?b=1')).toBe(true);
		expect(isHttpUrl('  http://example.com  ')).toBe(true);
		expect(isHttpUrl('ftp://example.com')).toBe(false);
		expect(isHttpUrl('example.com')).toBe(false);
		expect(isHttpUrl('see https://example.com')).toBe(false);
		expect(isHttpUrl('obsidian://open?vault=x')).toBe(false);
	});

	it('detects image URLs by extension', () => {
		expect(isImageUrl('https://example.com/a.PNG')).toBe(true);
		expect(isImageUrl('https://example.com/a.jpg?w=200')).toBe(true);
		expect(isImageUrl('https://example.com/page.html')).toBe(false);
	});

	it('linkableUrl skips images and non-URLs', () => {
		expect(linkableUrl(' https://example.com/post \n')).toBe('https://example.com/post');
		expect(linkableUrl('https://example.com/cat.webp')).toBeNull();
		expect(linkableUrl('hello')).toBeNull();
	});

	it('linkTarget escapes only unbalanced parentheses', () => {
		expect(linkTarget('https://en.wikipedia.org/wiki/Foo_(bar)')).toBe('https://en.wikipedia.org/wiki/Foo_(bar)');
		expect(linkTarget('https://example.com/a)b')).toBe('https://example.com/a%29b');
	});
});

describe('extractPageTitle', () => {
	it('prefers og:title over <title>', () => {
		const html = '<html><head><title>Fallback</title><meta property="og:title" content="OG &amp; title"><meta property="og:site_name" content="Example"></head></html>';
		expect(extractPageTitle(html)).toEqual({ title: 'OG & title', siteName: 'Example' });
	});

	it('handles attribute order and quotes', () => {
		const html = "<head><meta content='Reversed' property='og:title'/></head>";
		expect(extractPageTitle(html).title).toBe('Reversed');
	});

	it('falls back to <title> and collapses whitespace', () => {
		const html = '<head><title>\n  Hello\n  &#x4E16;&#30028; </title></head><body><svg><title>no</title></svg></body>';
		expect(extractPageTitle(html).title).toBe('Hello 世界');
	});

	it('ignores titles in the body', () => {
		expect(extractPageTitle('<head></head><body><svg><title>icon</title></svg></body>').title).toBe('');
	});
});

describe('title formatting', () => {
	it('decodes entities', () => {
		expect(decodeHtmlEntities('&lt;a&gt; &quot;b&quot; &#39;c&#39; &hellip; &unknown;')).toBe('<a> "b" \'c\' … &unknown;');
	});

	it('removes the site name at either end', () => {
		expect(removeSiteName('Release notes | Example', 'Example')).toBe('Release notes');
		expect(removeSiteName('Release notes - Example', 'Example')).toBe('Release notes');
		expect(removeSiteName('Example: Release notes', 'Example')).toBe('Release notes');
		expect(removeSiteName('記事タイトル｜サイト', 'サイト')).toBe('記事タイトル');
		expect(removeSiteName('Example', 'Example')).toBe('Example');
		expect(removeSiteName('Example-based design', 'Example')).toBe('Example-based design');
		expect(removeSiteName('Title | Other', 'Example')).toBe('Title | Other');
	});

	it('escapes brackets for link text', () => {
		expect(escapeLinkText('[WIP] title')).toBe('\\[WIP\\] title');
	});

	it('formats with or without site name removal', () => {
		const page = { title: 'A | Site', siteName: 'Site' };
		expect(formatLinkTitle(page, { removeSiteName: true })).toBe('A');
		expect(formatLinkTitle(page, { removeSiteName: false })).toBe('A | Site');
	});

	it('detects the charset from the header, then meta', () => {
		expect(detectCharset('text/html; charset=Shift_JIS', '')).toBe('shift_jis');
		expect(detectCharset('text/html', '<meta charset="EUC-JP">')).toBe('euc-jp');
		expect(detectCharset(undefined, '<meta http-equiv="Content-Type" content="text/html; charset=shift_jis">')).toBe('shift_jis');
		expect(detectCharset(undefined, '')).toBe('utf-8');
	});
});

describe('isUrlOnlyContext', () => {
	const at = (text: string) => {
		const offset = text.indexOf('|');
		return isUrlOnlyContext(text.replace('|', ''), offset);
	};

	it('allows plain text', () => {
		expect(at('Some text |')).toBe(false);
		expect(at('- item |')).toBe(false);
		expect(at('```\ncode\n```\nafter |')).toBe(false);
		expect(at('[a](https://x.com) and |')).toBe(false);
	});

	it('skips code blocks and inline code', () => {
		expect(at('```js\nconst a = |\n```')).toBe(true);
		expect(at('~~~~\n```\n|\n~~~~')).toBe(true);
		expect(at('text `code |')).toBe(true);
	});

	it('skips link targets, autolinks, wikilinks and attributes', () => {
		expect(at('[text](|')).toBe(true);
		expect(at('![alt](|')).toBe(true);
		expect(at('<|')).toBe(true);
		expect(at('<a href="|')).toBe(true);
		expect(at('[[|')).toBe(true);
		expect(at('[ref]: |')).toBe(true);
	});

	it('skips frontmatter', () => {
		expect(at('---\nsource: |\n---\nbody')).toBe(true);
		expect(at('---\nsource: x\n---\nbody |')).toBe(false);
	});
});
