import type { ComboboxItem, OptionsFilter } from '@mantine/core';

/** Lowercase and strip accents so "durer" finds "Dürer" and "naive" finds "Naïve". */
export const fold = (s: string) =>
  s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

/**
 * Accent-insensitive filter that matches any word prefix ("gogh" → Vincent van Gogh)
 * and ranks names that start with the search above mid-name matches.
 */
export const foldedFilter: OptionsFilter = ({ options, search, limit }) => {
  const q = fold(search);
  if (!q) return options.slice(0, limit);
  const starts: ComboboxItem[] = [];
  const words: ComboboxItem[] = [];
  const contains: ComboboxItem[] = [];
  for (const o of options as ComboboxItem[]) {
    const label = fold(o.label);
    if (label.startsWith(q)) starts.push(o);
    else if (label.split(/[\s\-'.]+/).some((w) => w.startsWith(q))) words.push(o);
    else if (label.includes(q)) contains.push(o);
  }
  return [...starts, ...words, ...contains].slice(0, limit);
};
