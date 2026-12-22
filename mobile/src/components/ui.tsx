import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  useColorScheme,
  View,
  ViewStyle,
} from 'react-native';

const light = {
  bg: '#f3f5f9',
  surface: '#ffffff',
  fg: '#151a2b',
  muted: '#5d6682',
  line: '#dde2ee',
  accent: '#2f45c4',
  accentSoft: '#e6e9fb',
  onAccent: '#ffffff',
  good: '#1b7f4c',
  goodSoft: '#e2f4ea',
  warn: '#a35a00',
  warnSoft: '#fbefdc',
  danger: '#b3261e',
};
const dark: typeof light = {
  bg: '#0f1220',
  surface: '#181c2e',
  fg: '#e8ebf5',
  muted: '#9aa3c0',
  line: '#2a3049',
  accent: '#8597ff',
  accentSoft: '#232b55',
  onAccent: '#0f1220',
  good: '#5fd39a',
  goodSoft: '#163527',
  warn: '#f0b35c',
  warnSoft: '#3a2a12',
  danger: '#ff8a80',
};
export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const t = useTheme();
  return (
    <View style={[{ backgroundColor: t.surface, borderColor: t.line, borderWidth: 1, borderRadius: 14, padding: 16, gap: 12 }, style]}>
      {children}
    </View>
  );
}

export function Title({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  return <Text style={{ color: t.fg, fontSize: 17, fontWeight: '700' }}>{children}</Text>;
}

export function Muted({ children, style }: { children: React.ReactNode; style?: object }) {
  const t = useTheme();
  return <Text style={[{ color: t.muted, fontSize: 14 }, style]}>{children}</Text>;
}

export function Label({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  return <Text style={{ color: t.muted, fontSize: 13, fontWeight: '600', marginBottom: 6 }}>{children}</Text>;
}

export function Button({
  title,
  onPress,
  kind = 'primary',
  disabled,
  loading,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  loading?: boolean;
}) {
  const t = useTheme();
  const bg = kind === 'primary' ? t.accent : kind === 'danger' ? t.danger : t.accentSoft;
  const fg = kind === 'secondary' ? t.accent : t.onAccent;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontWeight: '700', fontSize: 16 }}>{title}</Text>}
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  dot,
  disabled,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  dot?: string;
  disabled?: boolean;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.chip,
        {
          borderColor: selected ? t.accent : t.line,
          backgroundColor: selected ? t.accentSoft : t.surface,
          opacity: disabled ? 0.4 : 1,
        },
      ]}
    >
      {dot ? <View style={[styles.dot, { backgroundColor: dot, borderColor: t.line }]} /> : null}
      <Text style={{ color: selected ? t.accent : t.fg, fontWeight: selected ? '700' : '500', fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label: string }) {
  const t = useTheme();
  const { label, style, ...rest } = props;
  return (
    <View>
      <Label>{label}</Label>
      <TextInput
        placeholderTextColor={t.muted}
        accessibilityLabel={label}
        {...rest}
        style={[
          { borderWidth: 1, borderColor: t.line, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, color: t.fg, fontSize: 16, backgroundColor: t.bg },
          style,
        ]}
      />
    </View>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, style]}>{children}</View>;
}

export function Notice({ text, kind = 'warn' }: { text: string; kind?: 'warn' | 'good' }) {
  const t = useTheme();
  return (
    <View style={{ backgroundColor: kind === 'good' ? t.goodSoft : t.warnSoft, borderRadius: 10, padding: 12 }}>
      <Text style={{ color: kind === 'good' ? t.good : t.warn, fontSize: 14 }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  btn: { minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10, minHeight: 44 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 1 },
});

export function Stepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const t = useTheme();
  const btn = (label: string, delta: number) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={delta > 0 ? 'Ajouter un' : 'Retirer un'}
      onPress={() => onChange(value + delta)}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: t.accentSoft,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={{ color: t.accent, fontSize: 24, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
      {btn('−', -1)}
      <Text style={{ color: t.fg, fontSize: 24, fontWeight: '800', minWidth: 36, textAlign: 'center' }}>{value}</Text>
      {btn('+', 1)}
    </View>
  );
}
