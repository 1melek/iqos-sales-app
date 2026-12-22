import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Button, Card, Chip, Field, Label, Muted, Notice, Row, Stepper, Title, useTheme } from '@/components/ui';
import { dateLabel } from '@/lib/dates';
import { addQoOut, addQoReturn, qoBalance, qoNames, qoTotals, useStore } from '@/lib/store';

export default function QuickOrdering() {
  const t = useTheme();
  const st = useStore((s) => s);
  const { catalog, profile } = st;
  const pdv = profile?.pdv_id ?? null;
  const [who, setWho] = useState('');
  const [qty, setQty] = useState<Record<string, number>>({});
  const [msg, setMsg] = useState('');

  const names = useMemo(() => (pdv ? qoNames(st, pdv) : []), [st, pdv]);
  if (!pdv) return <Notice text="Choisis ton point de vente dans Compte pour utiliser le Quick ordering." />;

  const T = qoTotals(st, pdv);
  const total = Object.values(qty).reduce((a, n) => a + n, 0);
  const label = (k: string) => {
    const [m, c] = k.split('.');
    return `${catalog.models.find((x) => x.id === m)?.nom ?? m} · ${catalog.colors[c]?.nom ?? c}`;
  };

  function saveOut() {
    if (!who.trim()) return setMsg('Écris le nom du collègue.');
    if (!total) return setMsg('Indique au moins un appareil.');
    const items = Object.entries(qty)
      .filter(([, n]) => n > 0)
      .map(([k, n]) => {
        const [model_id, color_id] = k.split('.');
        return { model_id, color_id, qty: n };
      });
    addQoOut(pdv!, who, items);
    setMsg(`Sortie enregistrée : ${total} appareil${total > 1 ? 's' : ''} pour ${who.trim()}.`);
    setQty({});
    setWho('');
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {[
          ['Sortis', T.out],
          ['Vendus', T.sold],
          ['Chez les collègues', T.left],
          ['Rendus', T.ret],
        ].map(([l, v]) => (
          <View key={l} style={{ flexGrow: 1, flexBasis: '45%', backgroundColor: t.surface, borderColor: t.line, borderWidth: 1, borderRadius: 12, padding: 12 }}>
            <Muted>{l}</Muted>
            <Text style={{ color: t.fg, fontSize: 24, fontWeight: '800' }}>{v}</Text>
          </View>
        ))}
      </View>

      {names.length === 0 ? (
        <Muted>Aucune sortie Quick ordering pour l'instant.</Muted>
      ) : (
        names.map((w) => {
          const tt = qoTotals(st, pdv, w);
          const rows = Object.entries(qoBalance(st, pdv, w)).filter(([, n]) => n > 0);
          const last = st.qoOut.filter((o) => o.pdv_id === pdv && o.who === w).at(-1);
          return (
            <Card key={w}>
              <View>
                <Title>{w}</Title>
                <Muted>
                  {tt.out} sortis · {tt.sold} vendus · {tt.left} restants{last ? ` · dernière sortie ${dateLabel(last.ts)}` : ''}
                </Muted>
              </View>
              {rows.length ? (
                rows.map(([k, n]) => (
                  <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Text style={{ color: t.fg, flex: 1 }}>{label(k)}</Text>
                    <Text style={{ color: t.fg, fontWeight: '800', minWidth: 24, textAlign: 'right' }}>{n}</Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Retour d'un ${label(k)} de ${w}`}
                      onPress={() => {
                        const [m, c] = k.split('.');
                        addQoReturn(pdv, w, m, c);
                        setMsg(`Retour : ${label(k)} remis en stock.`);
                      }}
                      style={({ pressed }) => ({ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: t.accentSoft, opacity: pressed ? 0.7 : 1 })}
                    >
                      <Text style={{ color: t.accent, fontWeight: '700' }}>Retour 1</Text>
                    </Pressable>
                  </View>
                ))
              ) : (
                <Muted>Tout est vendu ou rendu.</Muted>
              )}
            </Card>
          );
        })
      )}

      {msg ? <Notice kind="good" text={msg} /> : null}

      <Card>
        <Title>Nouvelle sortie Quick ordering</Title>
        <Field label="Nom du collègue" value={who} onChangeText={setWho} autoComplete="off" />
        {names.length > 0 && (
          <Row>
            {names.map((w) => (
              <Chip key={w} label={w} selected={who.trim() === w} onPress={() => setWho(w)} />
            ))}
          </Row>
        )}
        {catalog.models.map((m) => (
          <View key={m.id} style={{ gap: 8 }}>
            <Label>{m.nom}</Label>
            {m.colors.map((c) => {
              const k = `${m.id}.${c}`;
              return (
                <View key={k} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                    <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: catalog.colors[c]?.hex ?? '#999' }} />
                    <Text style={{ color: t.fg }}>{catalog.colors[c]?.nom ?? c}</Text>
                  </View>
                  <Stepper value={qty[k] ?? 0} onChange={(n) => setQty({ ...qty, [k]: Math.max(0, n) })} />
                </View>
              );
            })}
          </View>
        ))}
        <Button title={total ? `Enregistrer la sortie (${total})` : 'Enregistrer la sortie'} onPress={saveOut} disabled={!total || !who.trim()} />
        <Muted>Les ventes Quick ordering se saisissent dans Vendre › Quick ordering. Elles ne comptent pas dans tes ventes officielles.</Muted>
      </Card>
    </ScrollView>
  );
}
