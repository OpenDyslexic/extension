import { createApp } from 'vue';
import App from '@scripts/app.vue';
import { extension } from './settings';

const lang = extension.i18n.getUILanguage().replaceAll('_', '-');
document.documentElement.lang = lang;
document.documentElement.dir = /^(ar|fa|he|ur)(-|$)/i.test(lang)
	? 'rtl'
	: 'ltr';
createApp(App).mount('#app');
