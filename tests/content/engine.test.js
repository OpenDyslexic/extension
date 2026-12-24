const style = () => document.getElementById('opendyslexic-font-styles');
let changed;
function set(values, area = 'local') {
	const updates = Object.fromEntries(
		Object.entries(values).map(([key, newValue]) => [key, { newValue }])
	);
	changed(updates, area);
}

async function start(initial = {}) {
	chrome.storage.local.get.mockResolvedValueOnce(initial);
	jest.isolateModules(() => require('../../app/scripts/content/engine'));
	changed = chrome.storage.onChanged.addListener.mock.calls[0][0];
	await Promise.resolve();
}

beforeEach(() => {
	jest.clearAllMocks();
	document.body.className = 'site';
	document.body.innerHTML = '<p>Example</p>';
});
afterEach(() => {
	set({ enabled: false });
	document.head.innerHTML = '';
});

it('reads the font and both exclusion settings and defaults to disabled', async () => {
	await start();
	expect(chrome.storage.local.get).toHaveBeenCalledWith([
		'enabled',
		'font',
		'excludedSites',
		'docsExclusionSeeded',
		'excludeGoogleDocs'
	]);
	expect(style()).toBeNull();
	expect(document.body.className).toBe('site');
});

it.each([
	['regular', 'regular'],
	['italic', 'italic'],
	['bold', 'bold'],
	['unexpected value', 'regular'],
	[null, 'regular']
])('validates mode %s on startup', async (font, expected) => {
	await start({ enabled: true, font });
	expect(document.body.className).toBe('site opendyslexic-font-' + expected);
	expect(style().tagName).toBe('STYLE');
});

it('changes modes without accumulating styles or classes and disables cleanly', async () => {
	await start();
	set({ font: 'bold' });
	expect(style()).toBeNull();
	set({ enabled: true });
	const original = style();
	expect(document.body.classList.contains('opendyslexic-font-bold')).toBe(
		true
	);
	set({ font: 'italic' });
	expect(style()).toBe(original);
	expect(document.body.className).toBe('site opendyslexic-font-italic');
	set({ enabled: undefined });
	expect(style()).toBeNull();
	expect(document.body.className).toBe('site');
});

it('respects exclusions at startup and after font or list changes', async () => {
	await start({ enabled: true, excludedSites: ['localhost'] });
	expect(style()).toBeNull();
	set({ font: 'bold' });
	expect(style()).toBeNull();
	set({ excludedSites: ['other.net'] });
	expect(document.body.classList.contains('opendyslexic-font-bold')).toBe(
		true
	);
	set({ excludedSites: ['localhost'] });
	expect(style()).toBeNull();
	set({ excludedSites: undefined });
	expect(style()).not.toBeNull();
});

it('#100 ignores unrelated, duplicate, and ineffective changes', async () => {
	await start({ enabled: true });
	const original = style().firstChild;
	set({ enabled: false }, 'sync');
	set({ other: 123 });
	set({ docsExclusionSeeded: true });
	set({ enabled: true, font: 'regular', excludedSites: ['elsewhere.com'] });
	expect(style().firstChild).toBe(original);
	expect(chrome.runtime.getURL).toHaveBeenCalledTimes(1);
});

it('#91 handles all three private use ranges and restores the page when disabled', async () => {
	const mark = '[data-opendyslexic-glyph]';
	document.body.innerHTML =
		'<i>\uE001</i><b>\u{F0001}</b><span>\u{10FFFD}</span><p>Normal</p>';
	await start({ enabled: true });
	expect(document.querySelectorAll(mark)).toHaveLength(3);
	const span = document.querySelector('span');
	span.textContent = 'plain';
	await Promise.resolve();
	expect(span.matches(mark)).toBe(false);
	span.firstChild.data = '\uE002';
	await Promise.resolve();
	expect(span.matches(mark)).toBe(true);
	set({ enabled: false });
	span.append('new \uE000');
	await Promise.resolve();
	expect(document.querySelectorAll(mark)).toHaveLength(0);
});

it('does not remove page-owned styles or similar class names', async () => {
	const site = document.createElement('style');
	site.id = 'opendyslexic-font-styles';
	document.head.appendChild(site);
	document.body.classList.add('opendyslexic-font-site');
	await start({ enabled: true });
	set({ enabled: false });
	expect(site.isConnected).toBe(true);
	expect(document.body.classList.contains('opendyslexic-font-site')).toBe(
		true
	);
});

it('supplies only the hostname on request even when the font is disabled', async () => {
	await start();
	const listener = chrome.runtime.onMessage.addListener.mock.calls[0][0];
	const reply = jest.fn();
	listener({ type: 'other' }, {}, reply);
	expect(reply).not.toHaveBeenCalled();
	listener({ type: 'currentHost' }, {}, reply);
	expect(reply).toHaveBeenCalledWith('localhost');
});
