import type { ICustomFormatOptions } from '../i18n-manager.interfaces.js';
import { BoundedMap, isoRegex, mergeOptions } from '../utils.js';
import { BaseFormatter } from './base.formatter.js';
import type { LocaleFormatter } from './locale.formatter.js';

/** Apps use a handful of zones. */
const MAX_TIME_ZONES = 64;

declare global {
  // biome-ignore lint/style/noNamespace: Intl.Locale.getWeekInfo type polyfill
  namespace Intl {
    interface Locale {
      hourCycles?: ('h11' | 'h12' | 'h23' | 'h24')[];
      getWeekInfo?(): { firstDay: 1 | 2 | 3 | 4 | 5 | 6 | 7; weekend: number[] };
    }
  }
}

/** '2-digit' when leading zeros are forced. */
type NumericStyle = 'numeric' | '2-digit';

/** Month or weekday name next to a day, e.g. Russian 'марта', or alone, e.g. 'март'. */
type NameForm = 'in-date' | 'standalone';

/** Intl name length, e.g. 'Mar', 'March', 'M'. */
type NameStyle = 'short' | 'long' | 'narrow';

/** Day period casing, e.g. 'in th. mo.' (short). */
type PeriodStyle = NameStyle | 'medium';

/** What a token read depends on besides the date. */
interface TokenContext {
  locale?: string;
  form: NameForm;
  numeric: NumericStyle;
  timeZone?: string;
}

/** How a token reads its date part, e.g. 'MMM' -> { month: 'short' } -> 'Mar'. */
interface TokenRule {
  part: Intl.DateTimeFormatPartTypes;
  options: Intl.DateTimeFormatOptions;
  /** In-date name options, e.g. Russian 'марта'. */
  inDate?: Intl.DateTimeFormatOptions;
  /** Reads a padded number; 'numeric' drops the zero, e.g. '08' -> '8'. */
  unpadNumeric?: true;
  /** Locale to read when the requested one lacks the part. */
  fallbackLocale?: string;
  /** Day period casing, e.g. 'in th. mo.'. */
  casing?: (value: string) => string;
}

const QUOTE = "'";
const ESCAPED_QUOTE = "''";

/** Has a generic day period, e.g. 'PM'. */
const PERIOD_FALLBACK_LOCALE = 'en';

/** Apps use a handful of locales. */
const MAX_LOCALES = 64;

/** A number in any digits, e.g. '3', '৩'. */
const NUMBER = /^\p{Nd}+$/u;

/** A number and its suffix, e.g. '3월' -> '3', '월'. */
const NUMBER_SUFFIX = /^(\p{Nd}+)(.*)$/u;

/**
 * Custom format pieces: escaped quote, quoted text (closing quote optional), letter run, other text.
 * e.g. "h 'o''clock' mm" -> 'h', ' ', "'o''clock'", ' ', 'mm'
 */
const CUSTOM_FORMAT_PIECES =
  /(?<quote>'')|'(?<quoted>(?:[^']|'')*)'?|(?<run>(?<letter>[A-Za-z])\k<letter>*)|(?<text>[^A-Za-z']+)/g;

/** Padded day and month in all locales. Alone, Intl gives e.g. 'III' in 'mn'. */
const NUMERIC_DATE: Intl.DateTimeFormatOptions = { year: 'numeric', month: '2-digit', day: '2-digit' };

/** Its padded second ('ss') starts with the locale zero, e.g. '05', '০৫'. Calendars and zones keep seconds. */
const ZERO_PROBE = new Date(2015, 0, 1, 0, 0, 5);

/** Pads the second in all locales. */
const PADDED_SECOND: Intl.DateTimeFormatOptions = { minute: 'numeric', second: '2-digit' };

/** Its month names differ by style, unlike March ('mars') or May ('May'). */
const MONTH_PROBE = new Date(2015, 0, 8);

/** Two letters per word, dotted when cut, e.g. 'in the morning' -> 'in th. mo.'. */
function abbreviate(value: string, toCase: (word: string) => string): string {
  return value
    .split(' ')
    .map((word) => toCase(word.substring(0, 2)) + (word.length > 2 ? '.' : ''))
    .join(' ');
}

