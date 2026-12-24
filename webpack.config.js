const path = require('path');
const CopyPlugin = require('copy-webpack-plugin');
const ZipPlugin = require('zip-webpack-plugin');
const { VueLoaderPlugin } = require('vue-loader');

const browser = process.env.browser || 'chrome';
const manifestLocation = browser + '-manifest.json';
const output = path.resolve(__dirname, 'dist', browser);
const manifest = require(`./config/${manifestLocation}`);
const versionNumber = manifest.version.split('.').join('-');

module.exports = {
	mode: 'production',
	node: { global: false },
	output: { path: output, clean: true },
	context: path.resolve(__dirname, 'app'),
	entry: {
		'background': {
			import: './scripts/background/index.js',
			filename: 'scripts/background.js'
		},
		'scripts/engine': './scripts/content/engine.js',

		'scripts/popup': './scripts/popup.js'
	},

	module: {
		rules: [
			{
				test: /\.vue$/,
				loader: 'vue-loader',
				options: {
					esModule: true
				}
			},
			{
				// `import x from './foo.css?raw'` yields the stylesheet as a
				// string, for the content script to inject into the page.
				test: /\.css$/,
				resourceQuery: /raw/,
				type: 'asset/source'
			}
		]
	},
	plugins: [
		new VueLoaderPlugin(),
		new CopyPlugin({
			patterns: [
				{
					from: path.resolve(__dirname, 'config', manifestLocation),
					to: 'manifest.json'
				},
				{ from: 'assets/fonts', to: 'assets/fonts' },
				{ from: 'assets/styles/app.css', to: 'assets/css/app.css' },
				{
					from: 'assets/images/icons/*.png',
					to: 'assets/images/icons/[name][ext]'
				},
				{
					from: '_locales',
					to: ({ absoluteFilename }) => {
						const locale = path.basename(
							path.dirname(absoluteFilename)
						);
						return (
							'_locales/' +
							locale.replace('-', '_') +
							'/messages.json'
						);
					}
				},
				{
					from: '_locales/zh/messages.json',
					to: '_locales/zh_CN/messages.json'
				},
				{
					from: '_locales/pt/messages.json',
					to: '_locales/pt_BR/messages.json'
				},
				{ from: 'index.html', to: 'index.html' }
			]
		}),

		new ZipPlugin({
			path: `../../build/${browser}/${versionNumber}/`,
			filename: `opendyslexic-${browser}-${versionNumber}.zip`,
			include: [
				/\.js$/,
				/\.json$/,
				/\.css$/,
				/\.html$/,
				/\.otf$/,
				/\.png$/,
				/\.jpg$/,
				/\.jpeg$/,
				/\.gif$/
			]
		})
	],

	// The packaged .zip is the release artefact, not something a browser loads,
	// so exclude it from webpack's asset-size hints. Real bundles are still checked.
	performance: {
		assetFilter: (filename) => !filename.endsWith('.zip')
	},

	resolve: {
		extensions: ['.js', '.vue', '.json'],
		alias: {
			'@': path.resolve(__dirname, 'app'),
			'@assets': path.resolve(__dirname, 'app/assets'),
			'@styles': path.resolve(__dirname, 'app/assets/styles'),
			'@scripts': path.resolve(__dirname, 'app/scripts')
		}
	}
};
