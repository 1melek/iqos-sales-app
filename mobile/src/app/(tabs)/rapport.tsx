import * as Clipboard from 'expo-clipboard';
import { useMemo, useState } from 'react';
import { Linking, ScrollView, Share, Text } from 'react-native';

import { Button, Card, Chip, Muted, Notice, Row, Title, useTheme } from '@/components/ui';
import { dayKey } from '@/lib/dates';
import { qoReport, salesReport } from '@/lib/report';
import { useStore } from '@/lib/store';

export default function Rapport() {
  const t = useTheme();
  const sales = useStore((s) => s.sales);
  const catalog = useStore((s) => s.catalog);
  const profile = useStore((s) => s.profile);
  const pdvs = useStore((s) => s.pdvs);
  const gtMap = useStore((s) => s.gt);
  const qoSales = useStore((s) => s.qoSales);
  const [copied, setCopied] = useState(false);
  const [kind, setKind] = useState<'ventes' | 'qo'>('ventes');

  const key = dayKey(new Date());
  const pdv = pdvs.find((p) => p.id === profile?.pdv_id);
  const text = useMemo(() => {
    if (!pdv) return '';
    if (kind === 'qo') {
      const qoToday = qoSales.filter((s) => dayKey(s.vendu_le) === key && s.pdv_id === pdv.id);
      return qoReport({ pdvName: pdv.nom, sales: qoToday, catalog });
    }
    const today = sales.filter((s) => dayKey(s.vendu_le) === key && s.pdv_id === pdv.id);
    return salesReport({ pdvName: pdv.nom, sales: today, gt: gtMap[`${pdv.id}|${key}`] ?? 0, catalog });
  }, [sales, qoSales, kind, catalog, pdv, gtMap, key]);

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
      <Row>
        <Chip label="Ventes" selected={kind === 'ventes'} onPress={() => setKind('ventes')} />
        <Chip label="Quick ordering" selected={kind === 'qo'} onPress={() => setKind('qo')} />
      </Row>
      <Card>
        <Title>{kind === 'qo' ? 'Rapport Quick ordering du jour' : 'Rapport de ventes du jour'}</Title>
        {kind === 'qo' ? <Muted>À envoyer dans le groupe Quick ordering.</Muted> : null}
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
