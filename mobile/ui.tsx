import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Feather from '@expo/vector-icons/Feather';

export const themes = {
  light: {
    bg: '#F3F6F1', panel: '#FFFFFF', field: '#E8EEE8', text: '#142820', muted: '#4C6459',
    line: '#D5E0D6', accent: '#14664C', mine: '#DEEFE2', primary: '#17674C', onPrimary: '#FFFFFF',
    hero: '#123C31', heroDetail: '#225443', onHero: '#F2F9E9', heroMuted: '#C3DACA',
    danger: '#922F38', dangerBg: '#F9E7E7', amber: '#835811',
  },
  dark: {
    bg: '#101D18', panel: '#172820', field: '#20372B', text: '#EFF6EE', muted: '#A9C2B1',
    line: '#345044', accent: '#A8DEBA', mine: '#224836', primary: '#A8DEBA', onPrimary: '#102C21',
    hero: '#173C30', heroDetail: '#285541', onHero: '#F2F9E9', heroMuted: '#C3DACA',
    danger: '#FFC0C3', dangerBg: '#472629', amber: '#F2CE86',
  },
};

export type Theme = (typeof themes)[keyof typeof themes];
export type IconName = ComponentProps<typeof Feather>['name'];

export function Icon({ name, color, size = 20 }: { name: IconName; color: string; size?: number }) {
  return <Feather name={name} color={color} size={size} accessible={false} />;
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  theme: Theme;
  icon?: IconName;
  iconOnly?: boolean;
  variant?: 'primary' | 'tonal' | 'plain' | 'danger';
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, onPress, theme, icon, iconOnly, variant = 'plain', disabled, busy, style }: ButtonProps) {
  const foreground = variant === 'primary' ? theme.onPrimary : variant === 'danger' ? theme.danger : theme.accent;
  const background = variant === 'primary' ? theme.primary : variant === 'tonal' ? theme.field : variant === 'danger' ? theme.dangerBg : 'transparent';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled || !!busy, busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button, iconOnly && styles.iconButton, { backgroundColor: background }, style,
        (disabled || busy) && styles.disabled, pressed && styles.pressed,
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={foreground} /> : icon && <Icon name={icon} color={foreground} />}
      {!iconOnly && <Text style={[styles.buttonLabel, { color: foreground }]}>{label}</Text>}
    </Pressable>
  );
}

export function Avatar({ name, theme, size = 48 }: { name: string; theme: Theme; size?: number }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join('').toUpperCase();
  return (
    <View accessible={false} style={[styles.avatar, { width: size, height: size, borderRadius: size * 0.33, backgroundColor: theme.mine }]}>
      <Text accessible={false} style={[styles.initials, { color: theme.accent, fontSize: size * 0.32 }]}>{initials || '?'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 48, minWidth: 48, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 9, flexDirection: 'row', gap: 8, justifyContent: 'center', alignItems: 'center' },
  iconButton: { width: 48, paddingHorizontal: 0 },
  buttonLabel: { fontSize: 14, fontWeight: '700', flexShrink: 1, textAlign: 'center' },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.76 },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  initials: { fontWeight: '800' },
});
