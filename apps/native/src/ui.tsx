import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native'

export const C = {
  bg: '#0b0c11',
  card: '#191b25',
  inset: '#2d3041',
  border: '#353848',
  text: '#ffffff',
  soft: '#e1e3f0',
  muted: '#bcc0d3',
  accent: '#a7adff',
  green: '#8ce5c0',
  red: '#ff929b',
  ink: '#0b0c11',
} as const

const colors = {
  primary: [C.accent, C.ink],
  secondary: [C.inset, C.text],
  ghost: ['transparent', C.accent],
  danger: [C.red, C.ink],
} as const

type Props = {
  label: string
  onPress: () => void
  icon?: ReactNode
  variant?: keyof typeof colors
  disabled?: boolean
  style?: StyleProp<ViewStyle>
}

export function Button({
  label,
  onPress,
  icon,
  variant = 'primary',
  disabled = false,
  style,
}: Props) {
  const [backgroundColor, color] = colors[variant]
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        { backgroundColor },
        style,
        pressed && s.pressed,
        disabled && s.disabled,
      ]}
    >
      {icon}
      <Text style={[s.buttonLabel, { color }]}>{label}</Text>
    </Pressable>
  )
}

export function IconButton({
  label,
  onPress,
  icon,
  disabled = false,
  style,
  variant = 'secondary',
}: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={onPress}
      style={({ pressed }) => [
        s.round,
        { backgroundColor: colors[variant][0] },
        style,
        pressed && s.pressed,
        disabled && s.disabled,
      ]}
    >
      {icon}
    </Pressable>
  )
}

const s = StyleSheet.create({
  button: {
    minHeight: 52,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
  },
  buttonLabel: { fontSize: 16, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  round: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.45 },
})
