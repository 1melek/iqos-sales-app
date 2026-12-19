import * as Clipboard from 'expo-clipboard';
import { useMemo, useState } from 'react';
import { Linking, ScrollView, Share, Text } from 'react-native';

import { Button, Card, Muted, Notice, Title, useTheme } from '@/components/ui';
import { dayKey } from '@/lib/dates';
import { salesReport } from '@/lib/report';
import { useStore } from '@/lib/store';

export default function Rapport() {
  const t = useTheme();
  const sales = useStore((s) => s.sales);
  const catalog = useStore((s) => s.catalog);
  const profile = useStore((s) => s.profile);
  const pdvs = useStore((s) => s.pdvs);
  const gtMap = useStore((s) => s.gt);
  const [copied, setCopied] = useState(false);

  const key = dayKey(new Date());
  const pdv = pdvs.find((p) => p.id === profile?.pdv_id);
  const text = useMemo(() => {
    if (!pdv) return '';
    const today = sales.filter((s) => dayKey(s.vendu_le) === key && s.pdv_id === pdv.id);
    return salesReport({ pdvName: pdv.nom, sales: today, gt: gtMap[`${pdv.id}|${key}`] ?? 0, catalog });
  }, [sales, catalog, pdv, gtMap, key]);

  async function whatsapp() {
    const url = `whatsapp://send?text=${encodeURIComponent(text)}`;
    try {
      await Linking.openURL(url);
    } catch {
      await Share.share({ message: text });
    }
  }

  if (!pdv) return <Notice text="Choisis ton point de vente dans l'onglet Compte pour voir ton rapport." />;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}>
      <Card>
        <Title>Rapport de ventes du jour</Title>
        <Text selectable style={{ color: t.fg, fontFamily: 'monospace', fontSize: 14, lineHeight: 21, backgroundColor: t.bg, padding: 12, borderRadius: 10 }}>
          {text}
        </Text>
        <Muted>Aucune donnée client n'est dans ce message.</Muted>
        <Button title="Envoyer sur WhatsApp" onPress={whatsapp} />
        <Button
          title={copied ? 'Copié' : 'Copier le texte'}
          kind="secondary"
          onPress={async () => {
            await Clipboard.setStringAsync(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        />
        <Button title="Partager autrement" kind="secondary" onPress={() => Share.share({ message: text })} />
      </Card>
      <Muted>Les rapports stock, arrivage et commande arrivent dans une prochaine version. En attendant, ils restent dans l'app actuelle.</Muted>
    </ScrollView>
  );
}
