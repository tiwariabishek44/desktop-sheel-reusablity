export function cleanLoginNameInput(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+/, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 64);
}

export function finalLoginName(value: string): string {
  return cleanLoginNameInput(value).replace(/-+$/, "");
}
