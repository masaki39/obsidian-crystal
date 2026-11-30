/** Parse `text` as an absolute http(s) URL, or return null. Surrounding whitespace is ignored. */
export function parseHttpUrl(text: string): URL | null {
	const trimmed = text.trim();
	if (!trimmed || /\s/.test(trimmed)) return null;
	try {
		const url = new URL(trimmed);
		return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
	} catch {
		return null;
	}
}

export function isHttpUrl(text: string): boolean {
	return parseHttpUrl(text) !== null;
}

const IMAGE_EXTENSION = /\.(png|jpe?g|gif|webp|avif|svg|bmp|ico|tiff?|heic)$/i;

/** True for http(s) URLs whose path ends in an image file extension. */
export function isImageUrl(text: string): boolean {
	const url = parseHttpUrl(text);
	return !!url && IMAGE_EXTENSION.test(url.pathname);
}
