export function $helperbird_i18n(params, replace) {
	return typeof browser !== 'undefined'
		? browser.i18n.getMessage(params, replace)
		: chrome.i18n.getMessage(params, replace);
}

export function getBrowser() {
	if (isFirefox()) return 'firefox';
	if (isEdge()) return 'edge';
	if (isChrome()) return 'chrome';
	if (isSafari()) return 'safari';
	return 'chrome';
}

export function isFirefox(agent) {
	const userAgent = agent || navigator.userAgent;
	return /firefox/i.test(userAgent);
}

export function isEdge(agent) {
	const userAgent = agent || navigator.userAgent;
	return /Edg/i.test(userAgent);
}

export function isSafari(agent) {
	const userAgent = agent || navigator.userAgent;
	return /Safari/i.test(userAgent) && !/Chrome/i.test(userAgent);
}

export function isChrome(agent, vendor) {
	const userAgent = agent || navigator.userAgent;
	const vendorAgent = vendor || navigator.vendor;
	return /Chrome/.test(userAgent) && /Google Inc/.test(vendorAgent);
}

export function isEmpty(value) {
	return value == null || value === '';
}

export const MAX_EXCLUDED_SITES = 5;
export const GOOGLE_DOCS = 'docs.google.com';
export const EXCLUSION_KEYS = [
	'excludedSites',
	'docsExclusionSeeded',
	'excludeGoogleDocs'
];

// Old profiles can already have a list (even an empty one). Seed once,
// then trust the list alone, including an intentional removal of the last site.
export function resolveExclusions({
	excludedSites,
	docsExclusionSeeded,
	excludeGoogleDocs
}) {
	const sites = new Set();
	if (Array.isArray(excludedSites)) {
		for (const entry of excludedSites) {
			const host = normaliseHost(entry);
			if (host) sites.add(host);
		}
	}
	if (docsExclusionSeeded !== true) {
		// Respect an explicit opt-out from builds with a separate preference.
		if (excludeGoogleDocs === false) sites.delete(GOOGLE_DOCS);
		else sites.add(GOOGLE_DOCS);
	}
	return [...sites];
}

/**
 * Reduce anything the user might paste in - a full URL, a host with a port,
 * a leading www. - down to a bare, comparable hostname.
 */
export function normaliseHost(value) {
	if (typeof value !== 'string') return '';
	const input = value.trim();
	if (
		!input ||
		/[\\\s]/.test(input.split(/[?#]/)[0]) ||
		input.startsWith('/')
	)
		return '';
	try {
		const url = new URL(
			/^[a-z][a-z0-9+.-]*:\/\//i.test(input) ? input : 'https://' + input
		);
		if (
			!['http:', 'https:'].includes(url.protocol) ||
			url.username ||
			url.password
		)
			return '';
		const host = url.hostname.replace(/\.$/, '').replace(/^www\./, '');
		if (host.startsWith('[')) return host; // URL validated an IPv6 literal.
		const valid =
			host.length <= 253 &&
			host
				.split('.')
				.every((label) =>
					/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)
				);
		return valid ? host : '';
	} catch {
		return '';
	}
}

/**
 * A site is excluded when it matches an entry exactly or is a subdomain of
 * one, so excluding 'example.com' also covers 'docs.example.com'.
 */
export function isExcluded(hostname, excludedSites) {
	const host = normaliseHost(hostname);

	if (isEmpty(host) || !Array.isArray(excludedSites)) {
		return false;
	}

	return excludedSites.some((entry) => {
		const site = normaliseHost(entry);
		return !isEmpty(site) && (host === site || host.endsWith(`.${site}`));
	});
}