/** e.g. 'in the morning' -> 'itm' (narrow), 'in th. mo.' (short), 'IN TH. MO.' (medium). */
const PERIOD_CASINGS: Record<PeriodStyle, (value: string) => string> = {
  narrow: (value) =>
    value
      .split(' ')
      .map((word) => word.substring(0, 1).toLocaleLowerCase())
      .join(''),
  short: (value) => abbreviate(value, (word) => word.toLocaleLowerCase()),
  medium: (value) => abbreviate(value, (word) => word.toUpperCase()),
  long: (value) => value,
};

/** e.g. 'd' and 'dd': read where Intl pads, so both show the locale digits. */
function numberRuns(part: Intl.DateTimeFormatPartTypes, options: Intl.DateTimeFormatOptions): TokenRule[] {
  return [
    { part, options, unpadNumeric: true },
    { part, options },
  ];
}

/** One to five letters: short, short, short, long, narrow, e.g. 'E' to 'EEEEE'. */
function nameRuns(rule: (style: NameStyle) => TokenRule): TokenRule[] {
  const short = rule('short');
  return [short, short, short, rule('long'), rule('narrow')];
}

/** 'y' to 'yyyyy': numeric, except 'yy'. */
function yearRuns(calendar: Intl.DateTimeFormatOptions): TokenRule[] {
  const year: TokenRule = { part: 'year', options: { ...calendar, year: 'numeric' } };
  return [year, { part: 'year', options: { ...calendar, year: '2-digit' } }, year, year, year];
}

/** e.g. 'L' from 'M' */
function withoutInDate(rules: TokenRule[]): TokenRule[] {
  return rules.map(({ inDate: _inDate, ...rule }) => rule);
}

/** Generic day period, e.g. 'PM'. */
function periodRule(style: PeriodStyle): TokenRule {
  return {
    part: 'dayPeriod',
    options: { timeStyle: 'short' },
    casing: PERIOD_CASINGS[style],
    fallbackLocale: PERIOD_FALLBACK_LOCALE,
  };
}

/** Extended day period, e.g. 'in the morning'. */
function extendedPeriodRule(style: NameStyle): TokenRule {
  return { part: 'dayPeriod', options: { dayPeriod: style }, casing: PERIOD_CASINGS[style] };
}

/** In-date names read next to a day, e.g. Russian 'марта'. */
function monthNameRule(month: NameStyle): TokenRule {
  return { part: 'month', options: { month }, inDate: { day: 'numeric', month } };
}

/** Long names from the full date, e.g. Finnish 'sunnuntai', not 'sunnuntaina'. */
function weekdayNameRule(weekday: NameStyle): TokenRule {
  const inDate: Intl.DateTimeFormatOptions =
    weekday === 'long' ? { dateStyle: 'full' } : { weekday, year: 'numeric', month: 'numeric', day: 'numeric' };

  return { part: 'weekday', options: { weekday }, inDate };
}

const PERIOD_LONG = periodRule('long');
const ZONE_SHORT: TokenRule = { part: 'timeZoneName', options: { timeZoneName: 'short' } };
const ZONE: TokenRule[] = [
  ZONE_SHORT,
  ZONE_SHORT,
  ZONE_SHORT,
  { part: 'timeZoneName', options: { timeZoneName: 'long' } },
];

const MONTH = [
  ...numberRuns('month', NUMERIC_DATE),
  monthNameRule('short'),
  monthNameRule('long'),
  monthNameRule('narrow'),
];

const WEEKDAY = nameRuns(weekdayNameRule);
const PERIOD = [PERIOD_LONG, PERIOD_LONG, periodRule('short'), periodRule('medium'), periodRule('narrow')];
const EXTENDED_PERIOD = nameRuns(extendedPeriodRule);

/**
 * Rules per pattern letter, indexed by run length, e.g. TOKENS.M[2] formats 'MMM'.
 * 'L' and 'c' are 'M' and 'E' without the in-date form.
 */
