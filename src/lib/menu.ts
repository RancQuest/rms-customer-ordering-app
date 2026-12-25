import type { MenuItem, ModifierGroup, VariantGroup } from '@/types/api';

/** Prices shown in the restaurant's local currency. */
export function formatMoney(amount: number, country?: string): string {
  const cad = country?.toUpperCase() === 'CA';
  return new Intl.NumberFormat(cad ? 'en-CA' : 'en-US', {
    style: 'currency',
    currency: cad ? 'CAD' : 'USD',
  }).format(amount);
}

export const MENU_TYPE_LABELS: Record<number, string> = {
  0: 'Breakfast',
  1: 'Lunch',
  2: 'Dinner',
  3: 'Specials',
};

export interface OptionChoice {
  id: string;
  name: string;
  priceDelta: number;
  isDefault: boolean;
}

/** One choice the customer makes for an item: a variant group (always pick exactly one) or a modifier group (pick min..max). */
export interface OptionGroup {
  kind: 'variant' | 'modifier';
  id: string;
  name: string;
  min: number;
  max: number;
  choices: OptionChoice[];
}

/** Selected choice ids per group id. */
export type Selection = Record<string, string[]>;

/** The item's own variants and modifiers, grouped, with each group's name and rules from the restaurant's groups. */
export function optionGroupsFor(
  item: MenuItem,
  variantGroups: VariantGroup[] = [],
  modifierGroups: ModifierGroup[] = []
): OptionGroup[] {
  const groups: OptionGroup[] = [];

  const variantsByGroup = new Map<string, OptionChoice[]>();
  for (const v of item.variants ?? []) {
    const list = variantsByGroup.get(v.variantGroupId) ?? [];
    list.push({ id: v.id, name: v.name, priceDelta: v.priceDelta, isDefault: false });
    variantsByGroup.set(v.variantGroupId, list);
  }
  for (const [id, choices] of variantsByGroup) {
    const group = variantGroups.find((g) => g.id === id);
    // Cheapest first (Small, Medium, Large), so the preselected choice never adds to the price.
    choices.sort((a, b) => a.priceDelta - b.priceDelta);
    groups.push({ kind: 'variant', id, name: group?.name ?? 'an option', min: 1, max: 1, choices });
  }

  const modifiersByGroup = new Map<string, OptionChoice[]>();
  for (const m of item.modifiers ?? []) {
    const list = modifiersByGroup.get(m.modifierGroupId) ?? [];
    list.push({ id: m.id, name: m.name, priceDelta: m.priceDelta, isDefault: m.isDefault });
    modifiersByGroup.set(m.modifierGroupId, list);
  }
  for (const [id, choices] of modifiersByGroup) {
    const group = modifierGroups.find((g) => g.id === id);
    const max = Math.min(Math.max(group?.maxSelection ?? choices.length, 1), choices.length);
    const min = Math.min(Math.max(group?.minSelection ?? 0, 0), max);
    groups.push({ kind: 'modifier', id, name: group?.name ?? 'Extras', min, max, choices });
  }

  return groups;
}

/** True when the group is a "pick exactly one" choice, shown as radio buttons. */
export function isSingleChoice(group: OptionGroup): boolean {
  return group.max === 1 && (group.min === 1 || group.kind === 'variant');
}

/** Starting selection: the first variant of each variant group, and each modifier group's defaults (up to its max). */
export function initialSelection(groups: OptionGroup[]): Selection {
  const selection: Selection = {};
  for (const g of groups) {
    if (g.kind === 'variant') {
      selection[g.id] = g.choices.length ? [g.choices[0].id] : [];
    } else {
      selection[g.id] = g.choices.filter((c) => c.isDefault).slice(0, g.max).map((c) => c.id);
    }
  }
  return selection;
}

/** What still has to be chosen, as a short message; null when the selection is complete. */
export function selectionProblem(groups: OptionGroup[], selection: Selection): string | null {
  for (const g of groups) {
    const count = selection[g.id]?.length ?? 0;
    if (count < g.min) {
      return g.min === 1 ? `Choose ${g.name}` : `Choose at least ${g.min}: ${g.name}`;
    }
    if (count > g.max) return `Choose at most ${g.max}: ${g.name}`;
  }
  return null;
}

/** "Required", "Optional · up to 3", "Choose 2" … */
export function groupRuleText(group: OptionGroup): string {
  if (isSingleChoice(group)) return 'Required';
  if (group.min === 0) return group.max >= group.choices.length ? 'Optional' : `Optional · up to ${group.max}`;
  if (group.min === group.max) return `Choose ${group.min}`;
  return `Choose ${group.min}–${group.max}`;
}

export function selectedChoices(groups: OptionGroup[], selection: Selection, kind: OptionGroup['kind']): OptionChoice[] {
  return groups
    .filter((g) => g.kind === kind)
    .flatMap((g) => g.choices.filter((c) => selection[g.id]?.includes(c.id)));
}

/** Price of one item with the given selection. */
export function unitPrice(item: MenuItem, groups: OptionGroup[], selection: Selection): number {
  const extras = groups.flatMap((g) => g.choices.filter((c) => selection[g.id]?.includes(c.id)));
  return item.basePrice + extras.reduce((sum, c) => sum + c.priceDelta, 0);
}

/** The lowest price the item can be ordered for, and whether choices can make it cost more. */
export function priceRange(item: MenuItem, groups: OptionGroup[]): { from: number; varies: boolean } {
  let from = item.basePrice;
  let varies = false;
  for (const g of groups) {
    const deltas = g.choices.map((c) => c.priceDelta).sort((a, b) => a - b);
    from += deltas.slice(0, g.min).reduce((s, d) => s + d, 0);
    if (deltas.some((d) => d !== deltas[0]) || (deltas.some((d) => d > 0) && g.max > g.min)) varies = true;
  }
  return { from, varies };
}

export type DietaryTone = 'warning' | 'veg' | 'spicy' | 'neutral';

/** Splits the item's dietary text ("Vegetarian, Contains nuts") into labels, each with a tone. */
export function dietaryLabels(info?: string | null): { label: string; tone: DietaryTone }[] {
  if (!info) return [];
  return info
    .split(/[,;|]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((label) => {
      const l = label.toLowerCase();
      const tone: DietaryTone = /^(contains|may contain)\b|allerg/.test(l)
        ? 'warning'
        : /\bnon[- ]?veg/.test(l)
          ? 'neutral'
          : /\b(vegan|vegetarian|veg|plant)/.test(l)
          ? 'veg'
          : /spic|hot\b|chil/.test(l)
            ? 'spicy'
            : 'neutral';
      return { label, tone };
    });
}
