// Compose store images offline from the compiled extension, local examples
// and saved, signed-out page captures. See the Store listing in README.md.
const { chromium, firefox } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const preview = path.join(root, 'store/preview');
const output = path.join(root, 'store/screenshots/en');
const slides = [
	{
		id: 'project',
		lines: ['The official', 'OpenDyslexic extension'],
		tab: 'OpenDyslexic',
		url: 'opendyslexic.org'
	},
	{
		id: 'styles',
		lines: ['OpenDyslexic', 'Regular', 'Bold', 'Italic'],
		tab: 'Coffee & Fun',
		url: 'coffeeandfun.com/blog/how-i-would-improve-chrome-web-store/'
	},
	{
		id: 'creator',
		lines: ['Font created by', 'Abbie Gonzalez'],
		tab: 'Abbie Gonzalez | Patreon',
		url: 'patreon.com/cw/opendyslexic'
	},
	{
		id: 'maintainer',
		lines: ['Maintained by', 'Robert James Gabriel'],
		tab: 'Robert James Gabriel',
		url: 'robertjamesgabriel.com'
	},
	{
		id: 'sites',
		lines: ['Keep a site’s', 'original fonts'],
		tab: 'The Weekend Journal',
		url: 'example.org'
	}
];
const browsers = { chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox' };
const dataURL = (bytes) => 'data:image/png;base64,' + bytes.toString('base64');

async function capture(target) {
	const build = path.join(root, 'dist', target);
	const isFirefox = target === 'firefox';
	const browserName = browsers[target];
	const settings = {
		enabled: true,
		docsExclusionSeeded: true,
		excludedSites: ['docs.google.com']
	};
	const options = {
		viewport: { width: 1140, height: 540 },
		deviceScaleFactor: 2,
		locale: 'en-US'
	};
	// Exercise the Edge build's browser detection in Chromium.
	if (target === 'edge')
		options.userAgent =
			'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0';
	const browser = isFirefox ? await firefox.launch() : null;
	const context = isFirefox
		? await browser.newContext(options)
		: await chromium.launchPersistentContext('', {
				...options,
				channel: 'chromium',
				args: [
					'--disable-extensions-except=' + build,
					'--load-extension=' + build
				]
			});
	try {
		const worker = isFirefox
			? null
			: context.serviceWorkers()[0] ||
				(await context.waitForEvent('serviceworker'));
		const popupURL = isFirefox
			? 'https://popup.example/index.html'
			: new URL('/index.html', worker.url()).href;
		const fixtures = {
			'/': path.join(preview, 'article.html'),
			'/mountains.svg': path.join(preview, 'mountains.svg')
		};
		await context.route('https://**/*', (route) => {
			const url = new URL(route.request().url());
			if (
				!['popup.example', 'example.org', 'example.net'].includes(
					url.hostname
				)
			)
				return route.abort();
			const file =
				fixtures[url.pathname] || path.join(build, url.pathname);
			return fs.existsSync(file)
				? route.fulfill({ path: file })
				: route.abort();
		});
		const popup = await context.newPage();
		const web = await context.newPage();
		const frame = await context.newPage();
		// Firefox's isolated page context needs the same WebExtension API
		// fixture as our browser tests. Its UI, script and CSS come from dist.
		if (isFirefox) {
			const messages = JSON.parse(
				fs.readFileSync(path.join(build, '_locales/en/messages.json'))
			);
			for (const page of [popup, web])
				await page.addInitScript(
					({ messages }) => {
						window.browser = {
							i18n: {
								getUILanguage: () => 'en',
								getMessage: (key, arg) =>
									messages[key].message.replace(
										/\$\w+\$/g,
										arg
									)
							},
							runtime: {
								getURL: () => location.origin + '/',
								onMessage: { addListener() {} }
							},
							storage: {
								local: {
									get: async () =>
										JSON.parse(
											sessionStorage.getItem(
												'settings'
											) || '{}'
										)
								},
								onChanged: { addListener() {} }
							},
							tabs: {
								query: async () => [{ id: 1 }],
								sendMessage: async () => ''
							}
						};
					},
					{ messages }
				);
		}
		await popup.setViewportSize({ width: 368, height: 900 });
		await frame.setViewportSize({ width: 1280, height: 800 });
		await frame.setContent(
			fs.readFileSync(path.join(preview, 'frame.html'), 'utf8')
		);
		const mark = dataURL(
			fs.readFileSync(
				path.join(build, 'assets/images/icons/icon-128.png')
			)
		);
		const save = (file, bytes) => {
			const pathname = path.join(output, file);
			fs.mkdirSync(path.dirname(pathname), { recursive: true });
			fs.writeFileSync(pathname, bytes);
		};
		async function showPopup(state, openSites = false) {
			if (worker)
				await worker.evaluate(
					(s) => chrome.storage.local.set(s),
					state
				);
			else {
				await popup.goto(popupURL);
				await popup.evaluate(
					(s) =>
						sessionStorage.setItem('settings', JSON.stringify(s)),
					state
				);
			}
			await popup.goto(popupURL);
			await popup.waitForSelector('.switch input:enabled');
			if (openSites) await popup.locator('.sites summary').click();
			await popup.mouse.move(0, 0);
			await popup.evaluate(() => document.fonts.ready);
			assert.equal(
				await popup.locator('input[role=switch]').isChecked(),
				state.enabled
			);
			assert.equal(
				await popup.locator('.links a').count(),
				target === 'chrome' ? 8 : 7
			);
			assert.equal(
				await popup.locator('.choice.selected span').last().innerText(),
				state.font[0].toUpperCase() + state.font.slice(1)
			);
			return popup.locator('main').screenshot({ animations: 'disabled' });
		}
		// Use the same three font files as the popup, including the real
		// italic and bold faces for the style labels.
		for (const face of ['regular', 'bold', 'italic']) {
			const file = path.join(
				build,
				'assets/fonts/opendyslexic',
				face + '.otf'
			);
			const font = fs.readFileSync(file).toString('base64');
			await frame.evaluate(
				async ({ face, font }) => {
					const typeface = new FontFace(
						'OpenDyslexic',
						'url(data:font/otf;base64,' + font + ')',
						{
							weight: face === 'bold' ? '700' : '400',
							style: face === 'italic' ? 'italic' : 'normal'
						}
					);
					document.fonts.add(await typeface.load());
				},
				{ face, font }
			);
		}
		async function example(id, font, tab, viewport) {
			const excluded = id === 'news';
			const url = excluded ? 'example.org' : 'example.net';
			const state = {
				...settings,
				font,
				excludedSites: excluded
					? ['docs.google.com', url]
					: settings.excludedSites
			};
			if (worker)
				await worker.evaluate(
					(s) => chrome.storage.local.set(s),
					state
				);
			await web.setViewportSize(viewport);
			await web.goto('about:blank');
			await web.goto('https://' + url + '/#' + id);
			if (isFirefox) {
				await web.evaluate(
					(s) =>
						sessionStorage.setItem('settings', JSON.stringify(s)),
					state
				);
				await web.addScriptTag({ url: '/scripts/engine.js' });
			}
			if (!excluded)
				await web.waitForSelector('body.opendyslexic-font-' + font);
			await web.evaluate(() => document.fonts.ready);
			const family = await web
				.locator('section:target h2')
				.evaluate((el) => getComputedStyle(el).fontFamily);
			assert.equal(family.includes('OpenDyslexic'), !excluded);
			return { tab, url, image: dataURL(await web.screenshot()) };
		}
		const portrait = { width: 680, height: 718 };
		const backdrops = [
			await example('lake', 'regular', 'Field Notes', portrait),
			await example('type', 'italic', 'Type Studies', portrait)
		];
		for (const [index, { id, lines, tab, url }] of slides.entries()) {
			const sites = id === 'sites';
			const state = {
				...settings,
				font: id === 'styles' ? 'bold' : 'regular',
				excludedSites: sites
					? ['docs.google.com', url]
					: settings.excludedSites
			};
			const popupImage = await showPopup(state, sites);
			const pages = id === 'styles' ? [...backdrops] : [];
			pages.push(
				sites
					? await example('news', state.font, tab, {
							width: 1000,
							height: 470
						})
					: {
							tab,
							url,
							image: dataURL(
								fs.readFileSync(
									path.join(preview, 'pages', id + '.png')
								)
							)
						}
			);
			await frame.evaluate(
				async ({ target, id, lines, mark, pages, popupImage }) => {
					document.body.className = target + ' ' + id;
					const heading = document.querySelector('h1');
					heading.replaceChildren();
					for (const line of lines) {
						const span = document.createElement('span');
						span.textContent = line;
						heading.append(span);
					}
					const main = document.querySelector('main');
					main.replaceChildren();
					for (const { tab, url, image } of pages) {
						const card = document
							.querySelector('template')
							.content.cloneNode(true);
						card.querySelector('.tab span').textContent = tab;
						card.querySelector('.address span').textContent = url;
						card.querySelector('.pin img').src = mark;
						card.querySelector('.web').src = image;
						main.append(card);
					}
					const popup = new Image();
					popup.id = 'popup';
					popup.src = popupImage;
					(id === 'styles' ? main.lastElementChild : main).append(
						popup
					);
					await Promise.all(
						[...document.images].map((img) => img.decode())
					);
					await document.fonts.ready;
				},
				{
					target,
					id,
					lines,
					mark,
					pages,
					popupImage: dataURL(popupImage)
				}
			);
			const bounds = await frame
				.locator('h1 span,#popup,.browser:last-of-type')
				.evaluateAll((els) =>
					els.map((el) => {
						const { left, top, right, bottom } =
							el.getBoundingClientRect();
						return { left, top, right, bottom };
					})
				);
			for (const { left, top, right, bottom } of bounds) {
				assert.ok(
					left >= 0 && top >= 0 && right <= 1280 && bottom <= 800,
					id +
						' should fit in the frame ' +
						JSON.stringify({ left, top, right, bottom })
				);
			}
			const shot = await frame.screenshot({ scale: 'css' });
			assert.equal(shot.readUInt32BE(16), 1280);
			assert.equal(shot.readUInt32BE(20), 800);
			save(target + '/' + (index + 1) + '.png', shot);
			// Preserve links to the original four Chrome images.
			if (target === 'chrome' && index < 4)
				save(index + 1 + '.png', shot);
			console.log(browserName, tab);
		}
		if (target === 'chrome') {
			save(
				'popup.png',
				await showPopup({
					...settings,
					enabled: false,
					font: 'regular'
				})
			);
			const sites = [
				'docs.google.com',
				'github.com',
				'example.org',
				'example.net',
				'example.com',
				'example.edu'
			];
			for (const [count, suffix] of [
				[0, ''],
				[3, '-three'],
				[5, '-full']
			]) {
				save(
					'excluded-sites' + suffix + '.png',
					await showPopup(
						{
							...settings,
							font: 'regular',
							excludedSites: sites.slice(0, count + 1)
						},
						true
					)
				);
			}
		}
	} finally {
		await context.close();
		await browser?.close();
	}
}

(async () => {
	for (const target of Object.keys(browsers)) await capture(target);
})().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
