export const KINDS = ["look", "touch", "many"] as const;
export type Kind = (typeof KINDS)[number];

export const KIND_LABELS: Record<Kind, string> = { look: "眺める", touch: "触る", many: "みんなで" };
