import { extension } from '@scripts/settings';

export async function update({ state }) {
	const action = extension.action;
	// Some Safari versions expose only a subset of the badge APIs.
	const key = state ? 'on' : 'off';
	const label = extension.i18n.getMessage(key) || key;
	try {
		await Promise.all([
			action?.setBadgeBackgroundColor?.({
				color: state ? '#006143' : '#5b3340'
			}),
			action?.setBadgeText?.({
				text: label.length <= 4 ? label : state ? '✓' : '−'
			}),
			action?.setTitle?.({ title: 'OpenDyslexic · ' + label })
		]);
	} catch (error) {
		console.error('Could not update the toolbar badge', error);
	}
}
