const { test, expect, chromium } = require('@playwright/test');
const path = require('node:path');
const fs = require('node:fs');

const dist = path.resolve(__dirname, '../../dist');
const targets = { chromium: 'chrome', webkit: 'safari', firefox: 'firefox' };

// Run the actual compiled popup and content scripts in each rendering engine.
// Only the extension namespace is mocked outside the native Chromium test.
async function load(
	page,
	{
		lang = 'en',
		settings = {},
		html,
		hostname = 'example.org',
		failure = ''
	} = {}
) {
	const root = path.join(dist, targets[test.info().project.name]);
	const messages = JSON.parse(
		fs.readFileSync(path.join(root, '_locales', lang, 'messages.json'))
	);
	await page.route('**/*', (route) => {
		const file = new URL(route.request().url()).pathname;
		if (file === '/' && html)
			return route.fulfill({ contentType: 'text/html', body: html });
		return route.fulfill({
			path: path.join(root, file === '/' ? 'index.html' : file)
		});
	});
	await page.addInitScript(
		({ lang, settings, messages, failure }) => {
			const listeners = [];
			const api = {
				runtime: {
					getURL: (file) => location.origin + '/' + file,
					onMessage: { addListener() {} }
				},
				tabs: {
					query: async () => [{ id: 1 }],
					sendMessage: async () => 'www.current.test'
				},
				i18n: {
					getUILanguage: () => lang,
					getMessage: (key, arg) =>
						messages[key]?.message.replace(/\$\w+\$/g, arg)
				},
				storage: {
					onChanged: { addListener: (fn) => listeners.push(fn) },
					local: {
						async get() {
							if (failure === 'read') throw Error('read');
							return { ...settings };
						},
						async set(update) {
							if (failure === 'write') throw Error('write');
							Object.assign(settings, update);
							const changes = Object.fromEntries(
								Object.entries(update).map(
									([key, newValue]) => [key, { newValue }]
								)
							);
							listeners.forEach((fn) => fn(changes, 'local'));
						}
					}
				}
			};
			window.browser = api;
		},
		{ lang, settings, messages, failure }
	);
	await page.goto('https://' + hostname + '/');
	if (html) await page.addScriptTag({ url: '/scripts/engine.js' });
}

async function audit(page) {
	await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
	const violations = await page.evaluate(async () => {
		const result = await window.axe.run(document, {
			runOnly: {
				type: 'tag',
				values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
			}
		});
		return result.violations.map((v) => [
			v.id,
			v.nodes.map((n) => [n.target, n.failureSummary])
		]);
	});
	expect(violations).toEqual([]);
}

test('popup passes automated WCAG A/AA checks with keyboard interaction', async ({
	page
}) => {
	await load(page);
	const toggle = page.getByRole('switch', { name: 'OpenDyslexic' });
	await expect(toggle).toBeEnabled();
	await expect(
		page.getByRole('heading', { name: 'OpenDyslexic' })
	).toBeVisible();
	await expect(page.locator('header img, header svg')).toHaveCount(0);
	await audit(page);
	await toggle.focus();
	await page.keyboard.press('Space');
	await expect(toggle).toBeChecked();
	// Safari on macOS uses Option+Tab for all controls with the default keyboard setting.
	await page.keyboard.press(
		test.info().project.name === 'webkit' && process.platform === 'darwin'
			? 'Alt+Tab'
			: 'Tab'
	);
	await expect(
		page.getByRole('radio', { name: 'Regular', exact: true })
	).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await expect(page.getByRole('radio', { name: 'Bold' })).toBeChecked();
	const nextKey =
		test.info().project.name === 'webkit' && process.platform === 'darwin'
			? 'Alt+Tab'
			: 'Tab';
	await page.keyboard.press(nextKey);
	await expect(page.locator('.sites summary')).toBeFocused();
	await page.keyboard.press('Enter');
	await page.keyboard.press('Tab');
	const field = page.getByRole('textbox', { name: 'Excluded sites' });
	await expect(field).toBeFocused();
	await expect(field).toHaveValue('current.test');
	await expect(field).toHaveCSS('outline-style', 'solid');
	await field.fill('https://www.example.net/page');
	await field.press('Enter');
	await expect(page.getByRole('status')).toContainText('Settings saved');
	const remove = page.getByRole('button', { name: 'Remove example.net' });
	await expect(remove).toBeVisible();
	await field.fill('example.net');
	await field.press('Enter');
	await expect(page.locator('#problem')).toContainText('already excluded');
	await page.locator('.links summary').click();
	await audit(page);
	await remove.press('Enter');
	await expect(field).toBeFocused();
	await expect(remove).toHaveCount(0);
	await field.fill('not a host');
	await field.press('Enter');
	await expect(field).toHaveAttribute('aria-invalid', 'true');
	await expect(page.locator('#problem')).toContainText('example.com');
});

