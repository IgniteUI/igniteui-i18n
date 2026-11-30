# Ignite UI Internationalization (i18n) Core

This package contains i18n core utilities used across the Ignite UI components ranging from resources handling to Intl implementations related to formatting of dates, numbers and strings.

## Usage

Install the modules:

```
npm install igniteui-i18n-core --save
```

> **Note**: If you are using `typescript`, minimum version required is `5.5.2`, due to missing `Intl` types in older versions.

## Public API:

|name|description|properties|
|--|--|---|
| registerI18n | Register resources globally | resourceStrings: object, lang?: string |
| setCurrentI18n | Set global locale |lang: string (ex: "en", "bg", etc) | |
| getCurrentI18n | Get global locale set |  |
| getCurrentResourceStrings | Gets the resources for the current locale | |
| getDateFormatter | Gets the Intl.DateTimeFormat implementation | |
| getDisplayNamesFormatter | Gets the Intl.DisplayNames implementation | |
| getI18nManager | Gets the global resource manager that is based on locale | |
| getNumberFormatter | Gets the Intl.NumberFormat implementation | |

## Behavior changes since 2.0.0

Custom date formats (`formatDateCustomFormat()`) follow LDML more closely:

- A run of one letter is one token. Unsupported runs show as written, e.g. `dddd`.
- Quoted text shows without its quotes, e.g. `h 'at' mm` -> `1 at 02`.
- With a day in the format, month and weekday names take their in-date form, e.g. Russian `d MMMM` -> `8 марта`. `L` and `c` stay standalone.
- `d` and `M` show plain numbers in every locale, in the locale digits.

`getLocaleDateTimeFormat()` returns formats that `formatDateCustomFormat()` reproduces: words it would read as tokens are quoted, e.g. `MMMM d, yyyy 'at' h:mm tt`. Date input masks built from it change for some locales with other digits than Latin, and for Canadian French times.

See [CHANGELOG.md](https://github.com/IgniteUI/igniteui-i18n/blob/master/CHANGELOG.md) for the full list.

## Breaking changes in 2.0.0

Formatters are created on first use, so bundles that only use resource strings drop the formatter code. `getI18nManager()` no longer exposes them:

| Removed | Use instead |
|--|--|
| `getI18nManager().dateFormatter` | `getDateFormatter()` |
| `getI18nManager().numberFormatter` | `getNumberFormatter()` |
| `getI18nManager().displayNamesFormatter` | `getDisplayNamesFormatter()` |

`registerI18n()` with an invalid locale tag registers to `en-US`, as documented, instead of the current locale.
