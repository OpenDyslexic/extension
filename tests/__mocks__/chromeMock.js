global.chrome = {
	storage: {
		local: {
			get: jest.fn().mockResolvedValue({}),
			set: jest.fn().mockResolvedValue(undefined)
		},
		onChanged: { addListener: jest.fn() }
	},
	runtime: {
		onMessage: { addListener: jest.fn() },
		getURL: jest.fn((path) => 'chrome-extension://mock-id/' + path)
	},
	action: {
		setBadgeBackgroundColor: jest.fn(),
		setBadgeText: jest.fn(),
		setTitle: jest.fn()
	},
	i18n: {
		getMessage: jest.fn((key, substitutions) =>
			substitutions ? key + '_' + substitutions : key
		)
	}
};
