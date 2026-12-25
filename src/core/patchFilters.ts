import { PatchDnaSummary } from './patchMetadata';

export type FilterField = 'source' | 'model' | 'amp' | 'fx' | 'category';

export interface FilterChip {
  id: string;
  field: FilterField;
  value: string;
  exclude: boolean;
}

export type SortKey = 'slot' | 'name' | 'category';
export type SortDir = 'asc' | 'desc';

export const SOURCE_FILTER_OPTIONS = [
  'PCM 1',
  'PCM 2',
  'Modeling',
  'Normal PU',
  'Alt Tuning',
] as const;

export const FX_FILTER_OPTIONS = [
  'MOD',
  'MFX',
  'Delay',
  'Reverb',
  'Chorus',
  'EQ',
] as const;

export const FILTER_FIELD_LABELS: Readonly<Record<FilterField, string>> = {
  source: 'Source',
  model: 'Model',
  amp: 'AMP',
  fx: 'FX',
  category: 'Category',
};

const FAVORITES_STORAGE_KEY = 'gr55-studio:favorites:v1';

export function getPatchFavKey(patch: {
  id: string;
  userIndex?: number;
  presetIndex?: number;
  category?: string;
}): string {
  if (typeof patch.userIndex === 'number') return `user:${patch.userIndex}`;
  if (typeof patch.presetIndex === 'number') return `preset:${patch.presetIndex}`;
  return patch.id;
}

export function loadFavorites(): string[] {
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveFavorites(keys: Iterable<string>): void {
  try {
    window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(Array.from(keys)));
  } catch {
    // ignore storage quota errors
  }
}

export function parseSearchQuery(query: string): {
  includeTerms: string[];
  excludeTerms: string[];
} {
  const includeTerms: string[] = [];
  const excludeTerms: string[] = [];
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  for (const tok of tokens) {
    if (tok.startsWith('-') && tok.length > 1) {
      excludeTerms.push(tok.slice(1));
    } else if (tok !== '-') {
      includeTerms.push(tok);
    }
  }
  return { includeTerms, excludeTerms };
}

function matchChip(
  field: FilterField,
  value: string,
  category: string | undefined,
  dna: PatchDnaSummary | null
): boolean {
  if (field === 'category') return category === value;
  if (!dna) return false;

  switch (field) {
    case 'source':
      if (value === 'PCM 1') return dna.hasPcm1;
      if (value === 'PCM 2') return dna.hasPcm2;
      if (value === 'Modeling') return dna.hasModeling;
      if (value === 'Normal PU') return dna.hasNormalPu;
      if (value === 'Alt Tuning') return dna.hasAltTuning;
      return false;
    case 'model':
      return dna.hasModeling && dna.modelingShort === value;
    case 'amp':
      return dna.hasAmp && dna.ampName === value;
    case 'fx':
      if (value === 'MOD') return dna.hasMod;
      if (value === 'MFX') return dna.hasMfx;
      if (value === 'Delay') return dna.fxTags.includes('DLY');
      if (value === 'Reverb') return dna.fxTags.includes('REV');
      if (value === 'Chorus') return dna.fxTags.includes('CHO');
      if (value === 'EQ') return dna.fxTags.includes('EQ');
      return false;
  }
}

export interface FilterablePatchItem {
  name: string;
  bankLabel: string;
  category?: string;
  note?: string;
  sourceFile?: string;
  dna: PatchDnaSummary | null;
  isFavorite?: boolean;
}

export function compilePatchFilter(
  query: string,
  chips: FilterChip[],
  onlyFavorites: boolean
): (item: FilterablePatchItem) => boolean {
  const { includeTerms, excludeTerms } = parseSearchQuery(query);
  const hasSearch = includeTerms.length > 0 || excludeTerms.length > 0;

  const grouped: Array<{ field: FilterField; includes: FilterChip[]; excludes: FilterChip[] }> = [];
  if (chips.length > 0) {
    const fields: FilterField[] = ['category', 'source', 'model', 'amp', 'fx'];
    for (const field of fields) {
      const fieldChips = chips.filter((c) => c.field === field);
      if (fieldChips.length === 0) continue;
      grouped.push({
        field,
        includes: fieldChips.filter((c) => !c.exclude),
        excludes: fieldChips.filter((c) => c.exclude),
      });
    }
  }

  return (item: FilterablePatchItem): boolean => {
    if (onlyFavorites && !item.isFavorite) return false;

    if (hasSearch) {
      const haystack = [
        item.name,
        item.bankLabel,
        item.category ?? '',
        item.note ?? '',
        item.sourceFile ?? '',
        item.dna?.searchText ?? '',
      ]
        .join(' ')
        .toLowerCase();

      for (const term of includeTerms) {
        if (!haystack.includes(term)) return false;
      }
      for (const term of excludeTerms) {
        if (haystack.includes(term)) return false;
      }
    }

    for (const { field, includes, excludes } of grouped) {
      if (includes.length > 0) {
        const anyIncludedMatch = includes.some((c) =>
          matchChip(field, c.value, item.category, item.dna)
        );
        if (!anyIncludedMatch) return false;
      }
      for (const exc of excludes) {
        if (matchChip(field, exc.value, item.category, item.dna)) return false;
      }
    }

    return true;
  };
}

export function matchesPatchFilters(
  item: FilterablePatchItem,
  query: string,
  chips: FilterChip[],
  onlyFavorites: boolean
): boolean {
  return compilePatchFilter(query, chips, onlyFavorites)(item);
}