const TOKENS: Record<string, readonly TokenRule[]> = {
  G: nameRuns((era) => ({ part: 'era', options: { era } })),
  y: yearRuns({}),
  Y: yearRuns({ calendar: 'iso8601' }),
  M: MONTH,
  L: withoutInDate(MONTH),
  d: numberRuns('day', NUMERIC_DATE),
  E: WEEKDAY,
  c: withoutInDate(WEEKDAY),
  a: PERIOD,
  t: PERIOD,
  b: EXTENDED_PERIOD,
  B: EXTENDED_PERIOD,
  h: numberRuns('hour', { hour12: true, hour: '2-digit' }),
  H: numberRuns('hour', { hour12: false, hour: '2-digit' }),
  K: numberRuns('hour', { hourCycle: 'h11', hour: '2-digit' }),
  // Intl pads minutes and seconds only next to a larger field.
  m: numberRuns('minute', { hour: 'numeric', minute: '2-digit' }),
  s: numberRuns('second', PADDED_SECOND),
  S: ([1, 2, 3] as const).map(
    (digits): TokenRule => ({
      part: 'fractionalSecond',
      options: { fractionalSecondDigits: digits },
    })
  ),
  z: [...ZONE, ZONE_SHORT],
  Z: ZONE,
  O: ZONE,
};

/** Name tokens by style. */
const MONTH_NAMES: Record<NameStyle, string> = { short: 'MMM', long: 'MMMM', narrow: 'MMMMM' };
const WEEKDAY_NAMES: Record<NameStyle, string> = { short: 'EEE', long: 'EEEE', narrow: 'EEEEE' };
const ERA_NAMES: Record<NameStyle, string> = { short: 'G', long: 'GGGG', narrow: 'GGGGG' };

/** Short month names have up to three letters, e.g. 'Jan'. */
const MAX_SHORT_MONTH = 3;

/** Letters with rules. A literal word holding one needs quotes, e.g. 'de'. */
const TOKEN_LETTER = new RegExp(`[${Object.keys(TOKENS).join('')}]`);

/** e.g. 'MMM' -> TOKENS.M[2] */
function ruleOf(run: string): TokenRule | undefined {
  return TOKENS[run[0]]?.[run.length - 1];
}

/** Quotes the words a custom format reads as tokens, e.g. ' at ' -> " 'at' ", ' klo ' -> ' klo '. */
function quoteLiteral(text: string): string {
  return text.replace(/\S+/g, (word) => {
    const escaped = word.replaceAll(QUOTE, ESCAPED_QUOTE);
    return TOKEN_LETTER.test(word) ? `${QUOTE}${escaped}${QUOTE}` : escaped;
  });
}

/** For a name no single token prints, e.g. 'يناير' is the short and long name in 'ar'. */
function guessMonthStyle(value: string): NameStyle {
  return value.length <= MAX_SHORT_MONTH ? 'short' : 'long';
}

/**
 * e.g. ('ru', ['day', 'month'], { forceLeadingZero: false })
 * Names next to a day take their in-date form, e.g. 'd MMMM' -> '8 марта', 'MMMM yyyy' -> 'март 2015'.
 */
function contextOf(
  locale: string | undefined,
  parts: (string | undefined)[],
  { forceLeadingZero, timeZone }: { forceLeadingZero?: boolean; timeZone?: string }
): TokenContext {
  return {
    locale,
    form: parts.includes('day') ? 'in-date' : 'standalone',
    numeric: forceLeadingZero ? '2-digit' : 'numeric',
    timeZone,
  };
}

/** e.g. ('M', '3월') -> 'M월', ('d', '08') -> 'dd', ('d', '8') -> 'd'. */
function numberToken(letter: string, value: string, numeric: NumericStyle): string {
  const [, digits, suffix] = NUMBER_SUFFIX.exec(value) ?? ['', value, ''];
  const run = [...digits].length === 1 && numeric === 'numeric' ? letter : letter + letter;
  return run + quoteLiteral(suffix);
}

/** e.g. "''" -> "'", "'o''clock'" -> "o'clock". */
function literalOf(groups: Record<string, string | undefined>): string {
  if (groups.quote) {
    return QUOTE;
  }

  return groups.quoted?.replaceAll(ESCAPED_QUOTE, QUOTE) ?? groups.text ?? '';
}

