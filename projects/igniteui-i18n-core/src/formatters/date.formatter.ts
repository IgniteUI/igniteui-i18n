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

/** Intl style of a numeric token, e.g. 'd'. '2-digit' when leading zeros are forced. */
type NumericStyle = 'numeric' | '2-digit';

/** Casing of a day period, e.g. 'in the morning' -> 'in th. mo.' (short). */
type PeriodStyle = 'narrow' | 'short' | 'medium' | 'long';

/** How a token reads its date part, e.g. 'MMM' -> { month: 'short' } -> 'Mar'. */
interface TokenRule {
  options: (numeric: NumericStyle) => Intl.DateTimeFormatOptions;
  part: Intl.DateTimeFormatPartTypes;
  /** Adjusts the part's value, e.g. '08' -> '8'. */
  adjust?: (value: string, numeric: NumericStyle) => string;
  /** Reads the part in this locale when the requested one lacks it, e.g. a generic day period. */
  fallbackLocale?: string;
}

const QUOTE = "'";
const ESCAPED_QUOTE = "''";

/** Has a generic day period, e.g. 'AM', for locales that lack one. */
const PERIOD_FALLBACK_LOCALE = 'en';

/**
 * Pieces of a custom format: an escaped quote, quoted text (closing quote optional), a run of one letter, other text.
 * e.g. "h 'o''clock' mm" -> 'h', ' ', "'o''clock'", ' ', 'mm'
 */
const CUSTOM_FORMAT_PIECES =
  /(?<quote>'')|'(?<quoted>(?:[^']|'')*)'?|(?<run>(?<letter>[A-Za-z])\k<letter>*)|(?<text>[^A-Za-z']+)/g;

/** Day period cased per style, e.g. 'in the morning' -> 'itm' (narrow), 'in th. mo.' (short), 'IN TH. MO.' (medium). */
const PERIOD_CASINGS: Record<PeriodStyle, (value: string) => string> = {
  narrow: (value) =>
    value
      .split(' ')
      .map((word) => word.substring(0, 1).toLocaleLowerCase())
      .join(''),
  short: (value) =>
    value
      .split(' ')
      .map((word) => word.substring(0, 2).toLocaleLowerCase() + (word.length > 2 ? '.' : ''))
      .join(' '),
  medium: (value) =>
    value
      .split(' ')
      .map((word) => word.substring(0, 2).toUpperCase() + (word.length > 2 ? '.' : ''))
      .join(' '),
  long: (value) => value,
};

/** Pads to two digits, e.g. '5' -> '05'. Intl skips it for '2-digit' minutes and seconds in some locales. */
const padTwoDigits = (value: string) => value.padStart(2, '0');

/** A rule whose options ignore forced leading zeros, e.g. { era: 'short' }. */
function fixedRule(part: Intl.DateTimeFormatPartTypes, options: Intl.DateTimeFormatOptions): TokenRule {
  return { part, options: () => options };
}

/** 'h' and 'hh' for a clock, e.g. { hour12: true }. A single digit hour drops its zero, e.g. '08' -> '8'. */
function hourRules(clock: Intl.DateTimeFormatOptions): TokenRule[] {
  const dropZero = (value: string, numeric: NumericStyle) =>
    numeric === 'numeric' && value.length === 2 && value.startsWith('0') ? value[1] : value;

  return [
    { part: 'hour', options: (numeric) => ({ ...clock, hour: numeric }), adjust: dropZero },
    fixedRule('hour', { ...clock, hour: '2-digit' }),
  ];
}

/** 'm' and 'mm' for minutes or seconds. '2-digit' always pads, e.g. '5' -> '05'. */
function paddedRules(part: 'minute' | 'second'): TokenRule[] {
  const options = (style: NumericStyle): Intl.DateTimeFormatOptions =>
    part === 'minute' ? { minute: style } : { second: style };
  const padForced = (value: string, numeric: NumericStyle) => (numeric === '2-digit' ? padTwoDigits(value) : value);

  return [
    { part, options, adjust: padForced },
    { part, options: () => options('2-digit'), adjust: padTwoDigits },
  ];
}

