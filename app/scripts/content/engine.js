import stylesheet from '@styles/core/opendyslexic.css?raw';
import { isExcluded } from '@scripts/content/utils.js';
import { protectGlyphs } from './glyphs';
import { extension, watchSettings } from '@scripts/settings';

const PREFIX = 'opendyslexic-font-';
let style;
let mode = null;
let stopProtecting;

function render({ enabled, font, excludedSites }) {
	const body = document.body;
	if (!body || !document.head) return;
	const active =
		enabled === true && !isExcluded(location.hostname, excludedSites);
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

// Docs calculates caret positions using its own font metrics (#24).
if (location.hostname.replace(/\.$/, '') !== 'docs.google.com') {
	watchSettings(['enabled', 'font', 'excludedSites'], render);
	extension.runtime.onMessage.addListener((message, sender, respond) => {
		if (message?.type === 'currentHost') respond(location.hostname);
	});
}
