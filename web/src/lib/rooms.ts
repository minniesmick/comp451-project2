import type { Group } from "@/lib/api";

/** The three rooms of the server hall, one per topic group of the collection. */
export const ROOM: Record<Group, { color: string; name: string; tag: string }> = {
  "General NER and CoNLL-2003": { color: "var(--color-room-general)", name: "General NER", tag: "Room A" },
  "Nested NER": { color: "var(--color-room-nested)", name: "Nested NER", tag: "Room B" },
  "Biomedical NER": { color: "var(--color-room-bio)", name: "Biomedical NER", tag: "Room C" },
};
