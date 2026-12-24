<script setup>
	import { nextTick, ref, computed, onMounted } from 'vue';
	import {
		$helperbird_i18n as t,
		normaliseHost,
		getBrowser,
		isExcluded,
		EXCLUSION_KEYS,
		GOOGLE_DOCS,
		resolveExclusions,
		MAX_EXCLUDED_SITES
	} from './content/utils';
	import { extension } from './settings';
	import getAdverts from './adverts';

	const fonts = ['regular', 'bold', 'italic'];
	const links = getAdverts(t, getBrowser());
	const enabled = ref(false);
	const font = ref('regular');
	const sites = ref([]);
	const hasDocs = computed(() => sites.value.includes(GOOGLE_DOCS));
	const personalCount = computed(
		() => sites.value.filter((host) => host !== GOOGLE_DOCS).length
	);
	const full = computed(() => personalCount.value >= MAX_EXCLUDED_SITES);
	const restoreOnly = computed(() => full.value && !hasDocs.value);
	const docsParent = computed(() =>
		sites.value.find(
			(host) => host !== GOOGLE_DOCS && isExcluded(GOOGLE_DOCS, [host])
		)
	);
	const siteSummary = ref(null);
	const input = ref(null);
	const site = ref('');
	const status = ref('');
	const error = ref('');
	const invalid = ref(false);
	const ready = ref(false);

	onMounted(async () => {
		try {
			const data = await extension.storage.local.get([
				'font',
				'enabled',
				...EXCLUSION_KEYS
			]);
			enabled.value = data.enabled === true;
			if (fonts.includes(data.font)) font.value = data.font;
			const entries = resolveExclusions(data);
			// Only the popup writes the list. Page scripts use the same defaults
			// in memory until the first successful save.
			if (data.docsExclusionSeeded !== true) {
				await extension.storage.local.set({
					excludedSites: entries,
					docsExclusionSeeded: true
				});
			}
			sites.value = entries;
			ready.value = true;
		} catch {
			error.value = t('storageError');
		}
	});

	// Ask only this tab's content script, and only when the list is opened.
	// Internal pages and sites without access still allow manual entry.
	let suggested = false;
	async function suggestSite(event) {
		if (
			suggested ||
			!event.target.open ||
			!ready.value ||
			full.value ||
			site.value
		)
			return;
		suggested = true;
		try {
			const [tab] = await extension.tabs.query({
				active: true,
				currentWindow: true
			});
			const host = normaliseHost(
				await extension.tabs.sendMessage(tab.id, {
					type: 'currentHost'
				})
			);
			if (host && !site.value && !isExcluded(host, sites.value))
				site.value = host;
		} catch {
			// No matching content script in this tab.
		}
	}

	function clearFeedback() {
		status.value = error.value = '';
		invalid.value = false;
	}

	// Keep a rollback point for rapid keyboard changes. Only the latest
	// write for a given setting should be reflected in the controls.
	const pending = new Map();
	async function save(key, model, value) {
		clearFeedback();
		const previous = model.value;
		const write = extension.storage.local.set({ [key]: value });
		pending.set(key, write);
		model.value = value;
		try {
			await write;
			if (pending.get(key) !== write) return false;
			status.value = t('saved');
			return true;
		} catch {
			if (pending.get(key) === write) {
				model.value = previous;
				error.value = t('storageError');
			}
			return false;
		}
	}
	function toggle(event) {
		save('enabled', enabled, event.target.checked);
	}
	function selectFont(value) {
		save('font', font, value);
	}
	async function focusSiteControl() {
		await nextTick();
		// When the whole list is full, the entry field gives way to the limit hint.
		(input.value ?? siteSummary.value)?.focus();
	}

	async function addSite() {
		if (full.value && !restoreOnly.value) return;
		clearFeedback();
		const host = restoreOnly.value
			? GOOGLE_DOCS
			: normaliseHost(site.value);
		if (!host || sites.value.includes(host)) {
			invalid.value = true;
			error.value = t(host ? 'siteAlreadyExcluded' : 'invalidSite');
			input.value.focus();
			return;
		}
		const added = await save('excludedSites', sites, [
			...sites.value,
			host
		]);
		if (added) site.value = '';
		await focusSiteControl();
	}
	async function removeSite(host) {
		await save(
			'excludedSites',
			sites,
			sites.value.filter((s) => s !== host)
		);
		await focusSiteControl();
	}
</script>