/** Generic day period, e.g. 'PM'. Falls back to English for locales without one. */
function periodRule(style: PeriodStyle): TokenRule {
  return {
    part: 'dayPeriod',
    options: () => ({ timeStyle: 'short' }),
    adjust: PERIOD_CASINGS[style],
    fallbackLocale: PERIOD_FALLBACK_LOCALE,
  };
}

/** Extended day period, e.g. 'in the morning'. */
function extendedPeriodRule(style: 'narrow' | 'short' | 'long'): TokenRule {
  return { part: 'dayPeriod', options: () => ({ dayPeriod: style }), adjust: PERIOD_CASINGS[style] };
}

const ERA_SHORT = fixedRule('era', { era: 'short' });
const YEAR = fixedRule('year', { year: 'numeric' });
const ISO_YEAR = fixedRule('year', { year: 'numeric', calendar: 'iso8601' });
const WEEKDAY_SHORT = fixedRule('weekday', { weekday: 'short' });
const ZONE_SHORT = fixedRule('timeZoneName', { timeZoneName: 'short' });
const ZONE_LONG = fixedRule('timeZoneName', { timeZoneName: 'long' });
const PERIOD_LONG = periodRule('long');
const EXTENDED_PERIOD_SHORT = extendedPeriodRule('short');

const MONTH: TokenRule[] = [
  { part: 'month', options: (numeric) => ({ month: numeric }) },
  fixedRule('month', { month: '2-digit' }),
  fixedRule('month', { month: 'short' }),
  fixedRule('month', { month: 'long' }),
  fixedRule('month', { month: 'narrow' }),
];

const WEEKDAY: TokenRule[] = [
  WEEKDAY_SHORT,
  WEEKDAY_SHORT,
  WEEKDAY_SHORT,
  fixedRule('weekday', { weekday: 'long' }),
  fixedRule('weekday', { weekday: 'narrow' }),
];

const PERIOD: TokenRule[] = [PERIOD_LONG, PERIOD_LONG, periodRule('short'), periodRule('medium'), periodRule('narrow')];

const EXTENDED_PERIOD: TokenRule[] = [
  EXTENDED_PERIOD_SHORT,
  EXTENDED_PERIOD_SHORT,
  EXTENDED_PERIOD_SHORT,
  extendedPeriodRule('long'),
  extendedPeriodRule('narrow'),
];

const ZONE: TokenRule[] = [ZONE_SHORT, ZONE_SHORT, ZONE_SHORT, ZONE_LONG];

/**
 * Rules per pattern letter, indexed by run length, e.g. TOKENS.M[2] formats 'MMM'.
 * A run without a rule prints as written, e.g. 'dddd'. See `formatDateCustomFormat` for the token list.
 */
const TOKENS: Record<string, readonly TokenRule[]> = {
  G: [ERA_SHORT, ERA_SHORT, ERA_SHORT, fixedRule('era', { era: 'long' }), fixedRule('era', { era: 'narrow' })],
  y: [YEAR, fixedRule('year', { year: '2-digit' }), YEAR, YEAR, YEAR],
  Y: [ISO_YEAR, fixedRule('year', { year: '2-digit', calendar: 'iso8601' }), ISO_YEAR, ISO_YEAR, ISO_YEAR],
  M: MONTH,
  L: MONTH,
  d: [{ part: 'day', options: (numeric) => ({ day: numeric }) }, fixedRule('day', { day: '2-digit' })],
  E: WEEKDAY,
  c: WEEKDAY,
  a: PERIOD,
  t: PERIOD,
  b: EXTENDED_PERIOD,
  B: EXTENDED_PERIOD,
  h: hourRules({ hour12: true }),
  H: hourRules({ hour12: false }),
  K: hourRules({ hourCycle: 'h11' }),
  m: paddedRules('minute'),
  s: paddedRules('second'),
  S: [
    fixedRule('fractionalSecond', { fractionalSecondDigits: 1 }),
    fixedRule('fractionalSecond', { fractionalSecondDigits: 2 }),
    fixedRule('fractionalSecond', { fractionalSecondDigits: 3 }),
  ],
  z: [...ZONE, ZONE_SHORT],
  Z: ZONE,
  O: ZONE,
};

