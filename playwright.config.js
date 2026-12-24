const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
	testDir: './tests/browser',
	workers: 3,
	use: { viewport: { width: 368, height: 600 } },
	projects: [
		{
			name: 'chromium',
			use: { browserName: 'chromium', channel: 'chromium' }
		},
		{
			name: 'firefox',
			grepInvert: /installed .* package/,
			use: { browserName: 'firefox' }
		},
		{
			name: 'webkit',
			grepInvert: /installed .* package/,
			use: { browserName: 'webkit' }
		}
	]
});