<template>
	<main>
		<header>
			<h1 id="name">OpenDyslexic</h1>
			<label class="switch">
				<span aria-hidden="true">{{ t(enabled ? 'on' : 'off') }}</span>
				<input
					type="checkbox"
					role="switch"
					aria-labelledby="name"
					:disabled="!ready"
					:checked="enabled"
					@change="toggle"
				/>
			</label>
		</header>
		<fieldset :disabled="!ready">
			<legend>{{ t('feature_specialized_font_options') }}</legend>
			<div class="choices">
				<label
					v-for="choice in fonts"
					:key="choice"
					class="choice"
					:class="[choice, { selected: font === choice }]"
				>
					<input
						type="radio"
						name="font"
						:value="choice"
						:checked="font === choice"
						@change="selectFont(choice)"
					/>
					<span class="sample" aria-hidden="true" dir="ltr">Aa</span>
					<span>{{ t(choice) }}</span>
					<svg
						v-if="font === choice"
						class="check"
						aria-hidden="true"
						viewBox="0 0 20 20"
					>
						<circle cx="10" cy="10" r="10" fill="currentColor" />
						<path
							d="m5.5 10 3 3 6-6"
							stroke="white"
							stroke-width="2.2"
							fill="none"
							stroke-linecap="round"
							stroke-linejoin="round"
						/>
					</svg>
				</label>
			</div>
		</fieldset>
		<p role="alert" class="storage-error">{{ invalid ? '' : error }}</p>
		<p role="status" class="sr-only" aria-atomic="true">{{ status }}</p>
		<details class="sites" @toggle="suggestSite">
			<summary
				ref="siteSummary"
				:aria-describedby="full && hasDocs ? 'hint' : undefined"
			>
				<svg class="symbol" aria-hidden="true" viewBox="0 0 24 24">
					<circle cx="12" cy="12" r="9" />
					<ellipse cx="12" cy="12" rx="4" ry="9" />
					<path d="M3 12h18" />
				</svg>
				<span id="site-label">{{ t('excludedSites') }}</span>
				<span id="count" dir="ltr"
					>{{ personalCount }} / {{ MAX_EXCLUDED_SITES }}</span
				>
			</summary>
			<form @submit.prevent="addSite" novalidate>
				<p v-if="full && hasDocs" id="hint">{{
					t('excludeLimitReached')
				}}</p>
				<div v-else class="entry">
					<input
						ref="input"
						:value="restoreOnly ? GOOGLE_DOCS : site"
						:readonly="restoreOnly"
						id="site"
						type="text"
						inputmode="url"
						dir="ltr"
						autocapitalize="none"
						autocomplete="off"
						spellcheck="false"
						:disabled="!ready"
						:placeholder="t('sitePlaceholder')"
						aria-labelledby="site-label"
						:aria-invalid="invalid"
						:aria-describedby="invalid ? 'problem' : 'count'"
						@input="
							site = $event.target.value;
							clearFeedback();
						"
					/>
					<button type="submit" :disabled="!ready">{{
						t('addSite')
					}}</button>
				</div>
				<p id="problem" role="alert">{{ invalid ? error : '' }}</p>
				<ul
					v-if="sites.length"
					role="list"
					aria-labelledby="site-label"
				>
					<li v-for="host in sites" :key="host">
						<bdi dir="ltr">{{ host }}</bdi>
						<button
							type="button"
							class="remove"
							:aria-label="t('remove_site_x', host)"
							:title="t('remove_site_x', host)"
							@click="removeSite(host)"
						>
							<svg
								aria-hidden="true"
								width="20"
								height="20"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
							>
								<path d="M6 6l12 12M18 6 6 18" />
							</svg>
						</button>
					</li>
				</ul>
				<p v-if="docsParent" class="docs-parent"
					>{{ t('googleDocsLabel') }} ·
					{{ t('excludedBy', docsParent) }}</p
				>
			</form>
		</details>
		<details class="links">
			<summary>
				<svg class="symbol" viewBox="0 0 24 24" aria-hidden="true">
					<circle cx="12" cy="12" r="9" />
					<path
						d="M9.4 9a2.65 2.65 0 0 1 5.2.75c0 2.15-2.6 2.15-2.6 4M12 17v.1"
					/>
				</svg>
				<span id="links-label">{{ t('links') }}</span>
			</summary>
			<nav aria-labelledby="links-label">
				<template v-for="link in links" :key="link.href">
					<hr v-if="link.newGroup" />
					<a
						:href="link.href"
						target="_blank"
						rel="noopener noreferrer"
					>
						<span>{{ link.text }}</span>
						<svg
							aria-hidden="true"
							viewBox="0 0 20 20"
							width="18"
							height="18"
							fill="none"
							stroke="currentColor"
							stroke-width="1.8"
							stroke-linecap="round"
							stroke-linejoin="round"
						>
							<path d="M5 15 15 5M6 5h9v9" />
						</svg>
					</a>
				</template>
			</nav>
		</details>
	</main>
</template>
