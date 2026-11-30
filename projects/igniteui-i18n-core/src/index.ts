export * from './i18n/EN/index.js';
export type * from './i18n/interfaces/action-strip.interface.js';
export type * from './i18n/interfaces/banner.interface.js';
export type * from './i18n/interfaces/calendar.interface.js';
export type * from './i18n/interfaces/carousel.interface.js';
export type * from './i18n/interfaces/chat.interface.js';
export type * from './i18n/interfaces/chip.interface.js';
export type * from './i18n/interfaces/color-picker.interface.js';
export type * from './i18n/interfaces/combo.interface.js';
export type * from './i18n/interfaces/copy-to-clipboard.interface.js';
export type * from './i18n/interfaces/date-picker.interface.js';
export type * from './i18n/interfaces/date-range-picker.interface.js';
export type * from './i18n/interfaces/dialog.interface.js';
export type * from './i18n/interfaces/dock-manager.interface.js';
export type * from './i18n/interfaces/file-input.interface.js';
export type * from './i18n/interfaces/grid.interface.js';
export type * from './i18n/interfaces/list.interface.js';
export type * from './i18n/interfaces/number-input.interface.js';
export type * from './i18n/interfaces/paginator.interface.js';
export type * from './i18n/interfaces/query-builder.interface.js';
export type * from './i18n/interfaces/resources.interface.js';
export type * from './i18n/interfaces/speech-to-text.interface.js';
export type * from './i18n/interfaces/splitter.interface.js';
export type * from './i18n/interfaces/tile.interface.js';
export type * from './i18n/interfaces/time-picker.interface.js';
export type * from './i18n/interfaces/tooltip.interface.js';
export type * from './i18n/interfaces/tree.interface.js';
export type * from './i18n/interfaces/validation.interface.js';
export type {
  ICustomFormatOptions,
  IResourceChangeEventArgs,
  PrefixedResourceStrings,
} from './i18n-manager.interfaces.js';
export {
  getCurrentI18n,
  getCurrentResourceStrings,
  getDateFormatter,
  getDisplayNamesFormatter,
  getI18nManager,
  getNumberFormatter,
  registerI18n,
  setCurrentI18n,
} from './i18n-manager.js';
export { extendResources, GRID_PREFIX, IGX_PREFIX, prefixResource } from './utils.js';
