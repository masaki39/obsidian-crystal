// Pure helpers for "Auto link title": read a page title out of fetched HTML
// and tidy it into Markdown link text. No DOM APIs, so they run in tests.

export interface PageTitle {
	/** `og:title`, falling back to `<title>`; entities decoded, whitespace collapsed. */
	title: string;
	/** `og:site_name`, if the page has one. */
	siteName: string;
}

const NAMED_ENTITIES: Record<string, string> = {
	amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
	hellip: '…', mdash: '—', ndash: '–', middot: '·', bull: '•',
	laquo: '«', raquo: '»', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
	copy: '©', reg: '®', trade: '™', yen: '¥', euro: '€', times: '×',
};

/** Decode numeric (`&#39;`, `&#x27;`) and common named (`&amp;`) HTML entities. */
export function decodeHtmlEntities(text: string): string {
	return text.replace(/&(#[xX][0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, body: string) => {
		if (body[0] === '#') {
			const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
			if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return match;
			try {
				return String.fromCodePoint(code);
			} catch {
				return match;
			}
		}
		return NAMED_ENTITIES[body.toLowerCase()] ?? match;
	});
}

function normalize(text: string): string {
	return decodeHtmlEntities(text).replace(/\s+/g, ' ').trim();
}

function parseAttributes(tag: string): Record<string, string> {
	const attributes: Record<string, string> = {};
	const pattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
	let match: RegExpExecArray | null;
	while ((match = pattern.exec(tag)) !== null) {
		attributes[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? '';
	}
	return attributes;
}

/** Find the page title in `html`: `og:title` first, then `<title>`. Empty strings if none. */
export function extractPageTitle(html: string): PageTitle {
	// Titles live in <head>; ignore the body so an inline <svg><title> can't win.
	const headEnd = html.search(/<\/head\s*>/i);
	const head = headEnd >= 0 ? html.slice(0, headEnd) : html;

	const meta: Record<string, string> = {};
	for (const tag of head.match(/<meta\b[^>]*>/gi) ?? []) {
		const attributes = parseAttributes(tag);
		const key = (attributes.property ?? attributes.name ?? '').toLowerCase();
		if (key && attributes.content !== undefined && !(key in meta)) meta[key] = attributes.content;
	}

	let title = normalize(meta['og:title'] ?? '');
	if (!title) {
		const titleTag = head.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i);
		title = titleTag ? normalize(titleTag[1]) : '';
	}
	return { title, siteName: normalize(meta['og:site_name'] ?? '') };
}

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Separators sites put between the page title and their own name. */
const SEPARATOR = '(?:\\s*[|｜]\\s*|\\s+[-–—·•»/]\\s+|\\s*:\\s+|\\s*[／：]\\s*)';

/**
 * Remove `siteName` when the title starts or ends with it after a separator,
 * e.g. "Release notes | Example" → "Release notes". A title that is only the
 * site name is kept.
 */
export function removeSiteName(title: string, siteName: string): string {
	if (!siteName || title === siteName) return title;
	const name = escapeRegExp(siteName);
	const stripped = title
		.replace(new RegExp(`${SEPARATOR}${name}$`, 'i'), '')
		.replace(new RegExp(`^${name}${SEPARATOR}`, 'i'), '')
		.trim();
	return stripped || title;
}

/** Escape characters that would end Markdown link text early. */
export function escapeLinkText(text: string): string {
	return text.replace(/([[\]])/g, '\\$1');
}

/** The Markdown link text for a fetched page, or '' if it has no usable title. */
export function formatLinkTitle(page: PageTitle, options: { removeSiteName: boolean }): string {
	let title = page.title;
	if (options.removeSiteName) title = removeSiteName(title, page.siteName);
	return escapeLinkText(title);
}

/**
 * Character set of a fetched page: the Content-Type header's `charset`, then a
 * `<meta charset>` / `<meta http-equiv>` near the top, else UTF-8.
 */
export function detectCharset(contentType: string | undefined, head: string): string {
	const fromHeader = contentType?.match(/charset\s*=\s*["']?([\w-]+)/i);
	if (fromHeader) return fromHeader[1].toLowerCase();
	const fromMeta = head.match(/<meta\b[^>]*charset\s*=\s*["']?([\w-]+)/i);
	return fromMeta ? fromMeta[1].toLowerCase() : 'utf-8';
}