export class DateFormatter extends BaseFormatter<Intl.DateTimeFormat, Intl.DateTimeFormatOptions> {
  /** Defaults for `formatDateCustomFormat`. `timezone` wins over `defaultOptions.timeZone`, e.g. 'UTC'. */
  public defaultCustomFormatOptions: ICustomFormatOptions = {
    forceLeadingZero: false,
    timezone: undefined,
  };
  private readonly localeFormatter: LocaleFormatter;
  /** Zone validity. Warns once per bad zone, not per cell. */
  private readonly zoneValidity = new BoundedMap<string, boolean>(MAX_TIME_ZONES);
  /** Zero digit per locale and numbering system, e.g. 'bn|' -> '০'. */
  private readonly zeros = new BoundedMap<string, string>(MAX_LOCALES);

  constructor(defaultLocale: string, localeFormatter: LocaleFormatter) {
    super(defaultLocale, Intl.DateTimeFormat);
    this.localeFormatter = localeFormatter;
  }

  /** First valid zone: requested, `defaultOptions.timeZone`, local. */
  protected override mergeDefaults(options?: Intl.DateTimeFormatOptions): Intl.DateTimeFormatOptions {
    const { timeZone: _merged, ...merged } = super.mergeDefaults(options);
    const timeZone = this.resolveTimeZone(options?.timeZone, this.defaultOptions.timeZone);

    // No key for local: Intl falls back to it, and the cache key matches calls without a zone.
    return timeZone ? { ...merged, timeZone } : merged;
  }

  /**
   * Transform string or number representation of a date time to a Date object
   * @param value Can be any string or number representation of a date, supported by the JS Date object.
   * @returns The date as a Date object.
   */
  public createDateFromValue(value: string | number): Date {
    let dateValue = value;

    // Workaround for ISO date without time or specified UTC explicitly, e.g. '2024-3-5' -> '2024-03-05T00:00:00'
    const groups = typeof value === 'string' ? isoRegex.exec(value)?.groups : undefined;
    if (groups && !groups.time && !groups.UTC) {
      const day = groups.day ? `-${groups.day.padStart(2, '0')}` : '';
      dateValue = `${groups.year}-${groups.month.padStart(2, '0')}${day}T00:00:00`;
    }

    let returnDate = new Date(dateValue);
    if (Number.isNaN(returnDate.getTime())) {
      console.warn(`Invalid date entered: ${value}`);
      returnDate = new Date(value);
    }
    return returnDate;
  }

  /**
   * Format a date object or date number using Intl.
   * @param date Date to be formatted
   * @param locale Override of the current global locale.
   * @param options Options by which to format the date.
   * @returns String representing the formatted value.
   */
  public formatDateTime(date: Date | number, locale?: string, options?: Intl.DateTimeFormatOptions): string {
    try {
      const formatter = this.getIntlFormatter(locale, options);
      return formatter.format(date);
    } catch (e) {
      console.warn(e);
    }
    return date.toString();
  }

  /**
   * Format a date object or date number using Intl.
   * @param date Date to be formatted
   * @param locale Override of the current global locale.
   * @param options Options by which to format the date.
   * @returns Array of strings representing the formatted value, separated in parts.
   */
  public formatDateTimeToParts(
    date: Date | number,
    locale?: string,
    options?: Intl.DateTimeFormatOptions
  ): Intl.DateTimeFormatPart[] {
    try {
      const formatter = this.getIntlFormatter(locale, options);
      return formatter.formatToParts(date);
    } catch (e) {
      console.warn(e);
    }
    return [];
  }

  /**
   * Format date range using Intl.DateTimeFormat
   * @param startDate Start date for range formatting
   * @param endDate End date for range formatting
   * @param locale Override of the current global locale
   * @param options Options by which to format the dates.
   * @returns String representing the formatted range of dates
   */
  public formatRange(
    startDate: Date | number,
    endDate: Date | number,
    locale?: string,
    options?: Intl.DateTimeFormatOptions
  ): string {
    try {
      const formatter = this.getIntlFormatter(locale, options);
      return formatter.formatRange(startDate, endDate);
    } catch (e) {
      console.warn(e);
    }
    return `${startDate.toString()} - ${endDate.toString()}`;
  }

