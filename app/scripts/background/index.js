import { update } from '@scripts/content/badge.js';

chrome.storage.onChanged.addListener((changes, areaName) => {
	if (areaName !== 'local') {
		return;
	}

	if (changes.enabled) {
		update({ state: changes.enabled.newValue || false });
	}
});

chrome.storage.local.get(['enabled'], (data) => {
	update({ state: data.enabled || false });
});
