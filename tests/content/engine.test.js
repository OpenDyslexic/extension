const FONT_ID = 'opendyslexic-font-styles';
const BODY_CLASS_PREFIX = 'opendyslexic-font-';

let storageChangeListener;
let storageCallback;

beforeEach(() => {
	document.head.innerHTML = '';
	document.body.className = '';
	jest.clearAllMocks();

	chrome.storage.onChanged.addListener.mockImplementation((listener) => {
		storageChangeListener = listener;
	});

	chrome.storage.local.get.mockImplementation((keys, callback) => {
		if (callback) callback({ enabled: false, font: 'regular' });
		return Promise.resolve({ enabled: false, font: 'regular' });
	});

	jest.isolateModules(() => {
		require('../../app/scripts/content/engine');
	});
});

describe('engine initialization', () => {
	it('loads initial settings from storage', () => {
		expect(chrome.storage.local.get).toHaveBeenCalledWith(
			['enabled', 'font', 'excludedSites'],
			expect.any(Function)
		);
	});

	it('registers a storage change listener', () => {
		expect(chrome.storage.onChanged.addListener).toHaveBeenCalled();
	});
});

describe('font application via messages', () => {
	it('applies font when receiving openDyslexicIsOn message with enabled true', () => {
		storageChangeListener(
			{ enabled: { newValue: true }, font: { newValue: 'regular' } },
			'local'
		);

		expect(document.getElementById(FONT_ID)).not.toBeNull();
		expect(
			document.body.classList.contains(`${BODY_CLASS_PREFIX}regular`)
		).toBe(true);
	});

	it('applies bold font class when font is bold', () => {
		storageChangeListener(
			{ enabled: { newValue: true }, font: { newValue: 'bold' } },
			'local'
		);

		expect(
			document.body.classList.contains(`${BODY_CLASS_PREFIX}bold`)
		).toBe(true);
	});

	it('applies italic font class when font is italic', () => {
		storageChangeListener(
			{ enabled: { newValue: true }, font: { newValue: 'italic' } },
			'local'
		);

		expect(
			document.body.classList.contains(`${BODY_CLASS_PREFIX}italic`)
		).toBe(true);
	});

	it('removes font when receiving message with enabled false', () => {
		storageChangeListener(
			{ enabled: { newValue: true }, font: { newValue: 'regular' } },
			'local'
		);

		expect(document.getElementById(FONT_ID)).not.toBeNull();

		storageChangeListener(
			{ enabled: { newValue: false }, font: { newValue: 'regular' } },
			'local'
		);

		expect(document.getElementById(FONT_ID)).toBeNull();
		expect(
			document.body.classList.contains(`${BODY_CLASS_PREFIX}regular`)
		).toBe(false);
	});

	it('removes old body classes before adding new one', () => {
		storageChangeListener(
			{ enabled: { newValue: true }, font: { newValue: 'regular' } },
			'local'
		);

		expect(
			document.body.classList.contains(`${BODY_CLASS_PREFIX}regular`)
		).toBe(true);

		storageChangeListener(
			{ enabled: { newValue: true }, font: { newValue: 'bold' } },
			'local'
		);

		expect(
			document.body.classList.contains(`${BODY_CLASS_PREFIX}regular`)
		).toBe(false);
		expect(
			document.body.classList.contains(`${BODY_CLASS_PREFIX}bold`)
		).toBe(true);
	});

	it('defaults to regular when no font specified', () => {
		storageChangeListener({ enabled: { newValue: true } }, 'local');

		expect(
			document.body.classList.contains(`${BODY_CLASS_PREFIX}regular`)
		).toBe(true);
	});

	it('ignores changes outside the local storage area', () => {
		storageChangeListener({ enabled: { newValue: true } }, 'sync');

		expect(document.getElementById(FONT_ID)).toBeNull();
	});
});

