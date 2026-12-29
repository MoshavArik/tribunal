// Gate free-models (spec/protocol.md, section 6).
// Fails when models.json names a model that costs money, or an ID that can point to different models over time.

export function checkFreeModels(models: { default?: unknown; roles?: Record<string, unknown> }): string[] {
  const problems: string[] = [];
  const check = (where: string, id: unknown) => {
    if (typeof id !== "string" || !/^[a-z0-9][\w.-]*\/[\w.-]+:free$/.test(id)) {
      problems.push(`models.json: ${where} is "${String(id)}", not a fixed model ID ending in ":free"`);
    }
  };
  check("default", models.default);
  for (const [role, id] of Object.entries(models.roles ?? {})) {
    if (id !== null) check(role, id); // null means: use the default
  }
  return problems;
}
