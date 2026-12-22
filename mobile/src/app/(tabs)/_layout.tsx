import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import type { ColorValue } from 'react-native';

import { MenuButton } from '@/components/SideMenu';
import { useTheme } from '@/components/ui';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
const icon = (name: IconName) => ({ color, size }: { color: ColorValue; size: number }) => (
  <Ionicons name={name} color={typeof color === 'string' ? color : undefined} size={size} />
);

export default function TabsLayout() {
  const t = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: t.surface },
        headerTitleStyle: { color: t.fg, fontWeight: '700' },
        headerShadowVisible: false,
        tabBarStyle: { backgroundColor: t.surface, borderTopColor: t.line },
        tabBarActiveTintColor: t.accent,
        tabBarInactiveTintColor: t.muted,
        sceneStyle: { backgroundColor: t.bg },
        headerLeft: () => <MenuButton />,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Vendre', tabBarIcon: icon('add-circle-outline') }} />
      <Tabs.Screen name="ventes" options={{ title: 'Mes ventes', tabBarIcon: icon('list-outline') }} />
      <Tabs.Screen name="rapport" options={{ title: 'Rapport', tabBarIcon: icon('logo-whatsapp') }} />
      {/* Dans le menu latéral seulement. */}
      <Tabs.Screen name="qo" options={{ title: 'Quick ordering', href: null }} />
      <Tabs.Screen name="compte" options={{ title: 'Compte', href: null }} />
    </Tabs>
  );
}
