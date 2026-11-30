import { afterEach, beforeEach, describe, expect, it, type MockInstance, onTestFinished, vi } from 'vitest';
import type { ICustomFormatOptions } from '../i18n-manager.interfaces.js';
import { normalizePartSpaces, normalizeSpaces, silenceWarn } from '../test-utils.js';
import { DateFormatter } from './date.formatter.js';
import { LocaleFormatter } from './locale.formatter.js';

describe('i18n tests', () => {
  const basicDate = new Date('12/3/2014');
  const dateTime = new Date('2014-12-03T03:24:00');
  const dateTime2 = new Date('2014-03-21T06:24:13');
  const dateTimeHourFull = new Date('2014-03-21T16:08:09');
  const localeFormatter = new LocaleFormatter('en');
  const dateFormatter = new DateFormatter('en', localeFormatter);

  describe('date formatting', () => {
    it('should get correct first date of the week per locale', () => {
      // Note: Using jsdom this will not pass
      expect(dateFormatter.getFirstDayOfWeek('en')).equal(7);
      expect(dateFormatter.getFirstDayOfWeek('bg')).equal(1);
      expect(dateFormatter.getFirstDayOfWeek('ja')).equal(7);
      expect(dateFormatter.getFirstDayOfWeek('es')).equal(1);
      expect(dateFormatter.getFirstDayOfWeek('ar')).equal(6);
    });

    it('should format basic date in the local zone when the timezone is invalid', () => {
      expect(dateFormatter.formatDateTime(basicDate, 'en', { timeZone: 'UTC+0' })).equal('12/3/2014');
    });

    it('should format range date in the local zone when the timezone is invalid', () => {
      expect(dateFormatter.formatRange(dateTime2, dateTime, 'en', { timeZone: 'UTC+0' })).equal(
        dateFormatter.formatRange(dateTime2, dateTime, 'en')
      );
    });

    it('should format basic date with default options', () => {
      expect(dateFormatter.formatDateTime(basicDate, 'en')).equal('12/3/2014');
      expect(dateFormatter.formatDateTime(basicDate, 'bg')).equal('3.12.2014 г.');
      expect(dateFormatter.formatDateTime(basicDate, 'ja')).equal('2014/12/3');
      expect(dateFormatter.formatDateTime(basicDate, 'es')).equal('3/12/2014');
      expect(dateFormatter.formatDateTime(basicDate, 'ar')).equal('3‏/12‏/2014'); // Note: Using jsdom this will not pass

      expect(dateFormatter.formatDateTime(dateTime, 'en')).equal('12/3/2014');
      expect(dateFormatter.formatDateTime(dateTime, 'bg')).equal('3.12.2014 г.');
      expect(dateFormatter.formatDateTime(dateTime, 'ja')).equal('2014/12/3');
      expect(dateFormatter.formatDateTime(dateTime, 'es')).equal('3/12/2014');
      expect(dateFormatter.formatDateTime(dateTime, 'ar')).equal('3‏/12‏/2014'); // Note: Using jsdom this will not pass
    });

    it('should format basic date time to long date per locale', () => {
      const options: Intl.DateTimeFormatOptions = {
        dateStyle: 'long',
      };
      expect(dateFormatter.formatDateTime(dateTime, 'en', options)).equal('December 3, 2014');
      expect(dateFormatter.formatDateTime(dateTime, 'bg', options)).equal('3 декември 2014 г.');
      expect(dateFormatter.formatDateTime(dateTime, 'ja', options)).equal('2014年12月3日');
      expect(dateFormatter.formatDateTime(dateTime, 'es', options)).equal('3 de diciembre de 2014');
      expect(dateFormatter.formatDateTime(dateTime, 'ar', options)).equal('3 ديسمبر 2014');
    });

    it('should format basic date time to short date time', () => {
      const options: Intl.DateTimeFormatOptions = {
        timeStyle: 'short',
        dateStyle: 'short',
      };
      expect(dateFormatter.formatDateTime(dateTime, 'en', options)).equal('12/3/14, 3:24 AM');
      expect(dateFormatter.formatDateTime(dateTime, 'bg', options)).equal('3.12.14 г., 3:24');
      expect(dateFormatter.formatDateTime(dateTime, 'ja', options)).equal('2014/12/03 3:24');
      expect(dateFormatter.formatDateTime(dateTime, 'es', options)).equal('3/12/14, 3:24');
      expect(dateFormatter.formatDateTime(dateTime, 'ar', options)).equal('3‏/12‏/2014، 3:24 ص');
    });

    it('should format basic date to short date time parts', () => {
      const options: Intl.DateTimeFormatOptions = {
        dateStyle: 'long',
      };
      expect(dateFormatter.formatDateTimeToParts(dateTime, 'en', options)).toMatchObject([
        { type: 'month', value: 'December' },
        { type: 'literal', value: ' ' },
        { type: 'day', value: '3' },
        { type: 'literal', value: ', ' },
        { type: 'year', value: '2014' },
      ]);
      expect(normalizePartSpaces(dateFormatter.formatDateTimeToParts(dateTime, 'bg', options))).toMatchObject([
        { type: 'day', value: '3' },
        { type: 'literal', value: ' ' },
        { type: 'month', value: 'декември' },
        { type: 'literal', value: ' ' },
        { type: 'year', value: '2014' },
        { type: 'literal', value: ' г.' },
      ]);
      expect(dateFormatter.formatDateTimeToParts(dateTime, 'ja', options)).toMatchObject([
        { type: 'year', value: '2014' },
        { type: 'literal', value: '年' },
        { type: 'month', value: '12' },
        { type: 'literal', value: '月' },
        { type: 'day', value: '3' },
        { type: 'literal', value: '日' },
      ]);
      expect(dateFormatter.formatDateTimeToParts(dateTime, 'es', options)).toMatchObject([
        { type: 'day', value: '3' },
        { type: 'literal', value: ' de ' },
        { type: 'month', value: 'diciembre' },
        { type: 'literal', value: ' de ' },
        { type: 'year', value: '2014' },
      ]);
      expect(dateFormatter.formatDateTimeToParts(dateTime, 'ar', options)).toMatchObject([
        { type: 'day', value: '3' },
        { type: 'literal', value: ' ' },
        { type: 'month', value: 'ديسمبر' },
        { type: 'literal', value: ' ' },
        { type: 'year', value: '2014' },
      ]);
    });

    it('should return local zone parts when formatting date time with invalid timezone', () => {
      expect(dateFormatter.formatDateTimeToParts(dateTime, 'ar', { timeZone: 'UTC+0' })).toEqual(
        dateFormatter.formatDateTimeToParts(dateTime, 'ar')
      );
    });

    it('should return local zone parts when formatting range date time with invalid timezone', () => {
      expect(dateFormatter.formatRangeToParts(dateTime, dateTime, 'ar', { timeZone: 'UTC+0' })).toEqual(
        dateFormatter.formatRangeToParts(dateTime, dateTime, 'ar')
      );
    });

    it('should get correct default date formatting for different locales', () => {
      expect(dateFormatter.getLocaleDateTimeFormat('en-US')).equal('M/d/yyyy');
      expect(dateFormatter.getLocaleDateTimeFormat('en-GB')).equal('dd/MM/yyyy');
      expect(dateFormatter.getLocaleDateTimeFormat('de')).equal('d.M.yyyy');
      expect(dateFormatter.getLocaleDateTimeFormat('ja')).equal('yyyy/M/d');
      expect(dateFormatter.getLocaleDateTimeFormat('es')).equal('d/M/yyyy');
      expect(dateFormatter.getLocaleDateTimeFormat('ar')).equal('d‏/M‏/yyyy');
    });

    it('should get correct default time formatting for different locales', () => {
      expect(normalizeSpaces(dateFormatter.getLocaleDateTimeFormat('en-US', false, { timeStyle: 'medium' }))).equal(
        'h:mm:ss tt'
      );
      expect(dateFormatter.getLocaleDateTimeFormat('en-GB', false, { timeStyle: 'medium' })).equal('HH:mm:ss');
      expect(dateFormatter.getLocaleDateTimeFormat('de', false, { timeStyle: 'medium' })).equal('HH:mm:ss');
      expect(dateFormatter.getLocaleDateTimeFormat('ja', false, { timeStyle: 'medium' })).equal('H:mm:ss');
      expect(dateFormatter.getLocaleDateTimeFormat('es', false, { timeStyle: 'medium' })).equal('H:mm:ss');
      expect(dateFormatter.getLocaleDateTimeFormat('ar', false, { timeStyle: 'medium' })).equal('h:mm:ss tt');
    });

    it('should get correct default date formatting for different locales with forced leading zero', () => {
      expect(dateFormatter.getLocaleDateTimeFormat('en-US', true)).equal('MM/dd/yyyy');
      expect(dateFormatter.getLocaleDateTimeFormat('en-GB', true)).equal('dd/MM/yyyy');
      expect(dateFormatter.getLocaleDateTimeFormat('de', true)).equal('dd.MM.yyyy');
      expect(dateFormatter.getLocaleDateTimeFormat('ja', true)).equal('yyyy/MM/dd');
      expect(dateFormatter.getLocaleDateTimeFormat('es', true)).equal('dd/MM/yyyy');
      expect(dateFormatter.getLocaleDateTimeFormat('ar', true)).equal('dd‏/MM‏/yyyy');
    });

    it('should get correct default time formatting for different locales with forced leading zero', () => {
      expect(normalizeSpaces(dateFormatter.getLocaleDateTimeFormat('en-US', true, { timeStyle: 'medium' }))).equal(
        'hh:mm:ss tt'
      );
      expect(dateFormatter.getLocaleDateTimeFormat('en-GB', true, { timeStyle: 'medium' })).equal('HH:mm:ss');
      expect(dateFormatter.getLocaleDateTimeFormat('de', true, { timeStyle: 'medium' })).equal('HH:mm:ss');
      expect(dateFormatter.getLocaleDateTimeFormat('ja', true, { timeStyle: 'medium' })).equal('HH:mm:ss');
      expect(dateFormatter.getLocaleDateTimeFormat('es', true, { timeStyle: 'medium' })).equal('HH:mm:ss');
      expect(dateFormatter.getLocaleDateTimeFormat('ar', true, { timeStyle: 'medium' })).equal('hh:mm:ss tt');
    });

    it('should get correct date formatting for different locales', () => {
      expect(dateFormatter.getLocaleDateTimeFormat('en-US', false, { dateStyle: 'short' })).equal('M/d/yy');
      expect(dateFormatter.getLocaleDateTimeFormat('en-GB', false, { dateStyle: 'short' })).equal('dd/MM/yyyy');
      expect(dateFormatter.getLocaleDateTimeFormat('de', false, { dateStyle: 'short' })).equal('dd.MM.yy');
      expect(dateFormatter.getLocaleDateTimeFormat('ja', false, { dateStyle: 'short' })).equal('yyyy/MM/dd');
      expect(dateFormatter.getLocaleDateTimeFormat('es', false, { dateStyle: 'short' })).equal('d/M/yy');
      expect(dateFormatter.getLocaleDateTimeFormat('ar', false, { dateStyle: 'short' })).equal('d‏/M‏/yyyy');

      expect(dateFormatter.getLocaleDateTimeFormat('en-US', false, { dateStyle: 'medium' })).equal('MMM d, yyyy');
      expect(dateFormatter.getLocaleDateTimeFormat('en-GB', false, { dateStyle: 'medium' })).equal('d MMM yyyy');
      expect(dateFormatter.getLocaleDateTimeFormat('de', false, { dateStyle: 'medium' })).equal('dd.MM.yyyy');
      expect(dateFormatter.getLocaleDateTimeFormat('ja', false, { dateStyle: 'medium' })).equal('yyyy/MM/dd');
      expect(dateFormatter.getLocaleDateTimeFormat('es', false, { dateStyle: 'medium' })).equal('d MMM yyyy');
      expect(dateFormatter.getLocaleDateTimeFormat('ar', false, { dateStyle: 'medium' })).equal('dd‏/MM‏/yyyy');

      expect(dateFormatter.getLocaleDateTimeFormat('en-US', false, { dateStyle: 'long' })).equal('MMMM d, yyyy');
      expect(dateFormatter.getLocaleDateTimeFormat('en-GB', false, { dateStyle: 'long' })).equal('d MMMM yyyy');
      expect(dateFormatter.getLocaleDateTimeFormat('de', false, { dateStyle: 'long' })).equal('d. MMMM yyyy');
      expect(dateFormatter.getLocaleDateTimeFormat('ja', false, { dateStyle: 'long' })).equal('yyyy年M月d日');
      expect(dateFormatter.getLocaleDateTimeFormat('es', false, { dateStyle: 'long' })).equal("d 'de' MMMM 'de' yyyy");
      expect(dateFormatter.getLocaleDateTimeFormat('ar', false, { dateStyle: 'long' })).equal('d MMMM yyyy');

      expect(dateFormatter.getLocaleDateTimeFormat('en-US', false, { dateStyle: 'full' })).equal('EEEE, MMMM d, yyyy');
      expect(dateFormatter.getLocaleDateTimeFormat('en-GB', false, { dateStyle: 'full' })).equal('EEEE, d MMMM yyyy');
      expect(dateFormatter.getLocaleDateTimeFormat('de', false, { dateStyle: 'full' })).equal('EEEE, d. MMMM yyyy');
      expect(dateFormatter.getLocaleDateTimeFormat('ja', false, { dateStyle: 'full' })).equal('yyyy年M月d日EEEE');
      expect(dateFormatter.getLocaleDateTimeFormat('es', false, { dateStyle: 'full' })).equal(
        "EEEE, d 'de' MMMM 'de' yyyy"
      );
      expect(dateFormatter.getLocaleDateTimeFormat('ar', false, { dateStyle: 'full' })).equal('EEEE، d MMMM yyyy');
    });

    it('should get correct time formatting for different locales', () => {
      expect(normalizeSpaces(dateFormatter.getLocaleDateTimeFormat('en-US', false, { timeStyle: 'short' }))).equal(
        'h:mm tt'
      );
      expect(dateFormatter.getLocaleDateTimeFormat('en-GB', false, { timeStyle: 'short' })).equal('HH:mm');
      expect(dateFormatter.getLocaleDateTimeFormat('de', false, { timeStyle: 'short' })).equal('HH:mm');
      expect(dateFormatter.getLocaleDateTimeFormat('ja', false, { timeStyle: 'short' })).equal('H:mm');
      expect(dateFormatter.getLocaleDateTimeFormat('es', false, { timeStyle: 'short' })).equal('H:mm');
      expect(dateFormatter.getLocaleDateTimeFormat('ar', false, { timeStyle: 'short' })).equal('h:mm tt');

      expect(normalizeSpaces(dateFormatter.getLocaleDateTimeFormat('en-US', false, { timeStyle: 'medium' }))).equal(
        'h:mm:ss tt'
      );
      expect(dateFormatter.getLocaleDateTimeFormat('en-GB', false, { timeStyle: 'medium' })).equal('HH:mm:ss');
      expect(dateFormatter.getLocaleDateTimeFormat('de', false, { timeStyle: 'medium' })).equal('HH:mm:ss');
      expect(dateFormatter.getLocaleDateTimeFormat('ja', false, { timeStyle: 'medium' })).equal('H:mm:ss');
      expect(dateFormatter.getLocaleDateTimeFormat('es', false, { timeStyle: 'medium' })).equal('H:mm:ss');
      expect(dateFormatter.getLocaleDateTimeFormat('ar', false, { timeStyle: 'medium' })).equal('h:mm:ss tt');

      expect(normalizeSpaces(dateFormatter.getLocaleDateTimeFormat('en-US', false, { timeStyle: 'long' }))).equal(
        'h:mm:ss tt z'
      );
      expect(dateFormatter.getLocaleDateTimeFormat('en-GB', false, { timeStyle: 'long' })).equal('HH:mm:ss z');
      expect(dateFormatter.getLocaleDateTimeFormat('de', false, { timeStyle: 'long' })).equal('HH:mm:ss z');
      expect(dateFormatter.getLocaleDateTimeFormat('ja', false, { timeStyle: 'long' })).equal('H:mm:ss z');
      expect(dateFormatter.getLocaleDateTimeFormat('es', false, { timeStyle: 'long' })).equal('H:mm:ss z');
      expect(dateFormatter.getLocaleDateTimeFormat('ar', false, { timeStyle: 'long' })).equal('h:mm:ss tt z');

      expect(normalizeSpaces(dateFormatter.getLocaleDateTimeFormat('en-US', false, { timeStyle: 'full' }))).equal(
        'h:mm:ss tt zzzz'
      );
      expect(dateFormatter.getLocaleDateTimeFormat('en-GB', false, { timeStyle: 'full' })).equal('HH:mm:ss zzzz');
      expect(dateFormatter.getLocaleDateTimeFormat('de', false, { timeStyle: 'full' })).equal('HH:mm:ss zzzz');
      expect(dateFormatter.getLocaleDateTimeFormat('ja', false, { timeStyle: 'full' })).equal('H時mm分ss秒 zzzz');
      expect(dateFormatter.getLocaleDateTimeFormat('es', false, { timeStyle: 'full' })).equal('H:mm:ss (zzzz)');
      expect(dateFormatter.getLocaleDateTimeFormat('ar', false, { timeStyle: 'full' })).equal('h:mm:ss tt zzzz');
    });

    it('should get correct date time formatting for different locales', () => {
      expect(
        normalizeSpaces(
          dateFormatter.getLocaleDateTimeFormat('en-US', false, { dateStyle: 'short', timeStyle: 'short' })
        )
      ).equal('M/d/yy, h:mm tt');
      expect(dateFormatter.getLocaleDateTimeFormat('en-GB', false, { dateStyle: 'short', timeStyle: 'short' })).equal(
        'dd/MM/yyyy, HH:mm'
      );
      expect(dateFormatter.getLocaleDateTimeFormat('ja', false, { dateStyle: 'short', timeStyle: 'short' })).equal(
        'yyyy/MM/dd H:mm'
      );

      expect(
        normalizeSpaces(
          dateFormatter.getLocaleDateTimeFormat('en-US', false, { dateStyle: 'medium', timeStyle: 'medium' })
        )
      ).equal('MMM d, yyyy, h:mm:ss tt');
      expect(dateFormatter.getLocaleDateTimeFormat('en-GB', false, { dateStyle: 'medium', timeStyle: 'medium' })).equal(
        'd MMM yyyy, HH:mm:ss'
      );
      expect(dateFormatter.getLocaleDateTimeFormat('ja', false, { dateStyle: 'medium', timeStyle: 'medium' })).equal(
        'yyyy/MM/dd H:mm:ss'
      );

      expect(
        normalizeSpaces(dateFormatter.getLocaleDateTimeFormat('en-US', false, { dateStyle: 'long', timeStyle: 'long' }))
      ).equal("MMMM d, yyyy 'at' h:mm:ss tt z");
      expect(dateFormatter.getLocaleDateTimeFormat('en-GB', false, { dateStyle: 'long', timeStyle: 'long' })).equal(
        "d MMMM yyyy 'at' HH:mm:ss z"
      );
      expect(dateFormatter.getLocaleDateTimeFormat('ja', false, { dateStyle: 'long', timeStyle: 'long' })).equal(
        'yyyy年M月d日 H:mm:ss z'
      );

      expect(
        normalizeSpaces(dateFormatter.getLocaleDateTimeFormat('en-US', false, { dateStyle: 'full', timeStyle: 'full' }))
      ).equal("EEEE, MMMM d, yyyy 'at' h:mm:ss tt zzzz");
      expect(dateFormatter.getLocaleDateTimeFormat('en-GB', false, { dateStyle: 'full', timeStyle: 'full' })).equal(
        "EEEE, d MMMM yyyy 'at' HH:mm:ss zzzz"
      );
      expect(dateFormatter.getLocaleDateTimeFormat('ja', false, { dateStyle: 'full', timeStyle: 'full' })).equal(
        'yyyy年M月d日EEEE H時mm分ss秒 zzzz'
      );
    });

    it('should quote only the literal words a custom format reads as tokens', () => {
      // '13 h 02'
      expect(dateFormatter.getLocaleDateTimeFormat('fr-CA', false, { timeStyle: 'short' })).equal("HH 'h' mm");

      // '8.3.2015 klo 13.02'
      const numeric: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'numeric', year: 'numeric' };
      expect(
        dateFormatter.getLocaleDateTimeFormat('fi', false, { ...numeric, hour: 'numeric', minute: 'numeric' })
      ).equal('d.M.yyyy klo H.mm');
    });

    it('should tell the month style by its name', () => {
      // 'mar.', 'márc.'
      expect(dateFormatter.getLocaleDateTimeFormat('pt', false, { dateStyle: 'medium' })).equal("d 'de' MMM 'de' yyyy");
      expect(dateFormatter.getLocaleDateTimeFormat('hu', false, { dateStyle: 'medium' })).equal('yyyy. MMM d.');

      // March is 'mars' in both styles.
      expect(dateFormatter.getLocaleDateTimeFormat('fr', false, { dateStyle: 'medium' })).equal('d MMM yyyy');
      expect(dateFormatter.getLocaleDateTimeFormat('fr', false, { dateStyle: 'long' })).equal('d MMMM yyyy');

      // '3월'
      expect(dateFormatter.getLocaleDateTimeFormat('ko', false, { dateStyle: 'long' })).equal('yyyy년 M월 d일');
    });

    it('should tell the weekday style by its name', () => {
      const options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' };
      expect(dateFormatter.getLocaleDateTimeFormat('en-US', false, options)).equal('EEE, MMM d');
      expect(dateFormatter.getLocaleDateTimeFormat('en-US', false, { dateStyle: 'full' })).equal('EEEE, MMMM d, yyyy');
    });

    it('should read names that match two styles as the wider one', () => {
      // Thai 'ม.ค.' is short and narrow.
      expect(dateFormatter.getLocaleDateTimeFormat('th', false, { dateStyle: 'medium' })).equal('d MMM yyyy');
    });

    it('should keep the era next to month names', () => {
      // 'วันอาทิตย์ที่ 8 มีนาคม พ.ศ. 2558'
      expect(dateFormatter.getLocaleDateTimeFormat('th', false, { dateStyle: 'full' })).equal('EEEEที่ d MMMM G yyyy');
      expect(dateFormatter.getLocaleDateTimeFormat('en-u-ca-buddhist', false, { dateStyle: 'medium' })).equal(
        'MMM d, yyyy G'
      );

      // Numeric dates double as input masks, e.g. 'H27/3/8'.
      expect(dateFormatter.getLocaleDateTimeFormat('ja-JP-u-ca-japanese', true, { dateStyle: 'short' })).equal(
        'yy/MM/dd'
      );
    });

    it('should pick a style for names that styles share', () => {
      // Arabic 'الأحد' and 'يناير', German 'n. Chr.' are short and long.
      expect(dateFormatter.getLocaleDateTimeFormat('ar', false, { weekday: 'short' })).equal('EEEE');
      expect(dateFormatter.getLocaleDateTimeFormat('ar', false, { month: 'short' })).equal('MMMM');
      const era: Intl.DateTimeFormatOptions = { era: 'short', year: 'numeric', month: 'long', day: 'numeric' };
      expect(dateFormatter.getLocaleDateTimeFormat('de', false, era)).equal('d. MMMM yyyy G');
    });

    it('should read the zone name in the requested zone', () => {
      // e.g. 'EST' for 'America/New_York', not the long name
      const options: Intl.DateTimeFormatOptions = { timeStyle: 'long', timeZone: 'America/New_York' };
      expect(normalizeSpaces(dateFormatter.getLocaleDateTimeFormat('en-US', false, options))).equal('h:mm:ss tt z');
    });

    it('should escape quotes in quoted literal words', () => {
      // No locale has one yet, e.g. "1 o'clock".
      const parts: Intl.DateTimeFormatPart[] = [
        { type: 'hour', value: '1' },
        { type: 'literal', value: " o'clock" },
      ];
      const formatToParts = vi.spyOn(Intl.DateTimeFormat.prototype, 'formatToParts').mockReturnValueOnce(parts);
      onTestFinished(() => formatToParts.mockRestore());

      const format = dateFormatter.getLocaleDateTimeFormat('en-US', false, { hour: 'numeric' });
      expect(format).equal("h 'o''clock'");
      expect(dateFormatter.formatDateCustomFormat(new Date(2015, 2, 8, 1), format, { locale: 'en-US' })).equal(
        "1 o'clock"
      );
    });

    it('should read numbers in the locale digits', () => {
      // '৮/৩/১৫', '১:০২ PM'
      expect(dateFormatter.getLocaleDateTimeFormat('bn', false, { dateStyle: 'short' })).equal('d/M/yy');
      expect(dateFormatter.getLocaleDateTimeFormat('bn', false, { timeStyle: 'short' })).equal('h:mm tt');
    });
  });

  describe('custom date formatting', () => {
    it('should return the format for unknown one', () => {
      expect(dateFormatter.formatDateCustomFormat(dateTime, 'jjj')).equal('jjj');
    });

    it('should format era', () => {
      let format = 'GG';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('AD');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('сл.Хр.');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('西暦');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('d. C.');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('م');

      format = 'GGGG';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('Anno Domini');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('след Христа');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('西暦');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('después de Cristo');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('ميلادي');

      format = 'GGGGG';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('A');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('сл.Хр.');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('AD');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('d. C.');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('م');
    });

    it('should format year', () => {
      let format = 'yy';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('14');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('14');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('14');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('14');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('14');

      format = 'yyyy';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('2014');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('2014');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('2014');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('2014');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('2014');
    });

    it('should format iso year', () => {
      let format = 'YY';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('14');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('14');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('14');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('14');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('14');

      format = 'YYYY';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('2014');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('2014');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('2014');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('2014');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('2014');
    });

    it('should format month', () => {
      let format = 'M';
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'en' })).equal('3');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'bg' })).equal('3');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'ja' })).equal('3');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'es' })).equal('3');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'ar' })).equal('3');

      format = 'MM';
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'en' })).equal('03');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'bg' })).equal('03');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'ja' })).equal('03');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'es' })).equal('03');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'ar' })).equal('03');

      format = 'MMM';
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'en' })).equal('Mar');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'bg' })).equal('03');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'ja' })).equal('3');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'es' })).equal('mar');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'ar' })).equal('مارس');

      format = 'MMMM';
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'en' })).equal('March');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'bg' })).equal('март');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'ja' })).equal('3');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'es' })).equal('marzo');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'ar' })).equal('مارس');

      format = 'MMMMM';
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'en' })).equal('M');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'bg' })).equal('03');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'ja' })).equal('3');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'es' })).equal('M');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'ar' })).equal('م');
    });

    it('should format day', () => {
      let format = 'd';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('3');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('3');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('3');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('3');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('3');

      format = 'dd';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('03');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('03');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('03');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('03');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('03');
    });

    it('should format week day', () => {
      let format = 'c';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('Wed');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('ср');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('水');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('mié');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('الأربعاء');

      format = 'cc';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('Wed');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('ср');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('水');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('mié');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('الأربعاء');

      format = 'cccc';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('Wednesday');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('сряда');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('水曜日');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('miércoles');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('الأربعاء');

      format = 'ccccc';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('W');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('с');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('水');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('X');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('ر');
    });

    it('should format period of the day', () => {
      let format = 'a';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('ص');

      format = 'aa';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('ص');

      format = 'aaa';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('am');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('am');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('am');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('am');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('ص');

      format = 'aaaa';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('ص');

      format = 'aaaaa';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('a');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('a');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('a');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('a');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('ص');
    });

    it('should format period of the day', () => {
      let format = 't';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('ص');

      format = 'tt';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('ص');

      format = 'ttt';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('am');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('am');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('am');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('am');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('ص');

      format = 'tttt';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('AM');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('ص');

      format = 'ttttt';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('a');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('a');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('a');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('a');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('ص');
    });

    it('should format extended period of the day', () => {
      let format = 'b';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('in th. mo.');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('пр. но.');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('夜中');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('de la ma.');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('فج.');

      format = 'bbbb';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('in the morning');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('през нощта');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('夜中');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('de la madrugada');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('في الصباح');

      format = 'bbbbb';
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'en' })).equal('itm');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'bg' })).equal('пн');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ja' })).equal('夜');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'es' })).equal('dlm');
      expect(dateFormatter.formatDateCustomFormat(dateTime, format, { locale: 'ar' })).equal('ف');
    });

    it('should format hour in 0-12 time format', () => {
      let format = 'h';
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'en' })).equal('4');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'bg' })).equal('4');
      //expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ja' })).equal("4");
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'es' })).equal('4');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ar' })).equal('4');

      format = 'hh';
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'en' })).equal('04');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'bg' })).equal('04');
      //expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ja' })).equal("04");
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'es' })).equal('04');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ar' })).equal('04');
    });

    it('should format hour in 0-24 time format', () => {
      let format = 'H';
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'en-US' })).equal('16');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'en-GB' })).equal('16');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'bg' })).equal('16');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ja' })).equal('16');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'es' })).equal('16');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ar' })).equal('16');

      format = 'HH';
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'en-US' })).equal('16');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'en-GB' })).equal('16');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'bg' })).equal('16');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ja' })).equal('16');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'es' })).equal('16');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ar' })).equal('16');
    });

    it('should format hours at midnight correctly', () => {
      const date = new Date('2014-03-21T00:08:09');
      expect(dateFormatter.formatDateCustomFormat(date, 'h')).equal('12');
      expect(dateFormatter.formatDateCustomFormat(date, 'H')).equal('0');
      expect(dateFormatter.formatDateCustomFormat(date, 'K', { locale: 'ja' })).equal('0');

      expect(dateFormatter.formatDateCustomFormat(date, 'hh')).equal('12');
      expect(dateFormatter.formatDateCustomFormat(date, 'HH')).equal('00');
      expect(dateFormatter.formatDateCustomFormat(date, 'KK', { locale: 'ja' })).equal('00');
    });

    it('should format minutes', () => {
      let format = 'm';
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'en' })).equal('24');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'bg' })).equal('24');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'ja' })).equal('24');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'es' })).equal('24');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'ar' })).equal('24');

      format = 'mm';
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'en' })).equal('24');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'bg' })).equal('24');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'ja' })).equal('24');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'es' })).equal('24');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'ar' })).equal('24');

      format = 'm';
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'en' })).equal('8');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'bg' })).equal('8');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ja' })).equal('8');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'es' })).equal('8');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ar' })).equal('8');

      format = 'mm';
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'en' })).equal('08');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'bg' })).equal('08');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ja' })).equal('08');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'es' })).equal('08');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ar' })).equal('08');
    });

    it('should format seconds', () => {
      let format = 's';
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'en' })).equal('13');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'bg' })).equal('13');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'ja' })).equal('13');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'es' })).equal('13');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'ar' })).equal('13');

      format = 'ss';
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'en' })).equal('13');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'bg' })).equal('13');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'ja' })).equal('13');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'es' })).equal('13');
      expect(dateFormatter.formatDateCustomFormat(dateTime2, format, { locale: 'ar' })).equal('13');

      format = 's';
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'en' })).equal('9');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'bg' })).equal('9');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ja' })).equal('9');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'es' })).equal('9');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ar' })).equal('9');

      format = 'ss';
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'en' })).equal('09');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'bg' })).equal('09');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ja' })).equal('09');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'es' })).equal('09');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ar' })).equal('09');
    });

    it('should format fractional seconds', () => {
      let format = 'S';
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'en' })).equal('0');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'bg' })).equal('0');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ja' })).equal('0');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'es' })).equal('0');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ar' })).equal('0');

      format = 'SS';
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'en' })).equal('00');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'bg' })).equal('00');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ja' })).equal('00');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'es' })).equal('00');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ar' })).equal('00');

      format = 'SSS';
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'en' })).equal('000');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'bg' })).equal('000');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ja' })).equal('000');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'es' })).equal('000');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ar' })).equal('000');
    });

    it('should format short format timezone', () => {
      let format = 'z';
      expect(
        dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'en', timezone: 'Etc/GMT+1' })
      ).equal('GMT-1');
      expect(
        dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'bg', timezone: 'Etc/GMT+1' })
      ).equal('Гринуич-1');
      expect(
        dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ja', timezone: 'Etc/GMT+1' })
      ).equal('GMT-1');
      expect(
        dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'es', timezone: 'Etc/GMT+1' })
      ).equal('GMT-1');
      expect(
        dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ar', timezone: 'Etc/GMT+1' })
      ).equal('غرينتش-1');

      format = 'zzzz';
      expect(
        dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'en', timezone: 'Etc/GMT+1' })
      ).equal('GMT-01:00');
      expect(
        dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'bg', timezone: 'Etc/GMT+1' })
      ).equal('Гринуич-01:00');
      expect(
        dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ja', timezone: 'Etc/GMT+1' })
      ).equal('GMT-01:00');
      expect(
        dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'es', timezone: 'Etc/GMT+1' })
      ).equal('GMT-01:00');
      expect(
        dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'ar', timezone: 'Etc/GMT+1' })
      ).equal('غرينتش-01:00');
    });

    // Host zone: TEST_TIME_ZONE in vitest.config.ts (Asia/Kolkata, +05:30).
    describe('timezone', () => {
      const instant = new Date('2021-01-01T18:00:00Z');
      const format = 'yyyy-MM-dd HH:mm z';
      const locale = 'en-US';
      const local = '2021-01-01 23:30 GMT+5:30';
      const utc = '2021-01-01 18:00 UTC';
      const tokyo = '2021-01-02 03:00 GMT+9';
      const utcZone = 'UTC';
      const tokyoZone = 'Asia/Tokyo';
      const invalidZone = 'Mars/Olympus';
      const unsetZoneOptions: ICustomFormatOptions[] = [{}, { timezone: undefined }, { timezone: '' }];

      // Predefined short time, e.g. '6:00 PM'.
      const short = (timeZone?: string) =>
        normalizeSpaces(formatter.formatDateTime(instant, locale, { timeStyle: 'short', timeZone }));

      let formatter: DateFormatter;
      let warn: MockInstance;

      // Specs mutate defaults.
      beforeEach(() => {
        formatter = new DateFormatter('en', localeFormatter);
        warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      });

      afterEach(() => {
        warn.mockRestore();
      });

      it('should render all custom tokens in the local zone when no timezone is set', () => {
        for (const options of unsetZoneOptions) {
          expect(formatter.formatDateCustomFormat(instant, format, { locale, ...options })).equal(local);
        }

        expect(warn).not.toHaveBeenCalled();
      });

      it('should render all custom tokens in the requested timezone', () => {
        const timezone = tokyoZone;

        expect(formatter.formatDateCustomFormat(instant, format, { locale, timezone })).equal(tokyo);
        expect(formatter.formatDateCustomFormat(instant, 'EEEE h a', { locale, timezone })).equal('Saturday 3 AM');
      });

      it('should accept UTC offsets as custom format timezone', () => {
        const expected = '2021-01-01 22:30 GMT+4:30';

        expect(formatter.formatDateCustomFormat(instant, format, { locale, timezone: '+04:30' })).equal(expected);
        expect(formatter.formatDateCustomFormat(instant, format, { locale, timezone: '+0430' })).equal(expected);
      });

      it('should fall back to the custom format default timezone', () => {
        formatter.defaultCustomFormatOptions.timezone = utcZone;

        for (const options of unsetZoneOptions) {
          expect(formatter.formatDateCustomFormat(instant, format, { locale, ...options })).equal(utc);
        }
      });

      it('should fall back to the formatter default timezone', () => {
        formatter.defaultOptions.timeZone = utcZone;

        expect(formatter.formatDateCustomFormat(instant, format, { locale })).equal(utc);
      });

      it('should prefer the custom format default over the formatter default timezone', () => {
        formatter.defaultOptions.timeZone = tokyoZone;
        formatter.defaultCustomFormatOptions.timezone = utcZone;

        expect(formatter.formatDateCustomFormat(instant, format, { locale })).equal(utc);
      });

      it('should fall back past an invalid timezone and warn once per zone', () => {
        formatter.defaultCustomFormatOptions.timezone = utcZone;

        expect(formatter.formatDateCustomFormat(instant, format, { locale, timezone: invalidZone })).equal(utc);
        expect(formatter.formatDateCustomFormat(instant, format, { locale, timezone: invalidZone })).equal(utc);
        expect(warn).toHaveBeenCalledOnce();
      });

      it('should fall back past an invalid timezone to the formatter default', () => {
        formatter.defaultOptions.timeZone = tokyoZone;

        expect(formatter.formatDateCustomFormat(instant, format, { locale, timezone: invalidZone })).equal(tokyo);
      });

      it('should render in the local zone when every timezone is invalid', () => {
        formatter.defaultOptions.timeZone = 'Venus/Maxwell';
        formatter.defaultCustomFormatOptions.timezone = 'Pluto/Sputnik';

        expect(formatter.formatDateCustomFormat(instant, format, { locale, timezone: invalidZone })).equal(local);
        expect(warn).toHaveBeenCalledTimes(3);
      });

      it('should not let undefined custom format options override the defaults', () => {
        formatter.defaultCustomFormatOptions.forceLeadingZero = true;

        expect(formatter.formatDateCustomFormat(instant, 'd', { locale, forceLeadingZero: undefined })).equal('01');
      });

      it('should fall back to the formatter default timezone on predefined formats', () => {
        formatter.defaultOptions.timeZone = utcZone;

        expect(short(invalidZone)).equal('6:00 PM');
        expect(short('')).equal('6:00 PM');
        expect(warn).toHaveBeenCalledOnce();
      });

      it('should render predefined formats in the local zone when the default timezone is unset or invalid', () => {
        for (const timeZone of ['', invalidZone]) {
          formatter.defaultOptions.timeZone = timeZone;

          expect(short()).equal('11:30 PM');
          expect(formatter.getLocaleDateTimeFormat(locale)).equal('M/d/yyyy');
        }

        expect(warn).toHaveBeenCalledOnce();
      });

      it('should keep the toString fallback for invalid options other than timezone', () => {
        const options = { dateStyle: 'bogus' } as unknown as Intl.DateTimeFormatOptions;

        expect(formatter.formatDateTime(instant, locale, options)).equal(instant.toString());
      });
    });

    it('should format combination of single cases', () => {
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, "'ex:' h:mm bbb GGG")).equal(
        'ex: 4:08 in th. af. AD'
      );
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, "'ex:' hh:mm bbb GGG")).equal(
        'ex: 04:08 in th. af. AD'
      );
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, "'ex:' HH:mm bbb GGG")).equal(
        'ex: 16:08 in th. af. AD'
      );
    });

    it('should format five letter year and zone runs like the documented ones', () => {
      expect(dateFormatter.formatDateCustomFormat(dateTime, 'yyyyy', { locale: 'en' })).equal('2014');
      expect(dateFormatter.formatDateCustomFormat(dateTime, 'YYYYY', { locale: 'en' })).equal('2014');
      expect(
        dateFormatter.formatDateCustomFormat(dateTimeHourFull, 'zzzzz', { locale: 'en', timezone: 'Etc/GMT+1' })
      ).equal('GMT-1');
    });

    it('should print a run longer than its token as written', () => {
      // 'dddd' is not 'dd' twice.
      for (const format of ['dddd', 'HHH', 'SSSS', 'EEEEEE', 'cccccc', 'ZZZZZ']) {
        expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, format, { locale: 'en' }), format).equal(format);
      }
    });

    it('should print quoted text without its quotes', () => {
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, "h 'at' m")).equal('4 at 8');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, "h 'o''clock'")).equal("4 o'clock");
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, "''")).equal("'");
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, "h 'unterminated")).equal('4 unterminated');
    });

    it('should print month names in their in-date form next to a day', () => {
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, 'd MMMM yyyy', { locale: 'ru' })).equal(
        '21 марта 2014'
      );
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, 'MMMM yyyy', { locale: 'ru' })).equal('март 2014');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, 'd. MMMM', { locale: 'cs' })).equal('21. března');

      // Chinese '3月21日' has no name.
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, 'd MMMM', { locale: 'zh-Hans' })).equal('21 三月');

      // 'L' is always standalone.
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, 'd LLLL', { locale: 'ru' })).equal('21 март');
    });

    it('should print weekday names in their in-date form next to a day', () => {
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, 'EEEE, d', { locale: 'lv' })).equal(
        'piektdiena, 21'
      );
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, 'EEEE', { locale: 'lv' })).equal('Piektdiena');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, 'EEE, d.', { locale: 'de' })).equal('Fr., 21.');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, 'EEE', { locale: 'de' })).equal('Fr');

      // 'c' is always standalone.
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, 'cccc, d', { locale: 'lv' })).equal(
        'Piektdiena, 21'
      );
    });

    it('should print day and month numbers plainly', () => {
      // Alone, Intl gives Irish '03', Lithuanian '03' days, Mongolian 'III'.
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, 'M', { locale: 'ga' })).equal('3');
      expect(dateFormatter.formatDateCustomFormat(dateTime, 'd', { locale: 'lt' })).equal('3');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, 'M', { locale: 'mn' })).equal('3');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, 'MM', { locale: 'mn' })).equal('03');
      expect(dateFormatter.formatDateCustomFormat(dateTime, 'd/M', { locale: 'bn' })).equal('৩/১২');
    });

    it('should pad minutes and seconds with the locale digits', () => {
      // Not '0৮'
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, 'mm:ss', { locale: 'bn' })).equal('০৮:০৯');
      expect(
        dateFormatter.formatDateCustomFormat(dateTimeHourFull, 'm:s', { locale: 'bn', forceLeadingZero: true })
      ).equal('০৮:০৯');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, 'mm:ss', { locale: 'en' })).equal('08:09');
    });

    it('should drop the locale zero of a numeric hour', () => {
      // Not '০৩'
      expect(dateFormatter.formatDateCustomFormat(dateTime, 'H', { locale: 'bn' })).equal('৩');
      expect(dateFormatter.formatDateCustomFormat(dateTime, 'HH', { locale: 'bn' })).equal('০৩');
    });

    it('should print week tokens as written without a warning', () => {
      const warn = silenceWarn();

      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, 'w')).equal('w');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, 'ww')).equal('ww');
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, 'W')).equal('W');
      expect(warn).not.toHaveBeenCalled();
    });

    it('should return empty string on empty format', () => {
      expect(dateFormatter.formatDateCustomFormat(dateTimeHourFull, '')).equal('');
    });

    it('should return the invalid date text like formatDateTime does', () => {
      const warn = silenceWarn();

      for (const format of ['dd/MM/yyyy', 'GG', 'h:mm tt', 'z']) {
        expect(dateFormatter.formatDateCustomFormat(new Date('invalid'), format), format).equal('Invalid Date');
      }

      expect(warn).toHaveBeenCalled();
    });
  });

  describe('locale formats', () => {
    // Single digits tell 'd' from 'dd', the afternoon 'h' from 'H', January short from long months.
    const DATES = [new Date(2015, 2, 8, 13, 2, 4), new Date(2015, 0, 8, 13, 2, 4)];
    // Plus other digits (bn), in-date names (cs), lone number quirks (mn) and eras (th).
    const LOCALES = [
      ...['en-US', 'en-GB', 'de', 'fr', 'fr-CA', 'bg', 'ja', 'ko', 'zh-Hans', 'pt', 'es', 'hu', 'nb', 'tr'],
      ...['bn', 'fa', 'mr', 'my', 'ne'],
      ...['cs', 'pl', 'ru', 'uk', 'ca', 'fi', 'lv'],
      ...['ga', 'lt', 'mn', 'th'],
    ];
    const STYLES = ['short', 'medium', 'long', 'full'] as const;

    // e.g. { label: 'de date-time long', locale: 'de', options: { dateStyle, timeStyle } }
    const cases = LOCALES.flatMap((locale) =>
      STYLES.flatMap((style) => [
        { label: `${locale} date ${style}`, locale, options: { dateStyle: style } },
        { label: `${locale} time ${style}`, locale, options: { timeStyle: style } },
        { label: `${locale} date-time ${style}`, locale, options: { dateStyle: style, timeStyle: style } },
      ])
    );

    it('should reproduce the style they come from', () => {
      for (const { label, locale, options } of cases) {
        // e.g. 'M/d/yy, h:mm tt' -> '3/8/15, 1:02 PM'
        const format = dateFormatter.getLocaleDateTimeFormat(locale, false, options);

        for (const date of DATES) {
          const custom = dateFormatter.formatDateCustomFormat(date, format, { locale });
          const predefined = dateFormatter.formatDateTime(date, locale, options);
          expect
            .soft(normalizeSpaces(custom), `${label} ${date.toDateString()}: ${format}`)
            .equal(normalizeSpaces(predefined));
        }
      }
    });
  });

  describe('other', () => {
    it('should create dates from ISO string correctly', () => {
      // Initially in UTC timezone by default
      let dateString = '2025-01-01';
      let expectedUTCDate = new Date(dateString);
      let expectedConverted = dateFormatter.createDateFromValue(dateString);

      // The timezone of the machine. For UTC+0 would be 0
      const timeZoneOffsetMin = expectedUTCDate.getTimezoneOffset() * 1000 * 60;
      // Value for zero hour check. If the timezone offset is 0, switch it to something else so it still does not equal
      const zeroHourExUTC = timeZoneOffsetMin === 0 ? 1 : 0;

      // Result should be in local timezone but it's not, so there's difference
      expect(expectedUTCDate.getHours()).not.toEqual(zeroHourExUTC);
      expect(expectedConverted.getHours()).toEqual(0);
      expect(expectedConverted.getTime() - expectedUTCDate.getTime()).equal(timeZoneOffsetMin);

      dateString = '2025-01-01T00:00Z';
      expectedUTCDate = new Date(dateString);
      expectedConverted = dateFormatter.createDateFromValue(dateString);
      expect(expectedUTCDate.getHours()).not.toEqual(zeroHourExUTC);
      expect(expectedConverted.getHours()).not.toEqual(zeroHourExUTC);
      expect(expectedConverted.getTime() - expectedUTCDate.getTime()).equal(0);

      dateString = '2025-01-01T00:00:00Z';
      expectedUTCDate = new Date(dateString);
      expectedConverted = dateFormatter.createDateFromValue(dateString);
      expect(expectedUTCDate.getHours()).not.toEqual(zeroHourExUTC);
      expect(expectedConverted.getHours()).not.toEqual(zeroHourExUTC);
      expect(expectedConverted.getTime() - expectedUTCDate.getTime()).equal(0);

      dateString = '2025-01-01T00:00+00:00';
      expectedUTCDate = new Date(dateString);
      expectedConverted = dateFormatter.createDateFromValue(dateString);
      expect(expectedUTCDate.getHours()).not.toEqual(zeroHourExUTC);
      expect(expectedConverted.getHours()).not.toEqual(zeroHourExUTC);
      expect(expectedConverted.getTime() - expectedUTCDate.getTime()).equal(0);

      dateString = '2025-01';
      expectedUTCDate = new Date(dateString);
      expectedConverted = dateFormatter.createDateFromValue(dateString);
      // Result should be in local timezone but it's not, so there's difference
      expect(expectedUTCDate.getHours()).not.toEqual(zeroHourExUTC);
      expect(expectedConverted.getHours()).toEqual(0);
      expect(expectedConverted.getTime() - expectedUTCDate.getTime()).equal(timeZoneOffsetMin);

      dateString = '2025-01T00:00Z';
      expectedUTCDate = new Date(dateString);
      expectedConverted = dateFormatter.createDateFromValue(dateString);
      expect(expectedUTCDate.getHours()).not.toEqual(zeroHourExUTC);
      expect(expectedConverted.getHours()).not.toEqual(zeroHourExUTC);
      expect(expectedConverted.getTime() - expectedUTCDate.getTime()).equal(0);

      dateString = '2025-01T00:00:00Z';
      expectedUTCDate = new Date(dateString);
      expectedConverted = dateFormatter.createDateFromValue(dateString);
      expect(expectedUTCDate.getHours()).not.toEqual(zeroHourExUTC);
      expect(expectedConverted.getHours()).not.toEqual(zeroHourExUTC);
      expect(expectedConverted.getTime() - expectedUTCDate.getTime()).equal(0);

      dateString = '2025-01T00:00+00:00';
      expectedUTCDate = new Date(dateString);
      expectedConverted = dateFormatter.createDateFromValue(dateString);
      expect(expectedUTCDate.getHours()).not.toEqual(zeroHourExUTC);
      expect(expectedConverted.getHours()).not.toEqual(zeroHourExUTC);
      expect(expectedConverted.getTime() - expectedUTCDate.getTime()).equal(0);

      dateString = '2025-01T00:00:00+00:00';
      expectedUTCDate = new Date(dateString);
      expectedConverted = dateFormatter.createDateFromValue(dateString);
      expect(expectedUTCDate.getHours()).not.toEqual(zeroHourExUTC);
      expect(expectedConverted.getHours()).not.toEqual(zeroHourExUTC);
      expect(expectedConverted.getTime() - expectedUTCDate.getTime()).equal(0);

      // Initially in local timezone
      dateString = '2025-01-01T00:00:00';
      let expectedLocalTime = new Date(dateString);
      expectedConverted = dateFormatter.createDateFromValue(dateString);
      expect(expectedLocalTime.getHours()).toEqual(0);
      expect(expectedConverted.getHours()).toEqual(0);
      expect(expectedConverted.getTime() - expectedLocalTime.getTime()).equal(0);

      dateString = '2025-01-01T00:00:00.000';
      expectedLocalTime = new Date(dateString);
      expectedConverted = dateFormatter.createDateFromValue(dateString);
      expect(expectedLocalTime.getHours()).toEqual(0);
      expect(expectedConverted.getHours()).toEqual(0);
      expect(expectedConverted.getTime() - expectedLocalTime.getTime()).equal(0);

      dateString = '2025-01T00:00:00';
      expectedLocalTime = new Date(dateString);
      expectedConverted = dateFormatter.createDateFromValue(dateString);
      expect(expectedLocalTime.getHours()).toEqual(0);
      expect(expectedConverted.getHours()).toEqual(0);
      expect(expectedConverted.getTime() - expectedLocalTime.getTime()).equal(0);

      dateString = '2025-01T00:00:00.000';
      expectedLocalTime = new Date(dateString);
      expectedConverted = dateFormatter.createDateFromValue(dateString);
      expect(expectedLocalTime.getHours()).toEqual(0);
      expect(expectedConverted.getHours()).toEqual(0);
      expect(dateFormatter.createDateFromValue(dateString).getTime() - expectedLocalTime.getTime()).equal(0);
    });

    it('should create dates from invalid ISO string correctly', () => {
      // Initially in UTC timezone by default
      let dateString = '2025-01-1';
      let expectedUTCDate = new Date(dateString);
      let expectedConverted = dateFormatter.createDateFromValue(dateString);

      // Result should be in local timezone, so should be equal(for some reason)
      expect(expectedConverted.getHours() - expectedUTCDate.getHours()).toEqual(0);
      expect(expectedConverted.getTime() - expectedUTCDate.getTime()).equal(0);

      dateString = '2025-01-1T00:00Z';
      expectedUTCDate = new Date(dateString);
      expectedConverted = dateFormatter.createDateFromValue(dateString);
      expect(expectedUTCDate.getTime()).toBeNaN();
      expect(expectedUTCDate).toEqual(expectedUTCDate); // Both should be invalid and all UTC dates with time

      dateString = '2025-1';
      expectedUTCDate = new Date(dateString);
      expectedConverted = dateFormatter.createDateFromValue(dateString);
      // Result should be in local timezone, so should be equal(for some reason)
      expect(expectedConverted.getHours() - expectedUTCDate.getHours()).toEqual(0);
      expect(expectedConverted.getTime() - expectedUTCDate.getTime()).equal(0);

      dateString = '2025-1-1';
      expectedUTCDate = new Date(dateString);
      expectedConverted = dateFormatter.createDateFromValue(dateString);
      expect(expectedConverted.getHours() - expectedUTCDate.getHours()).toEqual(0);
      expect(expectedConverted.getTime() - expectedUTCDate.getTime()).equal(0);

      dateString = '2025-1-01';
      expectedUTCDate = new Date(dateString);
      expectedConverted = dateFormatter.createDateFromValue(dateString);
      expect(expectedConverted.getHours() - expectedUTCDate.getHours()).toEqual(0);
      expect(expectedConverted.getTime() - expectedUTCDate.getTime()).equal(0);
    });

    it('should create dates from other regular valid string formats', () => {
      let dateString = 'January 1, 2025';
      let expectedUTCDate = new Date(dateString);
      let expectedConverted = dateFormatter.createDateFromValue(dateString);

      // Result should be in local timezone but it's not, so there's difference
      expect(expectedUTCDate.getHours()).toEqual(0);
      expect(expectedConverted.getHours()).toEqual(0);
      expect(expectedConverted.getTime() - expectedUTCDate.getTime()).equal(0);

      dateString = 'January 1, 2025 00:00';
      expectedUTCDate = new Date(dateString);
      expectedConverted = dateFormatter.createDateFromValue(dateString);
      expect(expectedUTCDate.getHours()).toEqual(0);
      expect(expectedConverted.getHours()).toEqual(0);
      expect(expectedConverted.getTime() - expectedUTCDate.getTime()).equal(0);

      // The timezone of the machine. For UTC+0 would be 0
      const timeZoneOffsetMin = expectedUTCDate.getTimezoneOffset() * 1000 * 60;
      // Value for zero hour check. If the timezone offset is 0, switch it to something else so it still does not equal
      const zeroHourExUTC = timeZoneOffsetMin === 0 ? 1 : 0;

      dateString = 'January 1, 2025 00:00 UTC';
      expectedUTCDate = new Date(dateString);
      expectedConverted = dateFormatter.createDateFromValue(dateString);
      expect(expectedUTCDate.getHours()).not.toEqual(zeroHourExUTC);
      expect(expectedConverted.getHours()).not.toEqual(zeroHourExUTC);
      expect(expectedConverted.getTime() - expectedUTCDate.getTime()).equal(0);
    });
  });
});
