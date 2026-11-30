/// <reference types="vite/client" />
import * as en from 'igniteui-i18n-core/en';
import { describe, expect, it } from 'vitest';
// biome-ignore lint/correctness/useImportExtensions: JSON module, not a .js file.
import pkg from '../package.json' with { type: 'json' };
import * as resources from './index.js';

type Strings = Record<string, string>;
type Exports = Record<string, Strings>;

/** A language catalog, e.g. { folder: 'ZH-HANS', lang: 'ZHHANS', exports: { ComboResourceStringsZHHANS, … } }. */
interface Catalog {
  folder: string;
  lang: string;
  exports: Exports;
}

// Prefix of a catalog's merged strings, e.g. 'ResourceStrings' in 'ResourceStringsBG'.
const MERGED = 'ResourceStrings';

// e.g. '{0}' in 'Switch to {0}'.
const PLACEHOLDER = /\{\d+\}/g;

// Sources of the built entry points, e.g. './i18n/BG/index.ts'.
const SOURCES = Object.keys(import.meta.glob('./**/index.ts'));

// Resource group files, e.g. './i18n/BG/combo-resources.ts'.
const GROUP_FILES = import.meta.glob<Exports>('./i18n/*/*-resources.ts', { eager: true });

// Every language folder's catalog, e.g. './i18n/BG/index.ts'.
const CATALOGS = Object.entries(import.meta.glob<Exports>('./i18n/*/index.ts', { eager: true })).map(
  ([path, exports]) => toCatalog(path, exports)
);

// Typed per group, e.g. IComboResourceStrings. Read here as plain strings.
const EN_CATALOG: Catalog = { folder: 'EN', lang: 'EN', exports: en as unknown as Exports };

/** e.g. './i18n/ZH-HANS/index.ts' -> { folder: 'ZH-HANS', lang: 'ZHHANS', exports }. */
function toCatalog(path: string, exports: Exports): Catalog {
  const [, , folder] = path.split('/');
  const merged = Object.keys(exports).find((name) => name.startsWith(MERGED)) ?? MERGED;
  return { folder, lang: merged.slice(MERGED.length), exports };
}

/** The catalog's merged strings, e.g. `ResourceStringsBG`. */
function mergedOf({ lang, exports }: Catalog): Strings {
  return exports[`${MERGED}${lang}`] ?? {};
}

/** Resource group exports, sorted, e.g. ['ActionStripResourceStringsBG', …]. */
function groupsOf({ lang, exports }: Catalog): string[] {
  return Object.keys(exports)
    .filter((name) => name !== `${MERGED}${lang}`)
    .sort();
}

/** Resource group names, e.g. 'ComboResourceStringsBG' -> 'ComboResourceStrings'. */
function groupNamesOf(catalog: Catalog): string[] {
  return groupsOf(catalog).map((name) => name.slice(0, -catalog.lang.length));
}

/** Exports of a folder's resource group files, sorted, e.g. ['ActionStripResourceStringsBG', …]. */
function fileExportsOf(folder: string): string[] {
  return Object.entries(GROUP_FILES)
    .filter(([path]) => path.startsWith(`./i18n/${folder}/`))
    .flatMap(([, exports]) => Object.keys(exports))
    .sort();
}

/** Distinct placeholders, sorted, e.g. 'From {0} to {1}' -> ['{0}', '{1}']. */
function placeholdersOf(value = ''): string[] {
  return [...new Set(value.match(PLACEHOLDER))].sort();
}

/** Each language's `<prefix><LANG>` export, e.g. ['BG', CarouselResourceStringsBG]. */
function byLanguage(prefix: string) {
  return Object.entries(resources)
    .filter(([name]) => name.startsWith(prefix) && name !== `${prefix}EN`)
    .map(([name, strings]) => [name.slice(prefix.length), strings as Record<string, string>] as const);
}

describe('igniteui-i18n-resources', () => {
  describe('language catalogs', () => {
    it('list every resource group file of their folder', () => {
      for (const catalog of CATALOGS) {
        expect.soft(groupsOf(catalog), catalog.folder).toEqual(fileExportsOf(catalog.folder));
      }
    });

    it('have the resource groups of English', () => {
      for (const catalog of CATALOGS) {
        expect.soft(groupNamesOf(catalog), catalog.folder).toEqual(groupNamesOf(EN_CATALOG));
      }
    });

    it('merge the keys of English', () => {
      // A group left out of `resources.ts` drops its keys.
      const enKeys = Object.keys(mergedOf(EN_CATALOG)).sort();

      for (const catalog of CATALOGS) {
        expect.soft(Object.keys(mergedOf(catalog)).sort(), catalog.folder).toEqual(enKeys);
      }
    });

    it('keep the placeholders of English', () => {
      // e.g. 'Switch to {0}' -> 'Wechseln zu {0}'
      const enPlaceholders = Object.entries(mergedOf(EN_CATALOG)).map(
        ([key, value]) => [key, placeholdersOf(value)] as const
      );

      for (const catalog of CATALOGS) {
        const strings = mergedOf(catalog);

        for (const [key, placeholders] of enPlaceholders) {
          expect.soft(placeholdersOf(strings[key]), `${catalog.folder} ${key}`).toEqual(placeholders);
        }
      }
    });

    it('are exported from the package root', () => {
      const root: Record<string, unknown> = resources;

      for (const catalog of [EN_CATALOG, ...CATALOGS]) {
        for (const [name, strings] of Object.entries(catalog.exports)) {
          expect.soft(root[name], name).toBe(strings);
        }
      }
    });
  });

  it('exports exactly the entry points the build emits', () => {
    const targets: string[] = [];

    for (const [subpath, target] of Object.entries(pkg.exports)) {
      // './i18n/BG/index.d.ts' and './i18n/BG/index.js' are built from './i18n/BG/index.ts'.
      const types = target.types.replace(/\.d\.ts$/, '.ts');
      const code = target.default.replace(/\.js$/, '.ts');
      expect.soft(SOURCES, subpath).toContain(types);
      expect.soft(SOURCES, subpath).toContain(code);
      targets.push(types, code);
    }

    // Every entry point has a subpath, e.g. a new language folder.
    for (const source of SOURCES) {
      expect.soft(targets, source).toContain(source);
    }
  });

  it('translates every validation message', () => {
    for (const [lang, strings] of byLanguage('ValidationResourceStrings')) {
      for (const [key, en] of Object.entries(resources.ValidationResourceStringsEN)) {
        expect.soft(strings[key], `${lang} ${key}`).not.toEqual(en);
      }
    }
  });

  it('translates every dock manager string', () => {
    // Translations that match English, e.g. French 'Documents'.
    const SAME_AS_EN = ['FR dock_manager_documents'];

    for (const [lang, strings] of byLanguage('ResourceStrings')) {
      for (const [key, en] of Object.entries(resources.DockManagerResourceStringsEN)) {
        const label = `${lang} ${key}`;

        if (SAME_AS_EN.includes(label)) {
          continue;
        }

        expect.soft(strings[key], label).not.toEqual(en);
      }
    }
  });

  it('names the slide alike in slide navigation', () => {
    for (const [lang, strings] of byLanguage('CarouselResourceStrings')) {
      // e.g. 'slide' in 'previous slide'
      const slide = strings.carousel_slide.toLowerCase();
      expect.soft(strings.carousel_previous_slide.toLowerCase(), lang).toContain(slide);
      expect.soft(strings.carousel_next_slide.toLowerCase(), lang).toContain(slide);
    }
  });
});
