const { Resvg } = require('@resvg/resvg-js');
const { PNG } = require('pngjs');
const fs = require('node:fs');
const path = require('node:path');

const directory = path.resolve(__dirname, '../app/assets/images/icons');
const source = fs.readFileSync(path.join(directory, 'opendyslexic.svg'));
const sizes = [16, 24, 32, 48, 64, 128, 256, 512, 1024];

function renderIcon(width) {
	return new Resvg(source, { fitTo: { mode: 'width', value: width } })
		.render()
		.asPng();
}

// iOS applies its own corner mask. Export a square RGB image without alpha.
function renderIOSIcon() {
	const svg = source.toString().replace(/rx="[^"]+"/, 'rx="0"');
	const image = new Resvg(svg, {
		fitTo: { mode: 'width', value: 1024 }
	}).render();
	return PNG.sync.write(
		{ width: 1024, height: 1024, data: image.pixels },
		{ colorType: 2 }
	);
}

if (require.main === module) {
	for (const size of sizes) {
		fs.writeFileSync(
			path.join(directory, 'icon-' + size + '.png'),
			renderIcon(size)
		);
	}
}
module.exports = { renderIcon, renderIOSIcon, sizes };
