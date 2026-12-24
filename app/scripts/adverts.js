export default function getAdverts(i18n, browser = 'chrome') {
	const links = [
		{
			href: 'https://www.patreon.com/opendyslexic',
			text: i18n('followAbbie')
		},
		{
			href: 'https://github.com/OpenDyslexic/extension',
			text: i18n('weAreOnGithub')
		},
		{
			href: 'https://www.x.com/opendyslexic',
			text: i18n('followDyslexicToolTip')
		},

		{
			href: 'https://opendyslexic.org/',
			text: i18n('created_by')
		},
		{
			href: 'https://discord.com/invite/J6EeMvSBYg',
			text: i18n('bugs')
		},
		{
			href: 'https://www.helperbird.com',
			text: i18n('helperbird')
		},
		{
			href: 'https://www.coffeeandfun.com',
			text: i18n('followRobertJamesToolTip')
		}
	];
	if (browser === 'chrome') {
		links.push({
			href: 'https://chrome.google.com/webstore/detail/opendyslexic-for-chrome/cdnapgfjopgaggbmfgbiinmmbdcglnam/reviews',
			text: i18n('supportToolTip')
		});
	}
	return links;
}
