import { techniqueIndex } from "@/content/client";
import type { CategoryId } from "@/content/schema";

const CATEGORY_LABELS: Record<CategoryId, string> = {
  shooting: "Shooting",
  dribbling: "Dribbling",
  passing: "Passing",
  first_touch: "First touch",
  defending: "Defending",
  physical: "Physical",
  freestyle: "Freestyle",
  set_pieces: "Set pieces",
};

const groups = (Object.keys(CATEGORY_LABELS) as CategoryId[])
  .map((c) => ({
    id: c,
    label: CATEGORY_LABELS[c],
    items: techniqueIndex.filter((t) => t.category === c),
  }))
  .filter((g) => g.items.length > 0);

export const knownTechnique = (id: string | undefined) => techniqueIndex.some((t) => t.id === id);

export const techniqueName = (id: string) => techniqueIndex.find((t) => t.id === id)?.name ?? id;

/** The catalogue as `<optgroup>`s by category, for any technique `<select>`. */
export function TechniqueOptions() {
  return groups.map((g) => (
    <optgroup key={g.id} label={g.label}>
      {g.items.map((t) => (
        <option key={t.id} value={t.id}>
          {t.name}
        </option>
      ))}
    </optgroup>
  ));
}
