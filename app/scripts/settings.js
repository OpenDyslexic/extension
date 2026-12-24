// Firefox and Safari expose the promise-based browser namespace. Chromium
// supports promises on chrome.storage.local in Manifest V3.
export const extension = globalThis.browser ?? globalThis.chrome;

// Listen before reading so an in-flight initial read cannot undo a user action.
export function watchSettings(keys, render, onError = console.error) {
	const state = {};
	let ready = false;

	function changed(changes, area) {
		if (area !== 'local') return;
		let dirty = false;
		for (const key of keys) {
			if (!Object.hasOwn(changes, key)) continue;
			const value = changes[key].newValue;
			if (!ready || state[key] !== value) {
				state[key] = value;
				dirty = true;
			}
		}
		if (ready && dirty) render({ ...state });
	}

	extension.storage.onChanged.addListener(changed);
	extension.storage.local.get(keys).then(
		(initial) => {
			for (const key of keys) {
				if (!Object.hasOwn(state, key)) state[key] = initial[key];
			}
			ready = true;
			render({ ...state });
		},
		(error) => {
			// A later successful write can still restore functionality.
			ready = true;
			onError(error);
			if (Object.keys(state).length) render({ ...state });
		}
	);
}
