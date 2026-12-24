const fs = require('node:fs');
const path = require('node:path');
const { renderIOSIcon } = require('./icons');

// The generated host is a separate web view from the toolbar popup. Keep
// Apple's platform-specific messages and its bridge to Safari Settings.
function prepareHost(directory) {
	const resources = path.join(directory, 'Resources');
	const html = path.join(resources, 'Base.lproj', 'Main.html');
	const controller = path.join(directory, 'ViewController.swift');
	const icons = path.join(directory, 'Assets.xcassets', 'AppIcon.appiconset');

	fs.writeFileSync(
		html,
		fs
			.readFileSync(html, 'utf8')
			.replace('<html>', '<html lang="en">')
			.replace('<head>', '<head>\n<title>OpenDyslexic</title>')
			.replace(/,\s*user-scalable=no/g, '')
			.replace('<body>', '<body><main>')
			.replace('</body>', '</main></body>')
			.replace('alt="OpenDyslexic Icon"', 'alt=""')
			.replace(
				'height="128" alt=""',
				'height="128" alt=""><h1>OpenDyslexic</h1>'
			)
	);
	fs.writeFileSync(
		controller,
		fs
			.readFileSync(controller, 'utf8')
			.replace(
				'scrollView.isScrollEnabled = false',
				'scrollView.isScrollEnabled = true'
			)
	);
	fs.appendFileSync(
		path.join(resources, 'Style.css'),
		`
		html,body {height:auto; margin:0}
		body {min-height:100vh; line-height:1.5; overflow-wrap:anywhere}
		main {max-width:32rem; padding:1.25rem}
		h1 {font-size:1.4em}
		button {min-height:44px; max-width:100%; padding:0.6em; white-space:normal}
		button:focus-visible {outline:3px solid currentColor; outline-offset:4px}
	`
	);
	const { images } = JSON.parse(
		fs.readFileSync(path.join(icons, 'Contents.json'))
	);
	const ios = images.find(
		(image) => image.platform === 'ios' && image.size === '1024x1024'
	);
	if (ios?.filename)
		fs.writeFileSync(path.join(icons, ios.filename), renderIOSIcon());
}
module.exports = { prepareHost };