describe('style tag management', () => {
	it('creates style tag with correct ID', () => {
		storageChangeListener(
			{ enabled: { newValue: true }, font: { newValue: 'regular' } },
			'local'
		);

		const styleTag = document.getElementById(FONT_ID);
		expect(styleTag).not.toBeNull();
		expect(styleTag.tagName).toBe('STYLE');
	});

	it('reuses existing style tag on reapply', () => {
		storageChangeListener(
			{ enabled: { newValue: true }, font: { newValue: 'regular' } },
			'local'
		);
		storageChangeListener(
			{ enabled: { newValue: true }, font: { newValue: 'bold' } },
			'local'
		);

		const styleTags = document.querySelectorAll(`#${FONT_ID}`);
		expect(styleTags.length).toBe(1);
	});

	it('removes style tag on disable', () => {
		storageChangeListener(
			{ enabled: { newValue: true }, font: { newValue: 'regular' } },
			'local'
		);
		storageChangeListener(
			{ enabled: { newValue: false }, font: { newValue: 'regular' } },
			'local'
		);

		expect(document.getElementById(FONT_ID)).toBeNull();
	});
});

describe('excluded sites', () => {
	// jsdom serves these tests from http://localhost
	it('does not apply the font on an excluded host', () => {
		storageChangeListener(
			{
				excludedSites: { newValue: ['localhost'] },
				enabled: { newValue: true },
				font: { newValue: 'regular' }
			},
			'local'
		);

		expect(document.getElementById(FONT_ID)).toBeNull();
		expect(document.body.className).toBe('');
	});

	describe('inside nested frames', () => {
		const setAncestors = (origins) =>
			Object.defineProperty(window.location, 'ancestorOrigins', {
				value: origins,
				configurable: true
			});
		afterEach(() => delete window.location.ancestorOrigins);

		const enableWith = (excludedSites) =>
			storageChangeListener(
				{
					enabled: { newValue: true },
					font: { newValue: 'regular' },
					excludedSites: { newValue: excludedSites }
				},
				'local'
			);

		it('is excluded when any ancestor origin is excluded', () => {
			setAncestors([
				'https://ads.other.com',
				'https://blocked.example.com'
			]);
			enableWith(['example.com']);
			expect(document.getElementById(FONT_ID)).toBeNull();
		});

		it('is not excluded when no ancestor matches', () => {
			setAncestors(['https://ads.other.com']);
			enableWith(['example.com']);
			expect(document.getElementById(FONT_ID)).not.toBeNull();
		});
	});

	it('applies the font when the host is not excluded', () => {
		storageChangeListener(
			{
				excludedSites: { newValue: ['example.com'] },
				enabled: { newValue: true },
				font: { newValue: 'regular' }
			},
			'local'
		);

		expect(document.getElementById(FONT_ID)).not.toBeNull();
		expect(document.body.className).toBe(`${BODY_CLASS_PREFIX}regular`);
	});

	it('removes an already applied font once the host is excluded', () => {
		storageChangeListener(
			{ enabled: { newValue: true }, font: { newValue: 'bold' } },
			'local'
		);
		expect(document.getElementById(FONT_ID)).not.toBeNull();

		storageChangeListener(
			{
				excludedSites: { newValue: ['localhost'] },
				enabled: { newValue: true },
				font: { newValue: 'bold' }
			},
			'local'
		);

		expect(document.getElementById(FONT_ID)).toBeNull();
	});

	it('reapplies the font once the host is removed from the list', () => {
		storageChangeListener(
			{
				excludedSites: { newValue: ['localhost'] },
				enabled: { newValue: true },
				font: { newValue: 'regular' }
			},
			'local'
		);
		expect(document.getElementById(FONT_ID)).toBeNull();

		storageChangeListener(
			{
				excludedSites: { newValue: [] },
				enabled: { newValue: true },
				font: { newValue: 'regular' }
			},
			'local'
		);

		expect(document.getElementById(FONT_ID)).not.toBeNull();
	});

	it('keeps the exclusion in effect for later font changes', () => {
		storageChangeListener(
			{
				excludedSites: { newValue: ['localhost'] },
				enabled: { newValue: true },
				font: { newValue: 'regular' }
			},
			'local'
		);

		storageChangeListener(
			{ enabled: { newValue: true }, font: { newValue: 'italic' } },
			'local'
		);

		expect(document.getElementById(FONT_ID)).toBeNull();
	});
});
