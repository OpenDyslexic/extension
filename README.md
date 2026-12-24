<p align="center">
  <a href="https://opendyslexic.org" target="_blank" rel="noopener noreferrer">
    <img width="750" src="./app/assets/images/readme.png" alt="OpenDyslexic logo">
  </a>
</p>

## 🚀 Introduction

Choose **Regular**, **Bold** or **Italic** to read websites in OpenDyslexic. The toolbar switch controls all supported pages. Open **Excluded sites** to add the current hostname or enter another site. Each of your five personal entries also covers its subdomains. Settings stay in your browser and the font files are bundled locally.

<img width="368" src="./store/screenshots/en/popup.png" alt="OpenDyslexic popup with the switch off, Regular selected, and collapsed settings for excluded sites and help">

### Google Docs

The extension starts with `docs.google.com` in **Excluded sites**. This entry uses none of your five personal slots. Use its **Remove** button to let OpenDyslexic style eligible page text, such as menu labels, when the extension is on. Google Docs draws document text on a canvas. The extension cannot directly change the font in that editor.

To restore the exclusion, enter `docs.google.com` and select **Add**. If all five personal slots are full, the field is already filled in for you. A broader exclusion such as `google.com` continues to cover Docs even if you remove the Docs entry.

Your choice survives restarts and updates in the same browser profile. Clearing the extension's local settings resets the default.

## 🧩 Extensions

