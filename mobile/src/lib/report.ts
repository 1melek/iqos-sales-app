// Rapport de ventes du jour, au format réel du groupe WhatsApp (voir IQOS_SALES_APP.md §6).
// Aucune donnée client n'y figure.
import { Catalog } from './catalog';
import { pad } from './dates';
import type { QoSale, Sale } from './store';

function blocks(sales: Sale[], catalog: Catalog, suffix: (s: Sale) => string = () => '') {
  const lines = (cat: Sale['categorie']) => {
    const groups = new Map<string, number>();
    for (const s of sales.filter((x) => x.categorie === cat)) {
      const model = catalog.models.find((m) => m.id === s.model_id)?.libelle_vente ?? s.model_id;
      const color = catalog.colors[s.color_id]?.court ?? s.color_id;
      const key = `${model} ${color} (${s.user_type})` + (cat === 'ref' ? ` (${s.bons_referral} referral)` : '') + suffix(s);
      groups.set(key, (groups.get(key) ?? 0) + 1);
    }
    return [...groups].map(([k, n]) => `${pad(n)} ${k}`);
  };
  const full = lines('full');
  const mgm = lines('mgm');
  const ref = lines('ref');
  return [
    ...(full.length ? ['Full price', ...full] : []),
    ...(mgm.length ? ['Mgm', ...mgm] : []),
    ...(ref.length ? ['Referral', ...ref] : []),
  ];
}

/** Rapport Quick ordering du jour : ventes des collègues, avec le POS de chaque appareil. */
export function qoReport(opts: { pdvName: string; sales: QoSale[]; catalog: Catalog }): string {
  const { pdvName, sales, catalog } = opts;
  return [
    'Bonsoir',
    `Quick ordering ${pdvName} ${sales.length} vendu`,
    ...blocks(sales, catalog, (s) => ` - ${(s as QoSale).qoPos}`),
    'Bonne soirée.',
  ].join('\n');
}

export function salesReport(opts: { pdvName: string; sales: Sale[]; gt: number; catalog: Catalog }): string {
  const { pdvName, sales, gt, catalog } = opts;
  return ['Bonsoir', `${pdvName} ${sales.length} vendu`, ...blocks(sales, catalog), `Gt ${gt}`, 'Bonne soirée.'].join('\n');
}
