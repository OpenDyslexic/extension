import stylesheet from '@styles/core/opendyslexic.css?raw';
import {
	EXCLUSION_KEYS,
	isExcluded,
	resolveExclusions
} from '@scripts/content/utils.js';
import { protectGlyphs } from './glyphs';
import { extension, watchSettings } from '@scripts/settings';

const PREFIX = 'opendyslexic-font-';
let style;
let mode = null;
let stopProtecting;

function render(settings) {
	const { enabled, font } = settings;
	const body = document.body;
	if (!body || !document.head) return;
	const active =
		enabled === true &&
		!isExcluded(location.hostname, resolveExclusions(settings));
	const next = active
		? ['bold', 'italic'].includes(font)
			? font
			: 'regular'
		: null;
	if (mode === next) return;

	if (mode) body.classList.remove(PREFIX + mode);
	mode = next;
	if (!mode) {
		style?.remove();
		stopProtecting?.();
		style = stopProtecting = null;
		return;
	}

	if (!style) {
		stopProtecting = protectGlyphs(body);
		style = document.createElement('style');
		style.id = 'opendyslexic-font-styles';
		document.head.appendChild(style);
	}
	// Leave the original text emphasis intact in regular mode.
	const override =
		mode === 'bold'
			? 'font-weight: 700 !important;'
			: mode === 'italic'
				? 'font-style: italic !important;'
				: '';
	style.textContent = stylesheet
		.replaceAll(
			'{{$browser_extension_protocol}}',
			extension.runtime.getURL('')
		)
		.replace('/* FONT_MODE */', override);
	body.classList.add(PREFIX + mode);
}

// Excluded pages still observe list edits so they can react without a reload.
watchSettings(['enabled', 'font', ...EXCLUSION_KEYS], render);
extension.runtime.onMessage.addListener((message, sender, respond) => {
	if (message?.type === 'currentHost') respond(location.hostname);
});