test('adding the fifth site makes room for the list and removing one restores keyboard input', async ({
	page
}) => {
	await load(page, {
		settings: {
			excludedSites: [
				'mail.google.com',
				'github.com',
				'notion.so',
				'outlook.office.com'
			]
		}
	});
	const summary = page.locator('.sites summary');
	await summary.click();
	const field = page.getByRole('textbox');
	await expect(field).toHaveValue('current.test');
	const firstRow = page.getByRole('listitem').first();
	const entry = await field.boundingBox();
	const first = await firstRow.boundingBox();
	const second = await page.getByRole('listitem').nth(1).boundingBox();
	expect(first.y - entry.y - entry.height).toBeGreaterThanOrEqual(15);
	expect(second.y - first.y - first.height).toBeGreaterThanOrEqual(7);
	await field.fill('wikipedia.org');
	await field.press('Enter');
	await expect(summary).toBeFocused();
	await expect(summary).toHaveAccessibleDescription(
		'Remove a site to add another.'
	);
	await expect(page.locator('#count')).toHaveText('5 / 5');
	await expect(field).toHaveCount(0);
	await expect(page.getByRole('listitem')).toHaveCount(5);
	const remove = page.getByRole('button', { name: 'Remove wikipedia.org' });
	await expect(remove).toBeInViewport({ ratio: 1 });
	await audit(page);
	await remove.press('Enter');
	await expect(field).toBeFocused();
	await expect(field).toHaveValue('');
	await expect(page.locator('#count')).toHaveText('4 / 5');
	await expect(page.locator('#hint')).toHaveCount(0);
});

test('large text, narrow viewport, full list, keyboard recovery and RTL', async ({
	page
}) => {
	await page.setViewportSize({ width: 320, height: 480 });
	await load(page, {
		lang: 'ar',
		settings: {
			excludedSites: [
				'a.net',
				'b.net',
				'c.net',
				'd.net',
				'x'.repeat(62) + '.org'
			]
		}
	});
	await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
	await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
	await page.locator('.sites summary').click();
	await expect(page.getByRole('textbox')).toHaveCount(0);
	await expect(page.locator('#hint')).toBeVisible();
	await page.locator('.links summary').click();
	await page.addStyleTag({
		content:
			'html {font-size:200%} * {line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important} p {margin-bottom:2em!important}'
	});
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth)
	).toBeLessThanOrEqual(320);
	await page.locator('li button').last().press('Enter');
	await expect(page.getByRole('textbox')).toBeEditable();
	await expect(page.getByRole('textbox')).toBeFocused();
	await page.getByRole('link').last().scrollIntoViewIfNeeded();
	await expect(page.getByRole('link').last()).toBeInViewport();
});

for (const failure of ['read', 'write']) {
	test(
		'storage ' + failure + ' errors are announced without a false save',
		async ({ page }) => {
			await load(page, { failure });
			const toggle = page.getByRole('switch');
			if (failure === 'write') await toggle.click();
			else await expect(toggle).toBeDisabled();
			await expect(toggle).not.toBeChecked();
			await expect(page.locator('.storage-error')).toContainText(
				'settings'
			);
			await expect(page.getByRole('status')).toBeEmpty();
		}
	);
}

