/** Works at a domain root or under any static hosting subdirectory. */
export function assetUrl(path: string): string {
  return import.meta.env.BASE_URL + path.replace(/^\.\//, '');
}
