/**
 * Quote a value as a single POSIX shell word. Everything inside single quotes
 * is literal, so `$(...)`, backticks, `"` and spaces in file names or settings
 * can't be interpreted by the shell. A `'` is written as `'\''`.
 */
export function shellQuote(value: string): string {
	return `'${value.replace(/'/g, `'\\''`)}'`;
}

/**
 * Expand a leading `~` or `$HOME` / `${HOME}` in a path from settings. Quoting
 * stops the shell from expanding them, so settings that relied on it keep
 * working. Other variables are not expanded.
 */
export function expandHome(path: string | undefined, home: string = require('os').homedir()): string {
	return (path ?? '').replace(/^(?:~|\$HOME|\$\{HOME\})(?=\/|$)/, () => home);
}