test('visible controls have 44px hit areas and the switch works in forced colors', async ({
	page
}) => {
	await page.emulateMedia({
		forcedColors: 'active',
		reducedMotion: 'reduce'
	});
	await load(page, { settings: { excludedSites: ['example.net'] } });
	await page.locator('.sites summary').click();
	await page.locator('.links summary').click();
	for (const control of await page
		.locator('.choice,.switch,#site,button,summary,a')
		.all()) {
		const rect = await control.boundingBox();
		expect(rect.width).toBeGreaterThanOrEqual(44);
		expect(rect.height).toBeGreaterThanOrEqual(44);
	}
	await page.getByRole('switch').press('Space');
	await expect(page.getByRole('switch')).toBeChecked();
	expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('#84 Chinese states use switch terminology', async ({ page }) => {
	await load(page, { lang: 'zh_CN' });
	await expect(page.locator('.switch')).toHaveText('关闭');
	await page.getByRole('switch').click();
	await expect(page.locator('.switch')).toHaveText('开启');
	await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
});

test('#106 site specificity, emphasis, actual font loading and restoration', async ({
	page
}) => {
	await load(page, {
		settings: { enabled: true },
		html: '<style>#a div #b { font-family: monospace !important }</style><main id="a"><div><p id="b">Test <strong>Strong</strong> <em>Emphasis</em></p></div></main>'
	});
	await expect(page.locator('#b')).toHaveCSS('font-family', /OpenDyslexic/);
	await expect(page.locator('strong')).toHaveCSS('font-weight', '700');
	await expect(page.locator('em')).toHaveCSS('font-style', 'italic');
	expect(
		await page.evaluate(
			async () => (await document.fonts.load('16px OpenDyslexic')).length
		)
	).toBeGreaterThan(0);
	await page.evaluate(() => browser.storage.local.set({ font: 'italic' }));
	await expect(page.locator('#b')).toHaveCSS('font-style', 'italic');
	await page.evaluate(() => browser.storage.local.set({ font: 'bold' }));
	await expect(page.locator('#b')).toHaveCSS('font-weight', '700');
	await page.evaluate(() => browser.storage.local.set({ enabled: false }));
	await expect(page.locator('#b')).toHaveCSS('font-family', 'monospace');
});

test('#91 static, dynamic and supplementary private-use glyphs, icons and math', async ({
	page
}) => {
	await load(page, {
		settings: { enabled: true },
		html: `<style>span,i,b {font-family:monospace}</style>
		<span id="pua">&#xe034;</span><i class="fa-home"></i><span class="material-symbols">undo</span>
		<span data-icon="home">x</span><span role="img">star</span><div class="katex"><b>x</b></div>
		<div aria-hidden="true"><span id="price">$12</span></div><div id="live"></div>`
	});
	for (const node of await page.locator('i,b,span:not(#price)').all())
		await expect(node).toHaveCSS('font-family', 'monospace');
	await expect(page.locator('#price')).toHaveCSS(
		'font-family',
		/OpenDyslexic/
	);
	await page
		.locator('#live')
		.evaluate((el) => (el.innerHTML = '<span>\u{100010}</span>'));
	const live = page.locator('#live span');
	await expect(live).toHaveCSS('font-family', 'monospace');
	await live.evaluate((el) => (el.firstChild.data = 'normal'));
	await expect(live).toHaveCSS('font-family', /OpenDyslexic/);
	await page.evaluate(() => browser.storage.local.set({ enabled: false }));
	await expect(page.locator('[data-opendyslexic-glyph]')).toHaveCount(0);
});

test('#100 dense inbox resizes preserve row metrics without rewriting styles or rows', async ({
	page
}) => {
	await load(page, {
		hostname: 'mail.google.com',
		settings: { enabled: true },
		html:
			'<style>.row{line-height:22px;white-space:nowrap;overflow:hidden}</style><main>' +
			'<div class="row"><span>Subject</span><span> From</span><span> Message</span></div>'.repeat(
				600
			) +
			'</main>'
	});
	await expect(page.locator('.row span').first()).toHaveCSS(
		'font-family',
		/OpenDyslexic/
	);
	await expect(page.locator('.row').first()).toHaveCSS('line-height', '22px');
	await page.evaluate(() => {
		window.changes = 0;
		new MutationObserver(
			(records) => (window.changes += records.length)
		).observe(document, {
			attributes: true,
			childList: true,
			subtree: true
		});
	});
	for (const width of [800, 1080, 1280, 1440, 800]) {
		await page.setViewportSize({ width, height: 600 });
		await page.locator('main').boundingBox();
	}
	expect(await page.evaluate(() => window.changes)).toBe(0);
});

test('#24 Google Docs never changes editor text or caret metrics', async ({
	page
}) => {
	await load(page, {
		hostname: 'docs.google.com',
		settings: { enabled: true },
		html: '<div contenteditable>Typing</div>'
	});
	await page.evaluate(() => browser.storage.local.set({ font: 'bold' }));
	await expect(page.locator('#opendyslexic-font-styles')).toHaveCount(0);
	await expect(page.locator('body')).not.toHaveClass(/opendyslexic/);
});

for (const target of ['chrome', 'edge']) {
	test(
		'installed ' + target + ' package updates open tabs and exclusions',
		async () => {
			const directory = path.join(dist, target);
			const context = await chromium.launchPersistentContext('', {
				channel: 'chromium',
				headless: true,
				args: [
					'--disable-extensions-except=' + directory,
					'--load-extension=' + directory
				]
			});
			try {
				const worker =
					context.serviceWorkers()[0] ||
					(await context.waitForEvent('serviceworker'));
				const popup = await context.newPage();
				await popup.goto(new URL('/index.html', worker.url()).href);
				// A full tab cannot expose intrinsic toolbar popup sizing regressions.
				await worker.evaluate(() => chrome.action.openPopup());
				await expect
					.poll(() =>
						popup.evaluate(() => {
							const view = chrome.extension.getViews({
								type: 'popup'
							})[0];
							return view?.innerWidth ?? 0;
						})
					)
					.toBeGreaterThanOrEqual(320);
				await popup.evaluate(() =>
					chrome.extension.getViews({ type: 'popup' })[0]?.close()
				);
				const pages = [];
				for (const host of ['mail.example.org', 'example.net']) {
					const page = await context.newPage();
					await page.route('https://' + host + '/**', (r) =>
						r.fulfill({
							contentType: 'text/html',
							body: '<p>Read me</p>'
						})
					);
					await page.goto('https://' + host + '/');
					pages.push(page);
				}
				await popup.getByRole('switch').click();
				for (const page of pages)
					await expect(page.locator('p')).toHaveCSS(
						'font-family',
						/OpenDyslexic/
					);
				await expect
					.poll(() =>
						worker.evaluate(() => chrome.action.getBadgeText({}))
					)
					.toBe('On');
				await popup.locator('.sites summary').click();
				await expect(popup.getByRole('textbox')).toHaveValue(
					'example.net'
				);
				await popup.getByRole('textbox').fill('example.org');
				await popup.getByRole('textbox').press('Enter');
				await expect(pages[0].locator('p')).not.toHaveCSS(
					'font-family',
					/OpenDyslexic/
				);
				await expect(pages[1].locator('p')).toHaveCSS(
					'font-family',
					/OpenDyslexic/
				);
				await popup.reload();
				await expect(popup.getByRole('switch')).toBeChecked();
				await popup.locator('.sites summary').click();
				await expect(popup.locator('li')).toHaveText(/example.org/);
			} finally {
				await context.close();
			}
		}
	);
}
