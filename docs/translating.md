# Translating Porter

Porter's window can be shown in other languages, the same way as Kitab. Settings › Appearance › Language picks one, and **System** (the default) follows the computer's language.

That covers the whole window: menus, settings, buttons, messages, and the advice on each port (why it's open, what to do about it). The `porter` command line tool stays in English, and so do error messages that come straight from the operating system.

You don't need to know TypeScript or Rust to translate. Each language is one JSON file in `src/locales/`, and a new file there shows up in the app with no code to change.

## Languages

| Code | Language | Status |
|---|---|---|
| `en` | English | Built in: the English in the code |
| `ar` | العربية (Arabic) | Draft, needs a native speaker's review. Right to left (see below) |
| `bn` | বাংলা (Bangla) | Draft, needs review |
| `de` | Deutsch (German) | Draft, needs review |
| `es` | Español (Spanish) | Draft, needs review |
| `fr` | Français (French) | Draft, needs review |
| `hi` | हिन्दी (Hindi) | Draft, needs review |
| `ja` | 日本語 (Japanese) | Draft, needs review |
| `pt-BR` | Português (Brasil) | Draft, needs review. Also chosen for other Portuguese |
| `ur` | اردو (Urdu) | Draft, needs review. Right to left (see below) |
| `zh-CN` | 简体中文 (Simplified Chinese) | Draft, needs review |
| `zh-TW` | 繁體中文 (Traditional Chinese) | Draft, needs review. Also chosen for Hong Kong and Macau |

Run `npm run check:i18n` for up-to-date numbers.

## How a catalog looks

```json
{
  "@language": "Deutsch",
  "@translators": "Your name",
  "Settings": "Einstellungen",
  "Port {port} pinned": "Port {port} angeheftet",
  "Show UDP ports": ""
}
```

- **The key is the English** exactly as Porter shows it, including `…`, curly quotes and capitals. Never change a key; change only the value.
- **A blank value shows the English.** A language works while it's only partly done, so you can translate a few texts at a time.
- **`@` keys describe the file.** `"@language"` is the language's name written in that language (it appears in the language picker), `"@translators"` credits you, and `"@direction": "rtl"` marks a language written right to left. They're never shown as text.
- **Placeholders** such as `{port}` must stay in the translation, but you can move them: `"Port {port} pinned"` → `"ポート {port} を固定しました"`. The check fails if one goes missing.
- **Some keys come in pairs for counting**, such as `"{count} port"` and `"{count} ports"`. Porter picks one with the language's own rules: the first for what your language calls one, the second for everything else. Translate both, even if your language uses one form for all numbers.
- **Leave names alone.** Service and product names (PostgreSQL, Redis, SSH, Docker), commands (`porter audit`), file paths and addresses like `127.0.0.1` stay as they are. Translate descriptive names: "Windows service", "Node.js program", "Vite dev server".
- **Keep it short and plain.** Buttons and rows have little room. Match the tone of the English: short sentences, sentence case, no exclamation marks.

## Finish a language Porter has

```
npm run check:i18n -- --fill de    # adds every missing text to de.json, blank
```

Translate the blank values and open a pull request. `npm run check:i18n -- de` lists what's still missing.

## Start a new language

```
npm run check:i18n -- --new ko 한국어
```

This writes `src/locales/ko.json` with every text Porter shows, blank. Use a [BCP 47](https://www.w3.org/International/articles/language-tags/) code: `ja`, `de`, `bn`, `pt-BR`. Translate what you can and open a pull request. Porter picks the file up on the next build, and **System** chooses it for people whose computer uses that language.

If computers name your language with tags other than the file's code (Chinese arrives as `zh-Hans-CN` or `zh-HK`, for example), say so in the pull request. `bestMatch` in `src/lib/i18n.ts` then needs a line.

## Right-to-left languages

Arabic, Urdu, Persian, Hebrew and other right-to-left languages work like the rest, with `"@direction": "rtl"` in the file (`--new` adds it for them). Write the translation in its normal order and don't add direction marks: Porter reads each text right to left and keeps "…", full stops, port numbers and names like PostgreSQL on the correct side.

The window itself keeps its left-to-right arrangement for now, as in Kitab: the port number on the left, actions on the right.

## Seeing your translation

Run Porter from source (README › Building from Source), open Settings › Appearance › Language and pick it. Before sending, run:

```
npm run check:i18n -- --strict    # what CI runs: every catalog parses, placeholders kept, no stale texts
```

## For developers: making text translatable

- Wrap text the user sees in `t('…')` from `src/lib/i18n.ts`, with values as `t('Port {port} pinned', { port })`. That includes `aria-label`, `title`, `placeholder` and toasts. Pass a literal string: the check finds texts by reading the code, so it can't see a variable.
- Never build a sentence from pieces: word order differs between languages. For a sentence with an element inside it, use `tx('Run {porter} in any terminal.', { porter: <code>porter</code> })`.
- For counts, use `tn(count, '{count} port', '{count} ports')`, never `'s'` on the end.
- Labels in a module-level constant can't call `t()` when the file loads. Mark them with `m('Appearance')` and render them with `t(label)`.
- Advice comes from porter-core (`advisor.rs`) as English templates with values (`Advice.text`), and the app shows it with `tm(msg)`. Service names, purposes and advice in the `SERVICES` table, `Msg::new("…")` texts and the `NOTE_*` constants are picked up by the check, so add them as usual. Write whole sentences there too.
- Components just call `t()`: the root re-renders when the language changes (`LanguageRoot` in `src/main.tsx`).
- After changing UI text, run `npm run check:i18n`. Texts whose English changed show up as "unused" in each catalog: move their translations to the new English, or delete them.
- Scripts that Geist doesn't cover (Bangla, Hindi, Arabic, Urdu, Chinese, Japanese) use the system's UI font (DESIGN.md, Typography), so no font work is needed.