- [Chrome](https://chrome.google.com/webstore/detail/opendyslexic-for-chrome/cdnapgfjopgaggbmfgbiinmmbdcglnam)
- [Firefox](https://addons.mozilla.org/firefox/addon/opendyslexic-for-firefox/)
- [Edge](https://microsoftedge.microsoft.com/addons/detail/opendyslexic/)
- [Safari build instructions](#build-and-test-locally)

## 🤝 Support

OpenDyslexic for Chrome is an MIT-licensed open-source project, and its ongoing development is made possible entirely by the support of these awesome backers. If you'd like to join them, please consider:

- [Become a backer on GitHub](https://github.com/sponsors/RobertJGabriel)
- [Become a backer or sponsor on Patreon](https://patreon.com/opendyslexic).

### What's the difference between Patreon and GitHub?

Funds donated via GitHub go directly to support Robert James' full-time work on the OpenDyslexic extension.

Funds donated via Patreon will be used to compensate work and expenses for Abbie's work on the font.

Your name/logo will receive proper recognition and exposure by donating on either platform.

## 🙌 Contribution

### Build and test locally

Use Node.js 22.13 or later. Install the pinned dependencies with `npm ci`, then run `npm run build`. Each browser gets its own unpacked directory and a versioned zip. Building again keeps earlier versions.

| Browser | Build just this browser | Local testing |
| --- | --- | --- |
| Chrome | `npm run chrome` | At `chrome://extensions`, enable Developer mode and load `dist/chrome` unpacked. |
| Edge | `npm run edge` | At `edge://extensions`, enable Developer mode and load `dist/edge` unpacked. |
| Firefox | `npm run firefox` | In `about:debugging`, choose This Firefox, then Load Temporary Add-on and select `dist/firefox/manifest.json`. |
| Safari | `npm run safari` | Package `dist/safari` using [Apple's Safari web extension packager](https://developer.apple.com/documentation/safariservices/packaging-a-web-extension-for-safari). |

On a Mac with full Xcode, `npm run safari:app` compiles unsigned macOS and iOS apps. The default bundle identifier is `org.opendyslexic.OpenDyslexic`. Set `OPENDYSLEXIC_BUNDLE_ID` to override it. Distribution requires Apple signing. A local Firefox build likewise doesn't establish public availability on Mozilla Add-ons.

### Release versions

Run `npm run bump` to set all four manifests to the local date, regenerate icons and build every zip. It also builds the Safari host apps when the Xcode packager is installed. A second run on the same date increments a fourth component, for example `2026.12.24.1`. The script refuses to move backwards if the clock is behind a manifest. Use `npm run package` to rebuild without advancing the version.

Artifacts are under `build/<browser>/<version-with-dashes>/`. Only `npm run clean` removes all previous builds. The bump command leaves Git tags, commits and store submissions to the maintainer.

### Edit the icon

[opendyslexic.svg](app/assets/images/icons/opendyslexic.svg) contains a black weighted O on a solid mint background (`#5ed49d`). The two colors have a contrast ratio of 11.38:1. Change the SVG and run `npm run icons` to regenerate nine PNG sizes from 16 to 1024 pixels. The iOS host uses a square RGB version for the system icon mask.

### Store listing

The [English description](store/descriptions/en.txt) accompanies five 1280 × 800 images each for [Chrome](store/screenshots/en/chrome), [Edge](store/screenshots/en/edge) and [Firefox](store/screenshots/en/firefox). Run `npm run screenshots` after building the extensions with the Playwright browsers available.

Images 1–4 follow the original gallery with an introduction, a comparison of Regular, Bold and Italic, and separate credits for the font creator and extension maintainer. Image 5 is an optional example of excluded sites. The numbered files directly under `store/screenshots/en` mirror the first four Chrome images.

The generator runs offline and places each build’s popup over an illustrated browser frame. Chrome and Edge run in isolated Chromium profiles. The Edge profile uses an Edge user agent. Firefox runs in Playwright Firefox with simulated extension APIs. The landscape, type samples and excluded journal use local pages and each build’s content script.

The four public page backgrounds in [store/preview/pages](store/preview/pages) are shared across browsers. They were captured signed out in Chromium with the Chrome build enabled. Refresh those PNGs separately when the sites change. Use Regular on [OpenDyslexic](https://opendyslexic.org/), [Abbie’s Patreon](https://www.patreon.com/cw/opendyslexic) and [Robert’s site](https://www.robertjamesgabriel.com/), and Bold on the [Coffee & Fun article](https://www.coffeeandfun.com/blog/how-i-would-improve-chrome-web-store/).

### Regression tests

On the first popup launch after installation or upgrade, the popup saves the normalized `excludedSites` list and a one-time `docsExclusionSeeded` marker together. Until then, content scripts use the same default in memory. Existing personal sites keep their order, repeated hostnames are merged, and an earlier explicit Docs opt-out is respected. Once seeded, the list alone determines which sites are excluded, even when it is empty.

```sh
npm test -- --coverage
npm run build
npx playwright install chromium firefox webkit
npm run test:browser
npm audit
```

Jest exercises settings, startup races, exclusions, localization, icons and release versions. Playwright runs the compiled popup and page scripts in Chromium, Firefox and WebKit with simulated extension APIs. It also installs the Chrome and Edge builds in isolated Chromium profiles to test real storage, toolbar sizing, badge state and updates across tabs.

| Report | Regression check |
| --- | --- |
| [#106 Font priority](https://github.com/OpenDyslexic/extension/issues/106) | A page with a high-specificity important rule uses the bundled font, retains emphasis and restores the original family when disabled. Inline important rules may still win. |
| [#100 Gmail resizing](https://github.com/OpenDyslexic/extension/issues/100) | A synthetic inbox keeps its row heights across resizes without changes to the DOM or stylesheet. Compare real Gmail at half width and maximized when testing a release. |
| [#91 Missing icons](https://github.com/OpenDyslexic/extension/issues/91) | Static and dynamically inserted private-use glyphs keep their own fonts. Tests also cover icons, formulas and visible text beneath an aria-hidden ancestor. |
| [#84 Chinese translations](https://github.com/OpenDyslexic/extension/issues/84) | Switch labels use Simplified and Traditional Chinese terms. All locales have matching keys and placeholders. |
| [#75 Firefox availability](https://github.com/OpenDyslexic/extension/issues/75) | The manifest keeps the original add-on ID, a nonpersistent event page and a data collection declaration. Public listing status is external to the code. |
| [#24 Google Docs cursor](https://github.com/OpenDyslexic/extension/issues/24) | A simulated Docs page checks default protection, live menu styling after removal, restoration, and unchanged canvas pixels. A separate Chromium profile checks persistence across restarts and a simulated extension update. These checks do not establish the cause of the reported cursor issue. |

### Accessibility checks

The popup targets [WCAG 2.2 Level AA](https://www.w3.org/TR/WCAG22/). The browser tests include axe-core, keyboard input, visible focus, error handling, a 320-pixel viewport, enlarged and spaced text, forced colors, and right-to-left layout. Automated checks cover only part of the standard.

Before release, check the installed popup with VoiceOver and NVDA. Verify that the switch state, selected font and expanded sections are announced. Change styles with arrow keys, add the current site with Enter, try a duplicate, and remove an entry. Check that errors and saves are announced and focus returns to the site field. Check the site list, links and Safari setup screen at high zoom with a keyboard and touch input.

## 🌍 Translations

The extension has 59 source translation catalogs, including Simplified and Traditional Chinese. English is the source of truth and every other locale is a translation of it.

See **[TRANSLATING.md](./TRANSLATING.md)** for the file format and a ready-made prompt you can paste into an LLM to translate a new locale.

## ❓ Questions

For questions and support, please visit the GitHub issues tab.

## ⭐ Sponsors

## 📜 License

MIT Copyright (c) 2013-present
