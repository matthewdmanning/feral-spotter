import { StyleSheet } from 'react-native-unistyles'

export const styles = StyleSheet.create((theme) => ({
  card: {
    borderRadius: theme.radius.xl,
  },
  inner: { padding: theme.layout.cardPadding, gap: theme.spacing.md },
  section: { gap: theme.spacing.sm },
  title: { ...theme.textVariants.heading, color: theme.colors.text },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.md },
}))
