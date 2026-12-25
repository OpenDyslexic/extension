const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { bump, nextVersion } = require('../scripts/bump');
const targets = ['chrome', 'edge', 'firefox', 'safari'];
const manifests = Object.fromEntries(
	targets.map((name) => [
		name,
		require('../config/' + name + '-manifest.json')
	])
);

it.each(targets)(
	'%s uses the same release, font resources, storage and configurable Docs exclusion (#24)',
	(name) => {
		const manifest = manifests[name];
		expect(manifest.version).toEqual(manifests.chrome.version);
		expect(manifest.manifest_version).toBe(3);
		expect(manifest.permissions).toEqual(['storage']);
		const [content] = manifest.content_scripts;
		expect(content.matches).toContain('https://*/*');
		expect(content.js).toContain('scripts/engine.js');
		expect(content.exclude_matches ?? []).toEqual([]);
		expect(content.exclude_globs ?? []).toEqual([]);
		const [fonts] = manifest.web_accessible_resources;
		expect(fonts.matches).toEqual(content.matches);
		expect(fonts.resources).toHaveLength(4);
		for (const font of fonts.resources)
			expect(fs.existsSync(path.resolve(__dirname, '../app', font))).toBe(
				true
			);
	}
);

it('#75 preserves the Firefox identity and uses a nonpersistent event page', () => {
	const {
		background,
		browser_specific_settings: { gecko }
	} = manifests.firefox;
	expect(background).toEqual({
		scripts: ['scripts/background.js'],
		persistent: false
	});
	expect(gecko.id).toBe('{759dbb01-b646-4327-bf9e-69ca2543ef8d}');
	expect(gecko.data_collection_permissions.required).toEqual(['none']);
});

it('keeps the Firefox add-on name identical in every locale for AMO validation', () => {
	const directory = path.resolve(__dirname, '../app/_locales');
	expect(manifests.firefox.name).toBe('__MSG_appNameFirefox__');
	for (const locale of fs.readdirSync(directory, { withFileTypes: true })) {
		if (!locale.isDirectory()) continue;
		const messages = JSON.parse(
			fs.readFileSync(path.join(directory, locale.name, 'messages.json'))
		);
		expect([locale.name, messages.appNameFirefox.message]).toEqual([
			locale.name,
			'OpenDyslexic'
		]);
	}
});

it.each(['chrome', 'edge', 'safari'])(
	'%s declares a background worker',
	(name) => {
		expect(manifests[name].background).toEqual({
			service_worker: 'scripts/background.js'
		});
	}
);

it('dates builds locally and increments the highest same-day revision across all browsers', () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'od-bump-'));
	try {
		for (const browser of targets) {
			fs.writeFileSync(
				path.join(dir, browser + '-manifest.json'),
				JSON.stringify({ version: '2025.12.31', name: browser })
			);
		}
		const now = new Date(2026, 0, 2, 0, 1);
		expect(bump(dir, now)).toBe('2026.1.2');
		expect(bump(dir, now)).toBe('2026.1.2.1');
		for (const browser of targets) {
			expect(
				JSON.parse(
					fs.readFileSync(path.join(dir, browser + '-manifest.json'))
				)
			).toEqual({ version: '2026.1.2.1', name: browser });
		}
		expect(nextVersion(['2025.1.1', '2026.1.2.11'], now)).toBe(
			'2026.1.2.12'
		);
		expect(bump(dir, new Date(2026, 0, 3))).toBe('2026.1.3');
		expect(() => bump(dir, now)).toThrow('downgrade');
		expect(() => nextVersion(['2026.1.2.65535'], now)).toThrow('limit');
	} finally {
		fs.rmSync(dir, { recursive: true, force: true });
	}
});

