# How to localize a Chrome extension

This guide shows how to translate a Chrome extension (Manifest V3) into other languages: the `_locales` folder, the `messages.json` format, placeholders, how Chrome picks a language, and the mistakes that stop Chrome from loading your extension.

**The short version.** You move every piece of text out of your code into one file per language: `_locales/<language>/messages.json`. In the manifest you write `"default_locale": "en"` and refer to text as `__MSG_name__`. In JavaScript you call `chrome.i18n.getMessage("name")`. Chrome picks the file that matches the user's browser language and falls back to your default language for anything missing.

Everything below was checked against the Chrome documentation and tested in Chrome 158 (Chrome for Testing 158.0.8127.36) in November 2026. Where something is a guess, it says so.

---

## 1. The folder layout

```
my-extension/
├── manifest.json
├── popup.html
├── popup.js
└── _locales/
    ├── en/
    │   └── messages.json
    ├── de/
    │   └── messages.json
    └── pt_BR/
        └── messages.json
```

Rules:

- Each language is one folder under `_locales`, named with a locale code like `en`, `de`, `pt_BR` or `zh_CN`.
- The separator is an **underscore**: `pt_BR`, not `pt-BR`. In my test, a folder named `pt-BR` was simply ignored. Chrome loaded the extension and showed no warning.
- Each folder must contain a `messages.json`. A folder with no `messages.json` inside stops Chrome from loading the extension.
- Use the [locale codes the Chrome Web Store supports](https://developer.chrome.com/docs/extensions/reference/api/i18n#supported-locales) (55 of them, for example `es_419` for Latin American Spanish, `fil` for Filipino, `no` for Norwegian). The Chrome docs say unsupported codes are ignored. The store will not offer them as listing languages either.

## 2. The manifest

```json
{
  "manifest_version": 3,
  "name": "__MSG_extName__",
  "description": "__MSG_extDescription__",
  "default_locale": "en",
  "version": "1.0.0",
  "action": {
    "default_title": "__MSG_actionTitle__"
  }
}
```

- `default_locale` is **required** when a `_locales` folder exists, and **must be absent** when there is none ([docs](https://developer.chrome.com/docs/extensions/reference/manifest/default-locale)). Without it, Chrome refuses the extension with: `Localization used, but default_locale wasn't specified in the manifest.`
- `__MSG_extName__` is replaced by the message named `extName` in the user's language.
- The default locale must define **every** message the manifest uses. When I removed `extName` from `en/messages.json`, packing failed with `Variable __MSG_extName__ used but not defined.`
- Length limits that apply after translation: `name` at most 75 characters, `description` at most 132, `short_name` 12 recommended ([name](https://developer.chrome.com/docs/extensions/reference/manifest/name), [description](https://developer.chrome.com/docs/extensions/reference/manifest/description), [short_name](https://developer.chrome.com/docs/extensions/reference/manifest/short-name)). German and French are often 20 to 30% longer than English, so a 120-character English description can be too long in German.

## 3. The `messages.json` format

```json
{
  "extName": {
    "message": "Tab Saver",
    "description": "Extension name. Shown in the store and on chrome://extensions."
  },
  "savedCount": {
    "message": "Saved $COUNT$ tabs",
    "description": "Toast after saving. COUNT is a number.",
    "placeholders": {
      "count": {
        "content": "$1",
        "example": "12"
      }
    }
  },
  "price": {
    "message": "Pro costs $$4.99 a month"
  }
}
```

Each top-level key is a message name. From the [format reference](https://developer.chrome.com/docs/extensions/how-to/ui/localization-message-formats):

| Field | Required | What it is |
| --- | --- | --- |
| `message` | yes | The text in this language. |
| `description` | no | A note for the translator. It is never shown to users. Write it. A translator (human or machine) who sees only "Open" cannot know if it is a verb or an adjective. |
| `placeholders` | no | Named parts of the message. Each has `content` and an optional `example`. |

Message names may use `A-Z`, `a-z`, `0-9`, `_` and `@`, and are case-insensitive. Names starting with `@@` are reserved.

## 4. Placeholders and substitutions

You can pass up to 9 values into a message:

```js
chrome.i18n.getMessage("savedCount", ["12"]);   // "Saved 12 tabs"
chrome.i18n.getMessage("savedCount", "12");     // a single string works too
```

Inside the message there are three kinds of `$` tokens:

| Token | Meaning |
| --- | --- |
| `$COUNT$` | A named placeholder. It must be defined in the `placeholders` block **of the same file**. The name is case-insensitive. |
| `$1` .. `$9` | The 1st to 9th value passed to `getMessage()`. Usually used inside a placeholder's `content`, but allowed in the message too. A value you did not pass becomes an empty string. |
| `$$` | A literal dollar sign. |

Why placeholders matter for translation: word order changes between languages. With `$COUNT$`, the German translator can write `$COUNT$ Tabs gespeichert` and the number still lands in the right place. If you glue strings together in JavaScript (`"Saved " + n + " tabs"`), the translator cannot move the number.

**The trap.** Every locale file needs its own `placeholders` block. A translator who copies only the `message` lines, or a script that writes only `message`, produces this:

```json
{ "savedCount": { "message": "$COUNT$ Tabs gespeichert" } }
```

Chrome rejects it: `Invalid locale file '.../_locales/de/messages.json': Variable $COUNT$ used but not defined.` and does not load the extension at all, in any language.

## 5. Using messages in your code

**Manifest and CSS:** `__MSG_name__`.

```css
body { direction: __MSG_@@bidi_dir__; }
```

**JavaScript** (popup, options page, service worker, content scripts):

```js
document.querySelector("#save").textContent = chrome.i18n.getMessage("saveButton");
```

**HTML:** `__MSG_` does **not** work in HTML files. The docs only list the manifest and CSS. A common pattern is to mark elements and fill them on load:

```html
<button data-i18n="saveButton"></button>
<script src="i18n.js"></script>
```

```js
// i18n.js
for (const el of document.querySelectorAll("[data-i18n]")) {
  el.textContent = chrome.i18n.getMessage(el.dataset.i18n);
}
```

**Predefined messages** you get for free: `@@ui_locale` (the current locale), `@@bidi_dir` (`ltr` or `rtl`), `@@bidi_reversed_dir`, `@@bidi_start_edge`, `@@bidi_end_edge`, and `@@extension_id` (not usable in the manifest). For right-to-left languages such as Arabic and Hebrew, set `dir` on your pages:

```js
document.documentElement.dir = chrome.i18n.getMessage("@@bidi_dir");
```

**Plurals:** `chrome.i18n` has no plural rules. "1 tabs" and "5 tab" are both wrong in English, and Russian or Polish need three or four forms. One common pattern is one key per plural category and `Intl.PluralRules` to choose:

```js
const rule = new Intl.PluralRules(chrome.i18n.getUILanguage()).select(n); // "one", "few", "many", "other"
const text = chrome.i18n.getMessage(`tabs_${rule}`, [String(n)]) || chrome.i18n.getMessage("tabs_other", [String(n)]);
```

## 6. How Chrome picks the language

From the [i18n docs](https://developer.chrome.com/docs/extensions/reference/api/i18n#searching-for-messages), for each message Chrome looks in this order and stops at the first hit:

1. The user's locale, for example `_locales/pt_BR/messages.json`.
2. The same language without region: `_locales/pt/messages.json`.
3. Your `default_locale`.

So a German file that is missing a key does not break anything. That one string is shown in English. This is fine for a quick partial translation, and dangerous for a long time: every new release adds English strings into your German UI, and nothing warns you.

If no file has the message, `getMessage()` returns an empty string `""`. It does not throw. A typo in a key name gives you an empty button, not an error.

## 7. What breaks loudly, and what fails silently

I tested each case by loading an unpacked extension into Chrome 158.

**Chrome refuses to load the whole extension** (with an error on `chrome://extensions` when you load it unpacked, and an error when you pack it):

| Mistake | Error text |
| --- | --- |
| Invalid JSON in **any** locale file, for example a trailing comma in `de` | `Invalid locale file '.../_locales/de/messages.json': trailing comma at line 1 column 35` |
| `$NAME$` used but not defined in that file's `placeholders` | `Variable $NAME$ used but not defined.` |
| A locale folder with no `messages.json` | the extension is not installed |
| `_locales` exists but no `default_locale` | `Localization used, but default_locale wasn't specified in the manifest.` |
| Default locale lacks a message the manifest uses | `Variable __MSG_extName__ used but not defined.` |

The important part: Chrome checks **every** locale file, not just yours. A broken Japanese file stops the extension for English users too. If you only test in English after a translator sends files, you may not open the extension before you upload it. Validate all locale files in CI.

Small detail: Chrome's JSON reader accepted a `//` comment in `messages.json` in my test. Other tools, such as `JSON.parse` in your build scripts, do not. Do not rely on comments.

**Fails silently** (no error anywhere):

- A key missing in a translation: that string shows in the default language.
- A typo in `getMessage("nmae")`: returns `""`.
- A folder named `pt-BR` or another unsupported code: ignored.
- `__MSG_x__` written in an HTML file: shown as the literal text `__MSG_x__`.
- A translated `name` longer than 75 characters or a `description` longer than 132: the extension still loads; the limits matter when you publish (see the [store listing guide](chrome-web-store-listing-languages.md)).
- A translation that is out of date because the English text changed: Chrome cannot know.

## 8. Testing in another language

Set the browser's UI language, then reload the extension.

- **macOS:** System Settings → General → Language & Region → Applications → add Google Chrome and choose a language, then restart Chrome. (On macOS the `--lang` command-line flag is not reliable; the Chrome docs only describe the system setting for Mac.)
- **Linux:** `LANGUAGE=de google-chrome` (from the Chrome docs).
- **Windows:** start Chrome with `chrome.exe --lang=de --user-data-dir=C:\chrome-de`. A separate profile folder lets you keep one window per language.

Check: the name on `chrome://extensions`, the popup, the options page, and a long German or Russian string in a narrow button.

## 9. Firefox and Edge

The `_locales` format is a shared WebExtensions standard, so the same files work in other browsers.

- **Firefox** uses the same `_locales/<code>/messages.json` and `__MSG_` syntax, with underscore separators and the same predefined `@@` messages ([MDN](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Internationalization)). Its fallback has one extra step: after the region-less code it also tries a code without script (for example `zh_Hant` → `zh`), then the default locale. `getMessage()` with more than 9 substitutions is not processed ([MDN](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/i18n/Locale-Specific_Message_reference)). The `chrome.*` name also works in Firefox, or use `browser.i18n`.
- **Edge** is Chromium, so runtime behaviour is the same as Chrome.

The **store listings** differ a lot between the three stores. That is the topic of the [second guide](chrome-web-store-listing-languages.md).

## 10. Keeping translations up to date

The first translation is the easy part. The hard part is release 15, when 12 strings changed and nobody remembers which. A practical setup:

1. Keep English (or your default) as the only file you edit by hand.
2. Write a `description` for every message. It helps human translators and machine translation alike.
3. In CI, check every locale for: valid JSON, the same keys as the default, the same placeholders, and manifest strings within the length limits. Fail the build if something is wrong.
4. When English changes, re-translate only the changed strings.

[ext-localize](https://github.com/Tigrandza/ext-localize) is a free, open-source CLI (MIT) that does steps 3 and 4. It runs on your machine with your own DeepL, Anthropic or OpenAI key, or with a local model through Ollama:

```bash
npx ext-localize check                                   # validate every locale, exit 1 on errors
npx ext-localize translate --provider deepl --to de,fr,ja
```

`check` catches the load-breaking mistakes from section 7 before Chrome does. `translate` protects `$NAME$`, `$1` and `$$` so they survive translation, and sends only strings that are new or changed since the last run. There is also a [GitHub Action](https://github.com/Tigrandza/ext-localize/tree/main/action) for CI. You do not need it to follow this guide; any JSON check in CI is better than none.

---

## Sources

- Chrome: [chrome.i18n API](https://developer.chrome.com/docs/extensions/reference/api/i18n), [Localization message formats](https://developer.chrome.com/docs/extensions/how-to/ui/localization-message-formats), [manifest `name`](https://developer.chrome.com/docs/extensions/reference/manifest/name), [`description`](https://developer.chrome.com/docs/extensions/reference/manifest/description), [`short_name`](https://developer.chrome.com/docs/extensions/reference/manifest/short-name), [`default_locale`](https://developer.chrome.com/docs/extensions/reference/manifest/default-locale)
- Firefox: [MDN Internationalization](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Internationalization), [Locale-specific message reference](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/i18n/Locale-Specific_Message_reference)
- Load and pack errors: tested in Chrome for Testing 158.0.8127.36 on Linux, November 2026.

Found a mistake? [Open an issue](https://github.com/Tigrandza/ext-localize/issues).