/** Text of a literal piece, e.g. "''" -> "'", "'o''clock'" -> "o'clock", ' - ' -> ' - '. */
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
    // Single digit values are 'numeric' unless forced, e.g. 'd' for '8' and 'dd' for '08'.
    const numeric = (token: string, value: string) => (value.length === 1 && !forceLeadingZero ? token : token + token);
    let resultFormat = '';

    for (const part of formatter.formatToParts(testDate)) {
      switch (part.type) {
        case 'weekday':
          resultFormat += 'EEEE';
          break;
        case 'day':
          resultFormat += numeric('d', part.value);
          break;
        case 'month': {
          const valueLength = part.value.length;
          if (Number.parseInt(part.value, 10)) {
            resultFormat += numeric('M', part.value);
          } else if (1 < valueLength && valueLength < 4) {
            resultFormat += 'MMM';
          } else if (valueLength >= 4) {
            resultFormat += 'MMMM';
          } else if (valueLength === 1) {
            // Possibly not used by anyone by default
            resultFormat += 'MMMMM';
          }
          break;
        }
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
          replaceHour += part.value.length === 1 && forceLeadingZero ? replaceHour : '';
          resultFormat += part.value.replaceAll(/\d/g, replaceHour);
          break;
        }
        case 'minute':
          resultFormat += numeric('m', part.value);
          break;
        case 'second':
          resultFormat += numeric('s', part.value);
          break;
        case 'dayPeriod':
          resultFormat += 'tt';
          break;
        case 'timeZoneName': {
          const shortParts = this.getIntlFormatter(locale, {
            timeZoneName: 'short',
          }).formatToParts(testDate);
          const shortTimezone = this.findDatePart(shortParts, 'timeZoneName');
          resultFormat += part.value === shortTimezone ? 'z' : 'zzzz';
          break;
        }
        case 'literal':
          resultFormat += part.value;
          break;
      }
    }
    return resultFormat;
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
   * A run of one letter is one token. A run not listed prints as written, e.g. `dddd`.
   * Quoted text prints without its quotes, e.g. `'at'` -> `at`, `''` -> `'`.
   * An invalid date returns `'Invalid Date'`, like `formatDateTime`.
   *
   * Date:
   * c, cc, ccc, cccc, ccccc - shows weekday in different lengths. Alias - `E`
   * d, dd - shows day of month in numeric (m) or 2-digit/zero padded (mm) style.
   * M, MM, MMM, MMMM, MMMMM - show month of the year as number(M, MM) or as a name (MMM, MMMM, MMMMM). Alias - `L`.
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

    // Custom default wins over `defaultOptions.timeZone`.
    const formatOptions = {
      ...mergeOptions(this.defaultCustomFormatOptions, options),
      timezone: this.resolveTimeZone(options?.timezone, this.defaultCustomFormatOptions.timezone),
    };

    let dateText = '';

    // Format one piece at a time, e.g. "dd 'de' MM" -> 'dd', ' ', 'de', ' ', 'MM'.
    for (const { groups = {} } of format.matchAll(CUSTOM_FORMAT_PIECES)) {
      dateText += groups.run ? this.formatToken(value, groups.run, formatOptions) : literalOf(groups);
    }

    return dateText;
  }

  /** Formats one token, e.g. 'MMM' -> 'Mar'. A run without a rule prints as written, e.g. 'dddd'. */
  private formatToken(date: Date, token: string, formatOptions: ICustomFormatOptions): string {
    const rule = TOKENS[token[0]]?.[token.length - 1];
    if (!rule) {
      return token;
    }

    const numeric: NumericStyle = formatOptions.forceLeadingZero ? '2-digit' : 'numeric';
    // Same zone for every token, so 'HH' and 'z' agree.
    const options = { ...rule.options(numeric), timeZone: formatOptions.timezone };

    let value = this.findDatePart(this.formatDateTimeToParts(date, formatOptions.locale, options), rule.part);
    if (!value && rule.fallbackLocale) {
      value = this.findDatePart(this.formatDateTimeToParts(date, rule.fallbackLocale, options), rule.part);
    }

    if (!value) {
      return '';
    }

    return rule.adjust ? rule.adjust(value, numeric) : value;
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
