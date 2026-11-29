/**
 * Porter in other languages, the same way Kitab does it: the English text is
 * the key, and each language is a flat JSON file in `src/locales/` mapping
 * English to its translation. Anything a file doesn't translate (missing or
 * blank) shows in English, so a half-finished language still works.
 *
 * Meta keys start with `@`: `@language` (its own name, for the picker),
 * `@translators`, and `@direction: "rtl"` for Arabic, Urdu and the like.
 * Adding a language is adding a file; see docs/translating.md.
 *
 * `t()` reads the active language. The root component re-renders on a change
 * (see `LanguageRoot` in main.tsx), so components just call `t()`.
 */

import { createElement, Fragment, type ReactNode } from 'react';

export const SYSTEM = 'system';

type Catalog = Record<string, string>;

export interface Language {
  /** BCP 47: `bn`, `pt-BR`, `zh-TW`. */
  code: string;
  /** In its own language: `বাংলা`. */
  name: string;
  /** Written right to left. */
  rtl: boolean;
  catalog: Catalog;
}

const ENGLISH: Language = { code: 'en', name: 'English', rtl: false, catalog: {} };

// Right-to-left embedding (RLE … PDF) around each translated string keeps
// "…", full stops and "Ctrl +" on the correct side without mirroring the
// window's layout, which stays left to right as in Kitab.
const RLE = '‫';
const PDF = '‬';

function load(): Language[] {
  const files = import.meta.glob<Record<string, string>>('../locales/*.json', { eager: true, import: 'default' });
  const langs = Object.entries(files)
    .map(([path, json]) => {
      const code = path.slice(path.lastIndexOf('/') + 1, -'.json'.length);
      if (code === 'en' || code.startsWith('_')) return null;
      const rtl = json['@direction'] === 'rtl';
      const catalog: Catalog = {};
      for (const [en, value] of Object.entries(json)) {
        if (en.startsWith('@') || typeof value !== 'string' || !value.trim()) continue;
        catalog[en] = rtl ? RLE + value + PDF : value;
      }
      return { code, name: json['@language'] || code, rtl, catalog } satisfies Language;
    })
    .filter((l): l is Language => l !== null)
    .sort((a, b) => a.code.localeCompare(b.code));
  return [ENGLISH, ...langs];
}

/** English first, then every catalog in `src/locales/`, by code. */
export const LANGUAGES: Language[] = load();

let current: Language = ENGLISH;

/**
 * The language a tag like `es-MX`, `pt_PT` or `zh-Hant-HK` should get: the
 * exact tag, else the base language (`es`), else another region of it
 * (`pt-BR` for `pt-PT`). Chinese picks Simplified or Traditional by script
 * and region.
 */
export function bestMatch(tag: string, languages: Language[] = LANGUAGES): Language | undefined {
  const lower = tag.replace(/_/g, '-').toLowerCase();
  const [base, ...rest] = lower.split('-');
  if (!base) return undefined;
  if (base === 'zh') {
    const traditional = rest.some((p) => ['hant', 'tw', 'hk', 'mo'].includes(p)) && !rest.includes('hans');
    return languages.find((l) => l.code === (traditional ? 'zh-TW' : 'zh-CN'));
  }
  const baseOf = (code: string) => code.split('-')[0].toLowerCase();
  return (
    languages.find((l) => l.code.toLowerCase() === lower) ??
    languages.find((l) => l.code.toLowerCase() === base) ??
    languages.find((l) => baseOf(l.code) === base)
  );
}

/** The language for a setting: a code, or `system` for the OS's own. */
export function resolve(setting: string, preferred: readonly string[] = systemLanguages()): Language {
  if (setting !== SYSTEM) {
    const chosen = LANGUAGES.find((l) => l.code === setting);
    if (chosen) return chosen;
  }
  for (const tag of preferred) {
    const match = bestMatch(tag);
    if (match) return match;
  }
  return ENGLISH;
}

/** The webview reports the OS's languages, in order of preference. */
function systemLanguages(): readonly string[] {
  if (typeof navigator === 'undefined') return [];
  return navigator.languages?.length ? navigator.languages : [navigator.language];
}

/** Switch every `t()` to the language for this setting. */
export function applyLanguage(setting: string): Language {
  current = resolve(setting);
  if (typeof document !== 'undefined') {
    // `lang` picks the right glyphs for CJK and the right hyphenation; the
    // layout itself stays left to right.
    document.documentElement.lang = current.code;
  }
  return current;
}

export function currentLanguage(): Language {
  return current;
}

type Values = Record<string, string | number>;

function fill(text: string, values?: Values): string {
  if (!values) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in values ? String(values[name]) : whole));
}

/**
 * The text in the current language. `{name}` fields are filled from `values`,
 * after translating, so a translation can put them anywhere.
 */
export function t(en: string, values?: Values): string {
  return fill(current.catalog[en] ?? en, values);
}

/**
 * One of two texts by count: `one` for a single item (as the language counts
 * it), else `other`. Both get `{count}`.
 */
export function tn(count: number, one: string, other: string, values?: Values): string {
  const form = new Intl.PluralRules(current.code).select(count) === 'one' ? one : other;
  return t(form, { count, ...values });
}

/**
 * Marks English for translation where `t()` can't run yet, such as a
 * module-level list of labels. Render it with `t(label)`.
 */
export function m(en: string): string {
  return en;
}

/**
 * A translated sentence with elements in it: `{name}` fields become the nodes
 * in `parts`, wherever the translation puts them. For text like
 * "Run {porter} in any terminal", where `porter` is a `<code>`.
 */
export function tx(en: string, parts: Record<string, ReactNode>): ReactNode[] {
  return (current.catalog[en] ?? en).split(/(\{\w+\})/).map((piece, i) => {
    const name = /^\{(\w+)\}$/.exec(piece)?.[1];
    return createElement(Fragment, { key: i }, name !== undefined && name in parts ? parts[name] : piece);
  });
}

/** An advice sentence from porter-core: a template and its values. */
export interface Msg {
  text: string;
  values?: Values;
}

export function tm(msg: Msg): string {
  return t(msg.text, msg.values);
}
