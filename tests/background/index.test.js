import { watchSettings } from '../../app/scripts/settings';

beforeEach(() => jest.clearAllMocks());
function start() {
	jest.isolateModules(() => require('../../app/scripts/background/index'));
	return chrome.storage.onChanged.addListener.mock.calls[0][0];
}

it('initializes the badge from local storage and observes only enabled', async () => {
	chrome.storage.local.get.mockResolvedValueOnce({ enabled: true });
	const changed = start();
	await Promise.resolve();
	expect(chrome.storage.local.get).toHaveBeenCalledWith(['enabled']);
	expect(chrome.action.setBadgeText).toHaveBeenCalledWith({ text: 'on' });
	changed({ enabled: { newValue: false } }, 'sync');
	changed({ font: { newValue: 'italic' } }, 'local');
	changed({ enabled: { newValue: true } }, 'local');
	expect(chrome.action.setBadgeText).toHaveBeenCalledTimes(1);
	changed({ enabled: { newValue: false } }, 'local');
	expect(chrome.action.setBadgeText).toHaveBeenLastCalledWith({
		text: 'off'
	});
});

it('does not let a stale read undo a change while starting up', async () => {
	chrome.storage.local.get.mockResolvedValueOnce({ enabled: true });
	const changed = start();
	changed({ enabled: { newValue: undefined } }, 'local');
	await Promise.resolve();
	expect(chrome.action.setBadgeText).toHaveBeenCalledTimes(1);
	expect(chrome.action.setBadgeText).toHaveBeenCalledWith({ text: 'off' });
});

it('merges startup changes and delivers related settings in one update', async () => {
	const render = jest.fn();
	chrome.storage.local.get.mockResolvedValueOnce({
		enabled: true,
		font: 'regular'
	});
	watchSettings(['enabled', 'font'], render);
	const changed = chrome.storage.onChanged.addListener.mock.calls[0][0];
	changed({ font: { newValue: 'italic' } }, 'local');
	await Promise.resolve();
	expect(render).toHaveBeenCalledWith({ enabled: true, font: 'italic' });
	changed(
		{ font: { newValue: 'bold' }, enabled: { newValue: false } },
		'local'
	);
	expect(render).toHaveBeenCalledTimes(2);
	expect(render).toHaveBeenLastCalledWith({ enabled: false, font: 'bold' });
});

it('reports a rejected settings read', async () => {
	const report = jest.fn();
	const error = new Error('unavailable');
	chrome.storage.local.get.mockRejectedValueOnce(error);
	const render = jest.fn();
	watchSettings(['enabled'], render, report);
	await Promise.resolve();
	expect(report).toHaveBeenCalledWith(error);
	chrome.storage.onChanged.addListener.mock.calls[0][0](
		{ enabled: { newValue: true } },
		'local'
	);
	expect(render).toHaveBeenCalledWith({ enabled: true });
});
