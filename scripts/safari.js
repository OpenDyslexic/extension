// Build unsigned Safari host apps. Signing and store submission stay separate.
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const root = path.resolve(__dirname, '..');
const { version } = require('../dist/safari/manifest.json');
const date = version.split('.').slice(0, 3).join('.');
const release = version.replaceAll('.', '-');
const output = path.join(root, 'build', 'safari', release);
const name = 'OpenDyslexic';
const options = { stdio: 'inherit', env: { ...process.env } };
if (!options.env.DEVELOPER_DIR && fs.existsSync('/Applications/Xcode.app')) {
	options.env.DEVELOPER_DIR = '/Applications/Xcode.app/Contents/Developer';
}

if (
	process.argv.includes('--if-available') &&
	(process.platform !== 'darwin' ||
		spawnSync('xcrun', ['--find', 'safari-web-extension-packager'], {
			env: options.env
		}).status !== 0)
) {
	console.log(
		'Safari web extension built. Native host apps require Xcode on macOS.'
	);
	process.exit(0);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'opendyslexic-xcode-'));
try {
	execFileSync(
		'xcrun',
		[
			'safari-web-extension-packager',
			path.join(root, 'dist/safari'),
			'--project-location',
			tmp,
			'--app-name',
			name,
			'--bundle-identifier',
			process.env.OPENDYSLEXIC_BUNDLE_ID ||
				'org.opendyslexic.OpenDyslexic',
			'--swift',
			'--copy-resources',
			'--no-open',
			'--no-prompt'
		],
		options
	);
	require('./safari-host').prepareHost(path.join(tmp, name, 'Shared (App)'));
	for (const [platform, sdk] of [
		['macOS', 'macosx'],
		['iOS', 'iphoneos']
	]) {
		const products = path.join(tmp, 'products', platform);
		execFileSync(
			'xcrun',
			[
				'xcodebuild',
				'-quiet',
				'-project',
				path.join(tmp, name, name + '.xcodeproj'),
				'-scheme',
				name + ' (' + platform + ')',
				'-configuration',
				'Release',
				'-sdk',
				sdk,
				'-destination',
				'generic/platform=' + platform,
				'-derivedDataPath',
				path.join(tmp, 'derived'),
				'CODE_SIGNING_ALLOWED=NO',
				'MARKETING_VERSION=' + date,
				'CURRENT_PROJECT_VERSION=' +
					(Number(version.split('.')[3] || 0) + 1),
				'CONFIGURATION_BUILD_DIR=' + products,
				'build'
			],
			options
		);
		const app = fs
			.readdirSync(products)
			.find((file) => file.endsWith('.app'));
		if (!app) throw new Error('Missing Safari host app for ' + platform);
		const file = path.join(
			output,
			'opendyslexic-safari-' + platform + '-' + release + '-unsigned.zip'
		);
		execFileSync(
			'ditto',
			[
				'-c',
				'-k',
				'--norsrc',
				'--keepParent',
				path.join(products, app),
				file
			],
			options
		);
		console.log(file);
	}
} finally {
	fs.rmSync(tmp, { recursive: true, force: true });
}
