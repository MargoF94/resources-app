// The products you start with, and working out which product a link is about from its title
// and address. Each product's name, other names and keywords can be changed in the app.
import { urlWords } from './links';
import type { Product } from './types';
import { normalize } from './util';

/** Starting records carry this time, so any change you make (on any device) wins over them. */
export const SEED_TIME = '1970-01-01T00:00:00.000Z';

const seed = (order: number, id: string, name: string, short: string, aliases: string[] = [], keywords: string[] = []): Product => ({
  id,
  createdAt: SEED_TIME,
  updatedAt: SEED_TIME,
  name,
  short,
  aliases,
  keywords,
  order,
});

/** Fixed ids: every device adds the same records, so they never appear twice. */
export const SEED_PRODUCTS: Product[] = [
  seed(0, 'data-360', 'Data 360', 'D360', ['Data Cloud', 'Salesforce CDP', 'Customer Data Platform'], [
    'data360',
    'c360',
    'identity resolution',
    'calculated insights',
    'data streams',
    'data lake objects',
    'data model objects',
    'zero copy',
  ]),
  seed(1, 'marketing-cloud-next', 'Marketing Cloud Next', 'MCN', ['MC Next']),
  seed(2, 'marketing-cloud-engagement', 'Marketing Cloud Engagement', 'MCE', ['ExactTarget', 'SFMC'], [
    'marketing cloud',
    'ampscript',
    'journey builder',
    'email studio',
    'content builder',
    'automation studio',
    'contact builder',
    'mobileconnect',
  ]),
  seed(3, 'agentforce', 'Agentforce', 'AGF', ['Einstein Copilot'], [
    'copilot',
    'prompt builder',
    'agent builder',
    'atlas reasoning engine',
    'einstein trust layer',
    'agent script',
  ]),
  seed(4, 'slack', 'Slack', 'SLK'),
  seed(5, 'fin', 'Fin', 'FIN', ['Fin AI Agent', 'Intercom Fin'], ['fin.ai', 'intercom']),
  seed(6, 'salesforce-personalization', 'Salesforce Personalization', 'SFP'),
  seed(7, 'marketing-cloud-personalization', 'Marketing Cloud Personalization', 'MCP', ['Interaction Studio', 'Evergage']),
  seed(8, 'general', 'General / Cross-product', 'GEN'),
];

/** The short name shown in lists: the product's own, or its initials ("Commerce Cloud" → "CC"). */
export function productShort(p: Pick<Product, 'name' | 'short'>): string {
  const own = p.short?.trim();
  if (own) return own;
  const words = p.name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words
    .map((w) => (/^\d+$/.test(w) ? w : w[0]))
    .join('')
    .slice(0, 5)
    .toUpperCase();
}

/** Every name a product can be found by: its name, other names and keywords. */
export function productTerms(p: Product): string[] {
  return [p.name, ...p.aliases, ...p.keywords].map(normalize).filter(Boolean);
}

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Whether `term` appears in `text` as whole words (both already normalized). */
export function hasTerm(text: string, term: string): boolean {
  if (!term) return false;
  const pattern = escape(term).replace(/ /g, '[\\s_\\-/]+');
  return new RegExp(`(^|[^\\p{L}\\p{N}])${pattern}($|[^\\p{L}\\p{N}])`, 'u').test(text);
}

/**
 * The product a link is most likely about, from its title, address and any other text:
 * the one with the longest matching name or keyword ("Marketing Cloud Next" beats "Marketing
 * Cloud"). Nothing when no product matches, or when two different products match equally well.
 */
export function guessProduct(products: Product[], input: { url?: string; title?: string; text?: string }): string {
  const text = normalize([input.title ?? '', input.url ? urlWords(input.url) : '', input.text ?? ''].join(' \n '));
  if (!text) return '';
  let best = '';
  let bestLen = 0;
  let tie = false;
  for (const p of products) {
    if (p.deleted) continue;
    let len = 0;
    for (const term of productTerms(p)) if (term.length > len && hasTerm(text, term)) len = term.length;
    if (len > bestLen) {
      best = p.id;
      bestLen = len;
      tie = false;
    } else if (len && len === bestLen) {
      tie = true;
    }
  }
  return tie ? '' : best;
}

/** A product by its id, name, short name or one of its other names (any letter case). */
export function findProduct(products: Product[], nameOrId: string): Product | undefined {
  const n = normalize(nameOrId);
  if (!n) return undefined;
  const live = products.filter((p) => !p.deleted);
  return (
    live.find((p) => p.id === nameOrId) ??
    live.find((p) => normalize(p.name) === n) ??
    live.find((p) => normalize(productShort(p)) === n) ??
    live.find((p) => p.aliases.some((a) => normalize(a) === n))
  );
}
