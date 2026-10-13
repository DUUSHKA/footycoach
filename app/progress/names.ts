import { techniqueIndex } from "@/content/client";

const NAMES = new Map(techniqueIndex.map((t) => [t.id, t.name]));

/** Display name of a technique id, falling back to the id for unknown ones. */
export const techniqueName = (id: string) => NAMES.get(id) ?? id;
