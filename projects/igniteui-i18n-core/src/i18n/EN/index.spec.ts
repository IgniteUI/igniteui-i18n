/// <reference types="vite/client" />
import { describe, expect, expectTypeOf, it } from 'vitest';
import type { IResourceStrings } from '../interfaces/resources.interface.js';
import * as catalog from './index.js';

type Strings = Record<string, string>;

// Resource group files, e.g. './combo-resources.ts'.
const GROUP_FILES = import.meta.glob<Record<string, Strings>>('./*-resources.ts', { eager: true });

/** Every key of every export, e.g. 'combo_empty_message'. */
type CatalogKey = { [N in keyof typeof catalog]: keyof (typeof catalog)[N] }[keyof typeof catalog];

describe('English language catalog', () => {
  it('lists every resource group file', () => {
    const groups = Object.keys(catalog)
      .filter((name) => name !== 'ResourceStringsEN')
      .sort();
    const fileExports = Object.values(GROUP_FILES)
      .flatMap((exports) => Object.keys(exports))
      .sort();

    expect(groups).toEqual(fileExports);
  });

  it('merges every resource group', () => {
    // A key in two groups fails too: one group would override the other.
    const groupKeys = Object.values(GROUP_FILES)
      .flatMap((exports) => Object.values(exports))
      .flatMap((strings) => Object.keys(strings))
      .sort();

    expect(Object.keys(catalog.ResourceStringsEN).sort()).toEqual(groupKeys);
  });

  it('types every resource group in IResourceStrings', () => {
    // Fails `npm run typecheck`, e.g. for a group missing from the `IResourceStrings` extends.
    expectTypeOf<Exclude<CatalogKey, keyof IResourceStrings>>().toBeNever();
  });
});
