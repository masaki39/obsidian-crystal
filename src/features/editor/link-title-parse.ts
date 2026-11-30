// Pure helpers for "Auto link title": read a page title out of fetched HTML
// and tidy it into Markdown link text. No DOM APIs, so they run in tests.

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

/**
 * The page title in `html`: `og:title` first, then `<title>`, with entities
 * decoded and whitespace collapsed. Empty string if there is none.
 */
export function extractPageTitle(html: string): string {
	// Titles live in <head>; ignore the body so an inline <svg><title> can't win.
	const headEnd = html.search(/<\/head\s*>/i);
	const head = headEnd >= 0 ? html.slice(0, headEnd) : html;

	const meta: Record<string, string> = {};
	// Quoted attribute values may contain `>`.
	for (const tag of head.match(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi) ?? []) {
		const attributes = parseAttributes(tag);
		const key = (attributes.property ?? attributes.name ?? '').toLowerCase();
		if (key && attributes.content !== undefined && !(key in meta)) meta[key] = attributes.content;
	}

	const ogTitle = normalize(meta['og:title'] ?? '');
	if (ogTitle) return ogTitle;
	const titleTag = head.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i);
	return titleTag ? normalize(titleTag[1]) : '';
}

/**
 * Escape characters that would break Markdown link text: brackets (end the
 * text early), `|` (splits a table cell), `<` / `>` (raw HTML), backticks
 * (inline code) and the backslash itself.
 */
export function escapeLinkText(text: string): string {
	return text.replace(/([\\[\]|<>`])/g, '\\$1');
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
