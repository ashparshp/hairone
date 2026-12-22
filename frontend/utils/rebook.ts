type Named = { _id: string; name: string; isAvailable?: boolean };

/**
 * Match a past booking's service names to what the shop offers now.
 * Combos are stored as "Name (item, item)", the same rule the API uses.
 */
export const matchRebookServices = (
  shop: { services?: any[]; combos?: any[] },
  names: string[],
) => {
  const open = (list?: any[]): (Named & Record<string, any>)[] =>
    (list || []).filter((item) => item.isAvailable !== false);
  const matched: any[] = [];
  let missing = 0;

  for (const name of names) {
    const combo = open(shop.combos).find(
      (c) => name === c.name || name.startsWith(`${c.name} (`),
    );
    const service = combo
      ? null
      : open(shop.services).find((s) => s.name === name);

    if (combo) matched.push({ ...combo, type: "combo" });
    else if (service) matched.push({ ...service, type: "service" });
    else missing += 1;
  }
  return { matched, missing };
};

export const parseRebookParam = (value: unknown): string[] => {
  if (typeof value !== "string" || !value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((n): n is string => typeof n === "string")
      : [];
  } catch {
    return [];
  }
};
