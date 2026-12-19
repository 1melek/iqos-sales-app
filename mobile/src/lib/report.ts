// Rapport de ventes du jour, au format réel du groupe WhatsApp (voir IQOS_SALES_APP.md §6).
// Aucune donnée client n'y figure.
import { Catalog } from './catalog';
import { pad } from './dates';
import type { Sale } from './store';

export function salesReport(opts: { pdvName: string; sales: Sale[]; gt: number; catalog: Catalog }): string {
  const { pdvName, sales, gt, catalog } = opts;
  const lines = (cat: Sale['categorie']) => {
    const groups = new Map<string, number>();
    for (const s of sales.filter((x) => x.categorie === cat)) {
      const model = catalog.models.find((m) => m.id === s.model_id)?.libelle_vente ?? s.model_id;
      const color = catalog.colors[s.color_id]?.court ?? s.color_id;
      const key = `${model} ${color} (${s.user_type})` + (cat === 'ref' ? ` (${s.bons_referral} referral)` : '');
      groups.set(key, (groups.get(key) ?? 0) + 1);
    }
    return [...groups].map(([k, n]) => `${pad(n)} ${k}`);
  };
  const full = lines('full');
  const mgm = lines('mgm');
  const ref = lines('ref');
  return [
    'Bonsoir',
    `${pdvName} ${sales.length} vendu`,
    ...(full.length ? ['Full price', ...full] : []),
    ...(mgm.length ? ['Mgm', ...mgm] : []),
    ...(ref.length ? ['Referral', ...ref] : []),
    `Gt ${gt}`,
    'Bonne soirée.',
  ].join('\n');
}
