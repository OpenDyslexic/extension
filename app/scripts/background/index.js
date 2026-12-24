import { watchSettings } from '@scripts/settings';
import { update } from '@scripts/content/badge';

// Each document observes storage directly. No tab enumeration or messaging.
watchSettings(['enabled'], ({ enabled }) =>
	update({ state: enabled === true })
);