it('#84 translations contain the same messages and substitutions as English', () => {
	const directory = path.resolve(__dirname, '../app/_locales');
	const english = require('../app/_locales/en/messages.json');
	for (const locale of fs
		.readdirSync(directory, { withFileTypes: true })
		.filter((entry) => entry.isDirectory())) {
		const messages = JSON.parse(
			fs.readFileSync(path.join(directory, locale.name, 'messages.json'))
		);
		expect(Object.keys(messages).sort()).toEqual(
			Object.keys(english).sort()
		);
		for (const key of Object.keys(english)) {
			const { message, placeholders } = messages[key];
			expect(message.trim()).not.toBe('');
			for (const name of Object.keys(english[key].placeholders || {})) {
				expect(placeholders[name].content).toBe('$1');
				expect(message).toContain('$' + name.toUpperCase() + '$');
			}
		}
		expect(messages.on.message).not.toEqual(messages.off.message);
	}
});
it.each([
	['zh', '开启', '关闭'],
	['zh_TW', '開啟', '關閉']
])('#84 %s on and off labels describe switch states', (locale, on, off) => {
	const messages = require('../app/_locales/' + locale + '/messages.json');
	expect([messages.on.message, messages.off.message]).toEqual([on, off]);
});

it('renders each toolbar and store icon from a single vector source', () => {
	const { renderIcon, sizes } = require('../scripts/icons');
	for (const size of sizes) {
		const asset = 'assets/images/icons/icon-' + size + '.png';
		const png = fs.readFileSync(path.resolve(__dirname, '../app', asset));
		expect(png.readUInt32BE(16)).toBe(size);
		expect(png.readUInt32BE(20)).toBe(size);
		expect(renderIcon(size).equals(png)).toBe(true);
		for (const manifest of Object.values(manifests)) {
			if (size <= 128)
				expect(manifest.action.default_icon[size]).toBe(asset);
		}
	}
});

it('keeps the toolbar O black on solid mint with at least 10:1 contrast', () => {
	const { PNG } = require('pngjs');
	const { renderIcon } = require('../scripts/icons');
	for (const size of [16, 32, 128]) {
		const { data } = PNG.sync.read(renderIcon(size));
		const pixel = (x, y) => {
			const offset = (y * size + x) * 4;
			return [...data.subarray(offset, offset + 4)];
		};
		const middle = size / 2;
		const mint = pixel(middle, middle);
		expect(mint).toEqual([94, 212, 157, 255]);
		expect(pixel(0, middle)).toEqual(mint);
		expect(pixel(size - 1, middle)).toEqual(mint);
		expect(pixel(middle, (size * 3) / 4)).toEqual([0, 0, 0, 255]);
		const [red, green, blue] = mint.map(
			(value) => ((value / 255 + 0.055) / 1.055) ** 2.4
		);
		const light = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
		expect((light + 0.05) / 0.05).toBeGreaterThanOrEqual(10);
	}
});

it('exports the iOS app icon as a square opaque RGB image', () => {
	const png = require('../scripts/icons').renderIOSIcon();
	expect(png.readUInt32BE(16)).toBe(1024);
	expect(png.readUInt32BE(20)).toBe(1024);
	expect(png[25]).toBe(2);
});

it('keeps Safari setup zoomable, scrollable and labelled', () => {
	const { prepareHost } = require('../scripts/safari-host');
	const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'od-host-'));
	try {
		const resources = path.join(directory, 'Resources');
		const assets = path.join(
			directory,
			'Assets.xcassets',
			'AppIcon.appiconset'
		);
		const base = path.join(resources, 'Base.lproj');
		fs.mkdirSync(base, { recursive: true });
		fs.mkdirSync(assets, { recursive: true });
		fs.writeFileSync(
			path.join(assets, 'Contents.json'),
			JSON.stringify({ images: [] })
		);
		const file = path.join(base, 'Main.html');
		const controller = path.join(directory, 'ViewController.swift');
		fs.writeFileSync(
			file,
			'<html><head><meta name="viewport" content="width=device-width, user-scalable=no"></head><body><img height="128" alt="OpenDyslexic Icon"></body></html>'
		);
		fs.writeFileSync(
			controller,
			'webView.scrollView.isScrollEnabled = false'
		);
		prepareHost(directory);
		const doc = new DOMParser().parseFromString(
			fs.readFileSync(file, 'utf8'),
			'text/html'
		);
		expect(doc.documentElement.lang).toBe('en');
		expect(doc.title).toBe('OpenDyslexic');
		expect(doc.querySelector('main h1').textContent).toBe('OpenDyslexic');
		expect(doc.querySelector('meta').content).not.toContain(
			'user-scalable=no'
		);
		expect(fs.readFileSync(controller, 'utf8')).toContain(
			'isScrollEnabled = true'
		);
	} finally {
		fs.rmSync(directory, { recursive: true, force: true });
	}
});
