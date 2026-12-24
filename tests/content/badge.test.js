import { update } from '../../app/scripts/content/badge';

beforeEach(() => jest.clearAllMocks());

it.each([
	[true, 'on', '#006143'],
	[false, 'off', '#5b3340']
])(
	'pairs state %s with text and a toolbar title',
	async (state, text, color) => {
		await update({ state });
		expect(chrome.action.setBadgeBackgroundColor).toHaveBeenCalledWith({
			color
		});
		expect(chrome.action.setBadgeText).toHaveBeenCalledWith({ text });
		expect(chrome.action.setTitle).toHaveBeenCalledWith({
			title: 'OpenDyslexic · ' + text
		});
	}
);

it('keeps a long translated label in the title', async () => {
	chrome.i18n.getMessage.mockReturnValueOnce('Activado');
	await update({ state: true });
	expect(chrome.action.setBadgeText).toHaveBeenCalledWith({ text: '✓' });
	expect(chrome.action.setTitle).toHaveBeenCalledWith({
		title: 'OpenDyslexic · Activado'
	});
});

it('works with a browser namespace even without badge support', async () => {
	global.browser = { action: { setTitle: jest.fn() }, i18n: chrome.i18n };
	try {
		let badge;
		jest.isolateModules(() => {
			badge = require('../../app/scripts/content/badge');
		});
		await badge.update({ state: false });
		expect(browser.action.setTitle).toHaveBeenCalledWith({
			title: 'OpenDyslexic · off'
		});
	} finally {
		delete global.browser;
	}
});

it('reports rejected badge calls without throwing', async () => {
	const error = new Error('unsupported');
	const log = jest.spyOn(console, 'error').mockImplementation(() => {});
	chrome.action.setBadgeText.mockRejectedValueOnce(error);
	await update({ state: true });
	expect(log).toHaveBeenCalledWith(expect.any(String), error);
	log.mockRestore();
});
