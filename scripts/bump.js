const fs = require('node:fs');
const path = require('node:path');

function nextVersion(versions, now = new Date()) {
	const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()];
	let revision = 0;
	for (const version of versions) {
		const parts = version.split('.').map(Number);
		const difference = date.map((part, i) => part - parts[i]).find(Boolean);
		if (difference < 0)
			throw new Error(
				`Refusing to downgrade ${version}. Check the system date.`
			);
		if (!difference) revision = Math.max(revision, (parts[3] || 0) + 1);
	}
	if (revision > 65535) throw new Error('Daily revision limit reached');
	return [...date, ...(revision ? [revision] : [])].join('.');
}

function bump(directory, now) {
	const manifests = ['chrome', 'edge', 'firefox', 'safari'].map((browser) => {
		const file = path.join(directory, browser + '-manifest.json');
		const source = fs.readFileSync(file, 'utf8');
		return { file, source, version: JSON.parse(source).version };
	});
	const version = nextVersion(
		manifests.map((m) => m.version),
		now
	);
	for (const manifest of manifests) {
		fs.writeFileSync(
			manifest.file,
			manifest.source.replace(
				/("version"\s*:\s*)"[^"]+"/,
				`$1"${version}"`
			)
		);
	}
	return version;
}

if (require.main === module) {
	console.log(
		'Building OpenDyslexic',
		bump(path.resolve(__dirname, '../config'))
	);
}
module.exports = { bump, nextVersion };