  /**
   * Format date range using Intl.DateTimeFormat
   * @param startDate Start date for range formatting
   * @param endDate End date for range formatting
   * @param locale Override of the current global locale
   * @param options Options by which to format the dates.
   * @returns String representing the formatted range of dates
   */
  public formatRangeToParts(
    startDate: Date | number,
    endDate: Date | number,
    locale?: string,
    options?: Intl.DateTimeFormatOptions
  ): Intl.DateTimeFormatPart[] {
    try {
      const formatter = this.getIntlFormatter(locale, options);
      return formatter.formatRangeToParts(startDate, endDate);
    } catch (e) {
      console.warn(e);
    }
    return [];
  }

  /**
   * Get the format of a date, based on the options provided.
   * Literal words a custom format would read as tokens are quoted, e.g. `MMMM d, yyyy 'at' h:mm tt`.
   * Eras appear only next to month names, since numeric dates double as input masks.
   * If you want to get only date format, set `dateStyle` for example. For time only format set `timeStyle` or for both date and time set both `dateStyle` and `timeStyle`.
   * @param locale
   * @param dateTimeOptions
   * @returns
   */
  public getLocaleDateTimeFormat(
    locale: string,
    forceLeadingZero = false,
    dateTimeOptions?: Intl.DateTimeFormatOptions
  ): string {
    // Use any date with single digit for values so later on we can determine if the are '2-digit' or 'numeric'
    const testDate = new Date(2015, 2, 8, 1, 2, 4);
    const formatter = this.getIntlFormatter(locale, dateTimeOptions);
    const parts = formatter.formatToParts(testDate);
    const context = contextOf(
      locale,
      parts.map((part) => part.type),
      { forceLeadingZero, timeZone: dateTimeOptions?.timeZone }
    );

    // Numeric dates double as input masks, which have no era, e.g. Japanese 'H27/03/08' -> 'yy/MM/dd'.
    const hasMonthName = parts.some((part) => part.type === 'month' && !NUMBER_SUFFIX.test(part.value));

    let resultFormat = '';

    for (const part of parts) {
      switch (part.type) {
        case 'weekday':
          resultFormat += WEEKDAY_NAMES[this.nameStyle(WEEKDAY_NAMES, part.value, testDate, context) ?? 'long'];
          break;
        case 'day':
          resultFormat += numberToken('d', part.value, context.numeric);
          break;
        case 'month':
          resultFormat += this.monthToken(formatter, context);
          break;
        case 'year':
          resultFormat += part.value.length === 2 ? 'yy' : 'yyyy';
          break;
        case 'hour': {
          // Use resolved options instead of Intl.Locale, since in browser most is not actually populated for some reason
          const hourCycle = formatter.resolvedOptions().hourCycle;
          let replaceHour = 'H';
          // h24 doesn't seem to be used anywhere
          if (hourCycle === 'h11') {
            // Should be used by Japan, but it returns h12 for them.
            replaceHour = 'K';
          } else if (hourCycle === 'h12') {
            replaceHour = 'h';
          }
          resultFormat += numberToken(replaceHour, part.value, context.numeric);
          break;
        }
        case 'minute':
          resultFormat += numberToken('m', part.value, context.numeric);
          break;
        case 'second':
          resultFormat += numberToken('s', part.value, context.numeric);
          break;
        case 'dayPeriod':
          resultFormat += 'tt';
          break;
        case 'timeZoneName':
          resultFormat += part.value === this.readRule(testDate, ZONE_SHORT, context) ? 'z' : 'zzzz';
          break;
        case 'era':
          if (hasMonthName) {
            resultFormat += ERA_NAMES[this.nameStyle(ERA_NAMES, part.value, testDate, context) ?? 'short'];
          }
          break;
        case 'literal':
          resultFormat += quoteLiteral(part.value);
          break;
      }
    }
    return resultFormat;
  }

  /** The one style whose token prints `value` on `date`, e.g. 'janv.' -> 'short'. Narrow loses ties, e.g. Thai 'ม.ค.'. */
  private nameStyle(
    names: Record<NameStyle, string>,
    value: string,
    date: Date,
    context: TokenContext
  ): NameStyle | undefined {
    const matches = (Object.keys(names) as NameStyle[]).filter(
      (style) => this.readRule(date, ruleOf(names[style])!, context) === value
    );
    const styles = matches.length > 1 ? matches.filter((style) => style !== 'narrow') : matches;

    return styles.length === 1 ? styles[0] : undefined;
  }

