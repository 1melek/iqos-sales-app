import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { Button, Card, Muted, Stepper, Title, useTheme } from '@/components/ui';
import { dateLabel, dayKey, timeLabel } from '@/lib/dates';
import { deleteSale, Sale, setGt, useStore } from '@/lib/store';

export default function MesVentes() {
  const t = useTheme();
  const sales = useStore((s) => s.sales);
  const catalog = useStore((s) => s.catalog);
  const profile = useStore((s) => s.profile);
  const gtMap = useStore((s) => s.gt);
  const queue = useStore((s) => s.queue);
  const pending = useMemo(() => new Set(queue.flatMap((q) => (q.op === 'sale' || q.op === 'edit' ? [q.sale.id] : []))), [queue]);
  const [offset, setOffset] = useState(0); // 0 = aujourd'hui, 1 = hier…
  const [open, setOpen] = useState<Sale | null>(null);
  const [confirm, setConfirm] = useState<Sale | null>(null);

  const day = new Date();
  day.setDate(day.getDate() - offset);
  const key = dayKey(day);
  const list = useMemo(() => sales.filter((s) => dayKey(s.vendu_le) === key).sort((a, b) => b.vendu_le.localeCompare(a.vendu_le)), [sales, key]);
  const las = list.filter((s) => s.user_type === 'las').length;
  const gt = profile?.pdv_id ? gtMap[`${profile.pdv_id}|${key}`] ?? 0 : 0;

  const label = (s: Sale) => `${catalog.models.find((m) => m.id === s.model_id)?.nom ?? s.model_id} ${catalog.colors[s.color_id]?.nom ?? s.color_id}`;
  const catLabel = (s: Sale) => (s.categorie === 'mgm' ? 'MGM' : s.categorie === 'ref' ? `Referral ×${s.bons_referral}` : 'Full price');

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <NavBtn label="‹ Jour d'avant" onPress={() => setOffset(offset + 1)} />
        <Text style={{ color: t.fg, fontWeight: '700', textTransform: 'capitalize' }}>{offset === 0 ? "Aujourd'hui" : dateLabel(day)}</Text>
        <NavBtn label="Jour d'après ›" onPress={() => setOffset(Math.max(0, offset - 1))} disabled={offset === 0} />
      </View>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Tile label="Ventes" value={list.length} />
        <Tile label="LAS" value={las} />
        <Tile label="LAU" value={list.length - las} />
      </View>

      <Card>
        <Title>Get & Try du jour</Title>
        {profile?.pdv_id ? (
          <Stepper value={gt} onChange={(n) => setGt(profile.pdv_id!, key, n)} />
        ) : (
          <Muted>Choisis ton point de vente dans l'onglet Compte.</Muted>
        )}
      </Card>

      <Card>
        <Title>{list.length ? `${list.length} vente${list.length > 1 ? 's' : ''}` : 'Aucune vente ce jour-là'}</Title>
        {list.map((s) => (
          <Pressable
            key={s.id}
            onPress={() => setOpen(s)}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}
          >
            <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: catalog.colors[s.color_id]?.hex ?? '#999' }} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.fg, fontSize: 15, fontWeight: '600' }}>{label(s)}</Text>
              <Muted>
                {timeLabel(s.vendu_le)} · {catLabel(s)} · {s.user_type.toUpperCase()}
                {pending.has(s.id) ? ' · en attente d’envoi' : ''}
              </Muted>
            </View>
          </Pressable>
        ))}
      </Card>

      <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 20 }}>
          {open && (
            <Card>
              <Title>{label(open)}</Title>
              <Muted>
                {dateLabel(open.vendu_le)} à {timeLabel(open.vendu_le)} · {catLabel(open)} · {open.user_type.toUpperCase()}
              </Muted>
              {open.parrain ? <Muted>Parrain : {open.parrain}</Muted> : null}
              {open.client ? <Muted>Client : {open.client}</Muted> : <Muted>Sans fiche client</Muted>}
              <Button
                title="Modifier la vente"
                onPress={() => {
                  const id = open.id;
                  setOpen(null);
                  router.navigate({ pathname: '/', params: { edit: id } });
                }}
              />
              <Button
                title="Supprimer"
                kind="danger"
                onPress={() => {
                  setConfirm(open);
                  setOpen(null);
                }}
              />
              <Button title="Fermer" kind="secondary" onPress={() => setOpen(null)} />
            </Card>
          )}
        </View>
      </Modal>

      <Modal visible={!!confirm} transparent animationType="fade" onRequestClose={() => setConfirm(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 20 }}>
          {confirm && (
            <Card>
              <Title>Supprimer cette vente ?</Title>
              <Muted>
                Es-tu sûr de vouloir supprimer cette vente : {label(confirm)}, {timeLabel(confirm.vendu_le)} ?
              </Muted>
              <Button
                title="Supprimer la vente"
                kind="danger"
                onPress={() => {
                  deleteSale(confirm.id);
                  setConfirm(null);
                }}
              />
              <Button title="Annuler" kind="secondary" onPress={() => setConfirm(null)} />
            </Card>
          )}
        </View>
      </Modal>
    </ScrollView>
  );
}

function Tile({ label, value }: { label: string; value: number }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: t.surface, borderColor: t.line, borderWidth: 1, borderRadius: 12, padding: 12 }}>
      <Muted>{label}</Muted>
      <Text style={{ color: t.fg, fontSize: 26, fontWeight: '800' }}>{value}</Text>
    </View>
  );
}

function NavBtn({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={{ padding: 10, opacity: disabled ? 0.3 : 1 }}>
      <Text style={{ color: t.accent, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}
