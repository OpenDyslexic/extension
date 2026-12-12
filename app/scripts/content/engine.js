import opendyslexic from '@styles/core/opendyslexic.css?raw';
import { isExcluded } from '@scripts/content/utils.js';

let enabled = false;
let currentFont = 'regular';
let excludedSites = [];

const FONT_ID = 'opendyslexic-font-styles';
const BODY_CLASS_PREFIX = 'opendyslexic-font-';

function injectCssInline(id, cssString) {
	let styleTag = document.getElementById(id);
	if (!styleTag) {
		styleTag = document.createElement('style');
		styleTag.id = id;
		document.head.appendChild(styleTag);
	}
	styleTag.textContent = cssString;
}

function removeStyleTag(id) {
	const elem = document.getElementById(id);
	if (elem) {
		elem.remove();
	}
}

function removeBodyClasses() {
	Array.from(document.body.classList)
		.filter((className) => className.startsWith(BODY_CLASS_PREFIX))
		.forEach((className) => document.body.classList.remove(className));
}

function applyFont(fontName) {
	removeStyleTag(FONT_ID);

	const protocol = chrome.runtime.getURL('');
	const cssString = opendyslexic
		.toString()
		.replace(/{{\$browser_extension_protocol}}/g, protocol);

	injectCssInline(FONT_ID, cssString);
	removeBodyClasses();

	const className = BODY_CLASS_PREFIX + fontName.toLowerCase();
	document.body.classList.add(className);
}

function removeFont() {
	removeStyleTag(FONT_ID);
	removeBodyClasses();
}

// An exclusion cascades: a frame is excluded when it, or any ancestor frame, matches.
function getFrameHosts() {
	// window.origin is inherited by about:blank and srcdoc frames, unlike location.hostname.
	// ancestorOrigins is Chrome and Edge only; Firefox cannot see cross-origin ancestors.
	return [window.origin, ...(window.location.ancestorOrigins ?? [])];
}

function isFrameExcluded() {
	return getFrameHosts().some((host) => isExcluded(host, excludedSites));
}

function updateFontMode(mode, font) {
	enabled = mode;
	currentFont = font || 'regular';

	if (enabled && !isFrameExcluded()) {
		applyFont(currentFont);
	} else {
		removeFont();
	}
}

chrome.storage.local.get(['enabled', 'font', 'excludedSites'], (data) => {
	excludedSites = data.excludedSites || [];
	updateFontMode(data.enabled || false, data.font || 'regular');
});

// Every frame (including iframes) follows settings changes straight from storage.
chrome.storage.onChanged.addListener((changes, areaName) => {
	if (areaName !== 'local') {
		return;
	}

	if (changes.excludedSites) {
		excludedSites = changes.excludedSites.newValue || [];
	}

	if (changes.enabled || changes.font || changes.excludedSites) {
		updateFontMode(
			changes.enabled ? changes.enabled.newValue : enabled,
			changes.font ? changes.font.newValue : currentFont
		);
	}
});