  /** e.g. '1' -> 'M', '1월' -> 'M월', 'janv.' -> 'MMM'. */
  private monthToken(formatter: Intl.DateTimeFormat, context: TokenContext): string {
    const value = this.findDatePart(formatter.formatToParts(MONTH_PROBE), 'month') ?? '';
    if (NUMBER_SUFFIX.test(value)) {
      return numberToken('M', value, context.numeric);
    }

    return MONTH_NAMES[this.nameStyle(MONTH_NAMES, value, MONTH_PROBE, context) ?? guessMonthStyle(value)];
  }

  /**
   * Get the first day of a week numbered 1(Monday)...7(Sunday) based on the current locale or a provided one.
   * Note: There's no support for Firefox currently, so by default it returns 1.
   * @param locale Locale for which to get the day of week. Otherwise use current globally set.
   * @returns The first day of the week.
   */
  public getFirstDayOfWeek(locale?: string): number {
    const formatter = this.localeFormatter.getIntlFormatter(locale);
    return formatter.getWeekInfo ? formatter.getWeekInfo().firstDay : 1;
  }

  /**
   * Use custom formatting to format a date to match the provided strings.
   * Currently supported values are G, y, Y, m, M, L, d, E, c, a, t, b, B, h, H, K, s, S, z, Z, O.
   * A run of one letter is one token; an unlisted run prints as written, e.g. `dddd`.
   * Quoted text prints without quotes, e.g. `'at'` -> `at`, `''` -> `'`. An invalid date returns `'Invalid Date'`.
   * With a day in the format, `M` and `E` names take their in-date form, e.g. Russian `d MMMM` -> `8 марта`.
   *
   * Date:
   * E, EE, EEE, EEEE, EEEEE - shows weekday in different lengths.
   * c, cc, ccc, cccc, ccccc - same as `E`, always standalone.
   * d, dd - shows day of month in numeric (m) or 2-digit/zero padded (mm) style.
   * M, MM, MMM, MMMM, MMMMM - show month of the year as number(M, MM) or as a name (MMM, MMMM, MMMMM).
   * L, LL, LLL, LLLL, LLLLL - same as `M`, names always standalone.
   * y, yy, yyy, yyyy, yyyyy - show year in different lengths.
   * Y, YY, YYY, YYYY, YYYYY - show year in different lengths based on iso8601 calendar.
   * G, GG, GGG, GGGG, GGGGG - shows era in different lengths
   *
   * Time:
   * m, mm - shows minutes in numeric(m) or 2-digit/zero padded (mm) style.
   * h, hh - shows hour using 12h clock in numeric(m) or 2-digit/zero padded (mm) style.
   * H, HH - shows hour using 24h clock in numeric(m) or 2-digit/zero padded (mm) style.
   * K, KK - shows hour using 12h clock where midnight is 0:00 instead of 12:00 in numeric(m) or 2-digit/zero padded (mm) style.
   * s, ss - shows seconds in numeric(m) or 2-digit/zero padded (mm) style.
   * S, SS, SSS - shows fractional seconds in different fraction.
   * a, aa, aaa, aaaa, aaaaa - shows period of time in short format like a/p/am/AM/pm/PM. Alias - 't'
   * b, bb, bbb, bbbb, bbbbb - shows extended period of time like midnight, at night, noon and etc. Alias - `B`
   * z, zz, zzz, zzzz, zzzzz - shows timezone in short (z, zz, zzz, zzzzz) or long (zzzz) format. Aliases - `Z` and `O`, up to four letters
   * @param value Date to be formatted
   * @param format String containing custom strings describing how the date should be formatted
   * @param options Options for the custom formatting like locale, timezone or force 2-digits always where applicable.
   * Unset or invalid `timezone` falls back to: custom default, `defaultOptions.timeZone`, local.
   * @returns
   */
  public formatDateCustomFormat(value: Date, format: string, options?: ICustomFormatOptions): string {
    // Warns and returns 'Invalid Date'.
    if (Number.isNaN(value.getTime())) {
      return this.formatDateTime(value, options?.locale);
    }

    const { locale, forceLeadingZero } = mergeOptions(this.defaultCustomFormatOptions, options);
    const pieces = [...format.matchAll(CUSTOM_FORMAT_PIECES)].map(({ groups = {} }) => groups);
    const context = contextOf(
      locale,
      pieces.map(({ run }) => run && ruleOf(run)?.part),
      // One zone for all tokens, so 'HH' and 'z' agree. The custom default wins over `defaultOptions.timeZone`.
      { forceLeadingZero, timeZone: this.resolveTimeZone(options?.timezone, this.defaultCustomFormatOptions.timezone) }
    );

    let dateText = '';

    // e.g. "dd 'de' MM" -> 'dd', ' ', 'de', ' ', 'MM'
    for (const groups of pieces) {
      dateText += groups.run ? this.formatToken(value, groups.run, context) : literalOf(groups);
    }

    return dateText;
  }

