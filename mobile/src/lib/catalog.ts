// Modèles et couleurs. Valeurs par défaut identiques à la base Supabase ;
// la liste réelle est relue depuis la base (device_models / device_colors / model_colors).

export type Color = {
  id: string;
  nom: string; // Midnight Black
  court: string; // noir (rapport ventes)
  arrivage: string; // noire (arrivages / commandes)
  stock: string; // Midnight Noir (rapport stock)
  hex: string;
};

export type Model = {
  id: string;
  nom: string; // ILUMA i ONE
  libelle_vente: string; // One i
  libelle_arrivage: string; // one i
  libelle_stock: string; // ILUMA ONE I
  ordre: number;
  colors: string[];
};

export type Catalog = { models: Model[]; colors: Record<string, Color> };

export const DEFAULT_CATALOG: Catalog = {
  colors: {
    black: { id: 'black', nom: 'Midnight Black', court: 'noir', arrivage: 'noire', stock: 'Midnight Noir', hex: '#2c2e33' },
    blue: { id: 'blue', nom: 'Breeze Blue', court: 'bleu', arrivage: 'bleu', stock: 'Breeze Bleu', hex: '#9fcfd0' },
    green: { id: 'green', nom: 'Leaf Green', court: 'vert', arrivage: 'vert', stock: 'Leaf Vert', hex: '#bccc6e' },
    dviolet: { id: 'dviolet', nom: 'Digital Violet', court: 'violet', arrivage: 'violet', stock: 'Digital Violet', hex: '#9a9ee0' },
    epurple: { id: 'epurple', nom: 'Electric Purple', court: 'purple', arrivage: 'purple', stock: 'E PURPLE', hex: '#5d2f96' },
    garnet: { id: 'garnet', nom: 'Garnet Red', court: 'rouge', arrivage: 'rouge', stock: 'Garnet Rouge', hex: '#7b1e2c' },
  },
  models: [
    { id: 'one', nom: 'ILUMA i ONE', libelle_vente: 'One i', libelle_arrivage: 'one i', libelle_stock: 'ILUMA ONE I', ordre: 1, colors: ['blue', 'black', 'green', 'dviolet', 'epurple'] },
    { id: 'i', nom: 'ILUMA i', libelle_vente: 'Illuma i', libelle_arrivage: 'iluma i', libelle_stock: 'ILUMA I', ordre: 2, colors: ['blue', 'black', 'green', 'dviolet', 'epurple'] },
    { id: 'prime', nom: 'ILUMA i PRIME', libelle_vente: 'Prime i', libelle_arrivage: 'prime i', libelle_stock: 'ILUMA PRIME I', ordre: 3, colors: ['blue', 'garnet', 'black', 'epurple'] },
  ],
};

export const CATEGORIES = [
  { id: 'full', label: 'Full price' },
  { id: 'mgm', label: 'MGM' },
  { id: 'ref', label: 'Referral' },
] as const;
export type Categorie = (typeof CATEGORIES)[number]['id'];
export type UserType = 'lau' | 'las';
