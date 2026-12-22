import Ionicons from '@expo/vector-icons/Ionicons';
import { router, usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStore } from '@/lib/store';
import { useTheme } from './ui';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

// Toutes les sections de l'app. La barre du bas n'en garde que les principales.
export const SECTIONS: { href: '/' | '/ventes' | '/rapport' | '/qo' | '/compte'; title: string; icon: IconName }[] = [
  { href: '/', title: 'Vendre', icon: 'add-circle-outline' },
  { href: '/ventes', title: 'Mes ventes', icon: 'list-outline' },
  { href: '/rapport', title: 'Rapport', icon: 'logo-whatsapp' },
  { href: '/qo', title: 'Quick ordering', icon: 'swap-horizontal-outline' },
  { href: '/compte', title: 'Compte', icon: 'person-circle-outline' },
];

const WIDTH = 300;

/** Bouton ☰ en haut à gauche : ouvre le menu latéral. */
export function MenuButton() {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const pending = useStore((s) => s.queue.length);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ouvrir le menu"
        onPress={() => setOpen(true)}
        hitSlop={8}
        style={({ pressed }) => ({ marginLeft: 8, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
      >
        <Ionicons name="menu" size={26} color={t.fg} />
        {pending ? (
          <View style={{ position: 'absolute', top: 6, right: 4, width: 10, height: 10, borderRadius: 5, backgroundColor: t.warn }} />
        ) : null}
      </Pressable>
      <SideMenu open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function SideMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const profile = useStore((s) => s.profile);
  const pending = useStore((s) => s.queue.length);
  const x = useRef(new Animated.Value(-WIDTH)).current;

  useEffect(() => {
    if (open) Animated.timing(x, { toValue: 0, duration: 200, useNativeDriver: true }).start();
    else x.setValue(-WIDTH);
  }, [open, x]);

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityLabel="Fermer le menu" onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' }} />
      <Animated.View
        accessibilityViewIsModal
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: 0,
          width: WIDTH,
          maxWidth: '84%',
          backgroundColor: t.surface,
          borderRightColor: t.line,
          borderRightWidth: 1,
          paddingTop: insets.top + 16,
          paddingBottom: insets.bottom + 16,
          paddingHorizontal: 12,
          gap: 4,
          transform: [{ translateX: x }],
        }}
      >
        <View style={{ paddingHorizontal: 12, paddingBottom: 12 }}>
          <Text style={{ color: t.fg, fontSize: 18, fontWeight: '800' }}>Sales Expert</Text>
          {profile ? <Text style={{ color: t.muted, fontSize: 13 }}>{profile.nom}</Text> : null}
        </View>
        {SECTIONS.map((s) => {
          const current = s.href === '/' ? path === '/' : path.startsWith(s.href);
          return (
            <Pressable
              key={s.href}
              accessibilityRole="button"
              accessibilityState={{ selected: current }}
              onPress={() => {
                onClose();
                router.navigate(s.href);
              }}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 14,
                minHeight: 48,
                paddingHorizontal: 12,
                borderRadius: 10,
                backgroundColor: current ? t.accentSoft : pressed ? t.bg : 'transparent',
              })}
            >
              <Ionicons name={s.icon} size={22} color={current ? t.accent : t.muted} />
              <Text style={{ color: current ? t.accent : t.fg, fontSize: 16, fontWeight: current ? '700' : '500', flex: 1 }}>{s.title}</Text>
              {s.href === '/compte' && pending ? <Text style={{ color: t.warn, fontSize: 13 }}>{pending} en attente</Text> : null}
            </Pressable>
          );
        })}
      </Animated.View>
    </Modal>
  );
}