  /** e.g. 'MMM' -> 'Mar'. A run without a rule prints as written, e.g. 'dddd'. */
  private formatToken(date: Date, token: string, context: TokenContext): string {
    const rule = ruleOf(token);
    if (!rule) {
      return token;
    }

    let value = this.readRule(date, rule, context);
    if (!value && rule.fallbackLocale) {
      value = this.readRule(date, rule, { ...context, locale: rule.fallbackLocale });
    }

    if (!value) {
      return '';
    }

    if (rule.unpadNumeric && context.numeric === 'numeric') {
      value = this.unpad(value, context);
    }

    return rule.casing ? rule.casing(value) : value;
  }

  /** In-date names fall back to standalone where they are numbers, e.g. Chinese '3月8日' keeps '三月'. */
  private readRule(date: Date, rule: TokenRule, context: TokenContext): string | undefined {
    if (context.form === 'in-date' && rule.inDate) {
      const inDate = this.readPart(date, { options: rule.inDate, part: rule.part }, context);
      if (inDate && !NUMBER.test(inDate)) {
        return inDate;
      }
    }

    return this.readPart(date, rule, context);
  }

  /** e.g. '08' -> '8', '০৮' -> '৮' */
  private unpad(value: string, context: TokenContext): string {
    const [first, ...rest] = value;
    return rest.length === 1 && first === this.zeroOf(context) ? rest[0] : value;
  }

  /** The locale zero digit, e.g. '0', '০'. */
  private zeroOf({ locale }: TokenContext): string {
    const key = `${locale ?? this.currentLocale}|${this.defaultOptions.numberingSystem ?? ''}`;
    const cached = this.zeros.get(key);
    if (cached !== undefined) {
      return cached;
    }

    const [zero = '0'] = this.readPart(ZERO_PROBE, TOKENS.s[1], { locale }) ?? '';
    this.zeros.set(key, zero);
    return zero;
  }

  /** Reads one part, e.g. 'Mar' from { part: 'month', options: { month: 'short' } }. */
  private readPart(
    date: Date,
    { options, part }: Pick<TokenRule, 'options' | 'part'>,
    { locale, timeZone }: Pick<TokenContext, 'locale' | 'timeZone'>
  ): string | undefined {
    return this.findDatePart(this.formatDateTimeToParts(date, locale, { ...options, timeZone }), part);
  }

  private findDatePart(parts: Intl.DateTimeFormatPart[], partName: string): string | undefined {
    return parts.find((part) => part.type === partName)?.value;
  }

  /** First valid zone, e.g. ('Mars/Olympus', '', 'UTC') -> 'UTC'. */
  private resolveTimeZone(...zones: (string | undefined)[]): string | undefined {
    return zones.find((zone) => zone && this.isValidTimeZone(zone));
  }

  private isValidTimeZone(zone: string): boolean {
    const cached = this.zoneValidity.get(zone);
    if (cached !== undefined) {
      return cached;
    }

    // Intl decides, e.g. 'Asia/Tokyo', '+04:30', 'UTC'.
    let valid = true;
    try {
      new Intl.DateTimeFormat(undefined, { timeZone: zone });
    } catch {
      valid = false;
      console.warn(`Invalid timezone '${zone}' for the Ignite UI components. Using the default or the local timezone.`);
    }

    this.zoneValidity.set(zone, valid);
    return valid;
  }
}
