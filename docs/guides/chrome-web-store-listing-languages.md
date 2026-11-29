# Chrome Web Store listing languages: how they work

This guide explains how the Chrome Web Store decides which languages your listing has, which parts of the listing you can translate, the length limits, why there is no API for it, and how Firefox Add-ons and Edge Add-ons do it differently.

**The short version.** The Chrome Web Store has no "add language" button. The listing languages are the `_locales` folders inside the package you upload. The **name** and **summary** in each language come from your manifest (`__MSG_` messages). Only the **detailed description**, screenshots and promo video are typed per language in the Developer Dashboard. There is no API for listing text, so a listing in 20 languages means 20 pastes, unless you script it.

Checked against the Chrome, Microsoft and Mozilla documentation in November 2026. Where a fact comes from my own tests rather than the docs, it says so.

---

## 1. Where the listing languages come from

From the [dashboard docs](https://developer.chrome.com/docs/webstore/cws-dashboard-listing#localize-your-listing):

> Each locale corresponds to one of the `_locales/LOCALE_CODE` directories included in the extension.

So:

- An extension with no `_locales` folder has **one** listing language.
- To add French to the listing, you add `_locales/fr/messages.json` to the extension, upload the new package, and then French appears in the language dropdown at the top of the **Store listing** tab.
- You cannot have a listing language without shipping that locale in the extension. A small but real translation (at least the name and description messages) is the price of entry.
- Only [store-supported locale codes](https://developer.chrome.com/docs/extensions/reference/api/i18n#supported-locales) count. A folder like `nb` or `pt-BR` (hyphen) will not show up as a listing language.

A practical consequence: if you translate the listing text first and the extension later, you have nowhere to paste it. Translate the extension's `messages.json` first (see [How to localize a Chrome extension](localize-chrome-extension.md)), upload, then fill the listing.

## 2. What you can translate, and where

| Listing part | Where it comes from | Per language? | Limit |
| --- | --- | --- | --- |
| Name (title) | manifest `name`, usually `__MSG_extName__` | yes, via `_locales` | 75 characters ([docs](https://developer.chrome.com/docs/extensions/reference/manifest/name)) |
| Summary (short line under the title) | manifest `description` | yes, via `_locales` | 132 characters ([docs](https://developer.chrome.com/docs/extensions/reference/manifest/description)) |
| Detailed description | typed in the dashboard | yes, pick the language first | 16,000 characters (see below) |
| Screenshots | uploaded in the dashboard | yes, "Localized screenshots" | 1280×800, up to 5 |
| Promo video | YouTube link in the dashboard | yes | |
| Small promo tile, marquee tile | dashboard | **no**, the docs say tiles cannot be localized | |
| Category, privacy fields | dashboard | no | |

About the 16,000: Google's docs do not state a maximum for the detailed description. 16,000 is the `maxlength` of the text field in the dashboard, as observed while building ext-localize. Treat it as "what the form allows today", not a promise.

About the name and summary: because they come from the package, **changing them needs a new upload and a new review**. You cannot fix a German typo in the title from the listing tab.

The localized screenshots are shown first in that language's listing, before global ones ([docs](https://developer.chrome.com/docs/webstore/cws-dashboard-listing#order-of-graphic-assets)).

## 3. Writing listing text that survives translation

German, French and Russian text is often 20 to 30% longer than English. The limits above are the same for every language, so:

- Keep the English `description` (summary) around 100 characters if you plan to translate it. 130 characters of English will not fit in German.
- Keep the name short. "Tab Saver – Save and Restore Your Browser Tabs Quickly" is 54 characters in English and can pass 75 in other languages.
- Count characters, not bytes. Japanese and Chinese are short in characters.
- The detailed description is plain text with line breaks. Start with one clear sentence of what the extension does; the docs recommend this, and it is the part people read.
- Do not stuff keywords in any language. The [Keyword spam policy](https://developer.chrome.com/docs/webstore/program-policies/listing-requirements) applies to every language.

## 4. Why there is no API

The [Chrome Web Store API](https://developer.chrome.com/docs/webstore/api) (V2 since October 2025; V1 is supported until 15 October 2026) can upload a new package, publish it, cancel a submission, check status, roll back, set a staged rollout percentage, and read reviews and metrics. It **cannot create items**, and there is no method for listing text: no field for the detailed description, screenshots or languages. The using-API guide says to fill out the Store listing tab in the dashboard.

What this means in practice:

- The **name and summary** are automatable, because they are in the package you upload through the API.
- The **detailed description** in each language must be entered in the dashboard UI: open the Store listing tab, choose a language in the dropdown, paste, repeat, then **Save draft**.

With 10 languages that is 10 rounds of select-paste. With 40 it is an afternoon, every time the description changes.

## 5. Firefox Add-ons (AMO) is different

On [addons.mozilla.org](https://addons.mozilla.org), the listing is **separate** from `_locales`:

- You add listing translations in the Developer Hub's listing editor. They are stored on AMO, not read from the package, so a listing language does not need a matching `_locales` folder (our tests set six AMO locales on an add-on whose package had two).
- AMO has a real API. One `PATCH /api/v5/addons/addon/<id>/` request with `name`, `summary` and `description` objects keyed by locale (`{"de": "...", "fr": "..."}`) updates all languages at once.
- Limits differ from Chrome. In ext-localize testing, AMO returned HTTP 400 above **50** characters for the name, **250** for the summary and **15,000** for the description.
- AMO locale codes use hyphens (`pt-BR`, `es-MX`, `nb-NO`) and the list is shorter than Chrome's. At the time of testing, 22 of Chrome's 55 codes had no AMO equivalent (for example `ar`, `id`, `hi`, `th`, `fil`).
- The AMO description supports a limited Markdown. Lists work; `#` headings are dropped.
- Changing name or summary starts a content review.

The extension itself (`_locales`, `__MSG_`) works the same as in Chrome. See the [MDN Internationalization page](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Internationalization).

## 6. Microsoft Edge Add-ons

[Partner Center](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension) works like Chrome for the name and summary, and has its own rules for the description:

- The **extension name** and **short description** are read from the manifest `name` and `description`. To change the short description, you change the manifest and upload.
- Each language listed in your `.zip` package (its `_locales` folders) gets a "Details for <language>" page under **Store listings**. Each one needs its own **description** and **logo**.
- The description must be **250 to 10,000 characters**. A short one-line description that Chrome accepts is rejected by Edge.
- There is no API for listing text. Copy and paste per language, like Chrome.
- Edge also asks for search terms: up to 7 terms, each up to 30 characters, 21 words in total (from Partner Center's documentation; check the current page before relying on the exact numbers).

## 7. A comparison table

| | Chrome Web Store | Firefox Add-ons | Edge Add-ons |
| --- | --- | --- | --- |
| Listing languages come from | `_locales` folders in the package | Developer Hub, separate from `_locales` | `_locales` folders in the package |
| Name | manifest, 75 chars | listing field, 50 chars | manifest |
| Summary | manifest `description`, 132 chars | listing field, 250 chars | manifest `description` |
| Description | dashboard, up to 16,000 (form limit) | listing field, up to 15,000 | Partner Center, 250 to 10,000 |
| API for listing text | no | yes (`PATCH /api/v5/addons/addon/<id>/`) | no |
| Locale codes | `pt_BR`, `es_419`, 55 codes | `pt-BR`, `es-MX`, fewer codes | Chrome codes in the package; how Partner Center names them is not documented |

## 8. A workflow that scales

1. Translate `_locales` first, including the `name` and `description` messages, and check them against the 75 and 132 character limits.
2. Upload the package. The new languages appear in the listing dropdown.
3. Keep the listing text in files in your repository, one per language (for example `listing/en.json`, `listing/de.json`), so it is reviewed and versioned like code.
4. Check every file against each store's limits before you paste.
5. Deliver: paste per language in Chrome and Edge, one API call for Firefox.

[ext-localize](https://github.com/Tigrandza/ext-localize) is a free, open-source CLI (MIT) that does steps 1, 3, 4 and 5 on your own machine, with your own translation key or a local model:

```bash
npx ext-localize translate --listing --provider deepl            # listing/en.json -> listing/<locale>.json
npx ext-localize check --store chrome,firefox,edge                 # length limits for each store
npx ext-localize push chrome --copy                                # one script to paste in the dashboard console
npx ext-localize push firefox --addon my-addon --send              # one AMO API call
npx ext-localize push edge --print                                 # copy-ready text per language
```

For Chrome it does not click anything on your behalf by default: it writes a script you paste into the DevTools console on the Store listing tab. The script fills every language, checks the result, and you click **Save draft** yourself. `check --zip your-package.zip` also warns when a listing file has no matching `_locales` folder in the package, which is the "nowhere to paste it" problem from section 1.

You can of course do all of this by hand. The point of the files-in-the-repo approach is that the next description change costs minutes, not an afternoon.

---

## Sources

- Chrome: [Complete your listing information](https://developer.chrome.com/docs/webstore/cws-dashboard-listing), [Chrome Web Store API](https://developer.chrome.com/docs/webstore/api), [Use the Chrome Web Store API](https://developer.chrome.com/docs/webstore/using-api), [API V2 announcement](https://developer.chrome.com/blog/cws-api-v2), [manifest `name`](https://developer.chrome.com/docs/extensions/reference/manifest/name), [`description`](https://developer.chrome.com/docs/extensions/reference/manifest/description), [Listing requirements](https://developer.chrome.com/docs/webstore/program-policies/listing-requirements)
- Edge: [Publish a Microsoft Edge extension](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension)
- Firefox: [MDN Internationalization](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Internationalization), [Create an appealing listing](https://extensionworkshop.com/documentation/develop/create-an-appealing-listing/), AMO limits and locale mapping from ext-localize tests against the AMO API (2026).

Found a mistake? [Open an issue](https://github.com/Tigrandza/ext-localize/issues).
