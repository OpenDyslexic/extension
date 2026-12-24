// Private-use characters are often the only sign that a text node uses a
// custom icon font. Don't split or replace text nodes in editable content.
const PRIVATE_USE = /[\uE000-\uF8FF\u{F0000}-\u{FFFFD}\u{100000}-\u{10FFFD}]/u;
const MARK = 'data-opendyslexic-glyph';

export function protectGlyphs(root) {
	function check(element) {
		if (!element || element.matches('script, style, noscript')) return;
		const hasGlyph = Array.prototype.some.call(
			element.childNodes,
			(node) =>
				node.nodeType === Node.TEXT_NODE && PRIVATE_USE.test(node.data)
		);
		element.toggleAttribute(MARK, hasGlyph);
	}

	function scan(node) {
		if (node.nodeType === Node.TEXT_NODE) {
			if (PRIVATE_USE.test(node.data)) check(node.parentElement);
			return;
		}
		const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
		while (walker.nextNode()) {
			const text = walker.currentNode;
			if (PRIVATE_USE.test(text.data)) check(text.parentElement);
		}
	}

	scan(root);
	// Only inspect added text and previously protected parents. A resize,
	// class change or style change never triggers a page-wide scan.
	const observer = new MutationObserver((records) => {
		for (const record of records) {
			if (record.type === 'characterData') {
				const parent = record.target.parentElement;
				if (
					parent?.hasAttribute(MARK) ||
					PRIVATE_USE.test(record.target.data)
				)
					check(parent);
			} else {
				if (record.target.hasAttribute(MARK)) check(record.target);
				for (const node of record.addedNodes) scan(node);
			}
		}
	});
	observer.observe(root, {
		childList: true,
		characterData: true,
		subtree: true
	});
	return () => {
		observer.disconnect();
		root.removeAttribute(MARK);
		root.querySelectorAll('[' + MARK + ']').forEach((el) =>
			el.removeAttribute(MARK)
		);
	};
}
