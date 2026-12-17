/** A name the three systems accept, without its extension; empty when nothing is left. */
export const safeName = (name: string): string =>
  name
    .replace(/[<>:"/\\|?*\p{Cc}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
    .replace(/^\.+|[. ]+$/g, '');
