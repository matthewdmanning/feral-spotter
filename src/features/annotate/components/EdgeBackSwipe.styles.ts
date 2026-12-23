import { StyleSheet } from 'react-native-unistyles'

export const styles = StyleSheet.create((theme) => ({
  edge: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: theme.spacing.xl,
  },
  strip: { flex: 1 },
}))
