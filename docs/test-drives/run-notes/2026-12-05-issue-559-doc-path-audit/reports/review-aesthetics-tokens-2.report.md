# Baseline: review-aesthetics-tokens #2 (audit-review-aesthetics-tokens)

Transcript: agent-a20a31cc5aa0cb28f.jsonl

STYLE lens review of src/features/settings/screens/settings/. Source-only, nothing run. No report file written (this run said to return findings directly). No P1 or P2 findings.

Branch caveat: I reviewed the checked-out branch doc-path-audit/2026-12-04 at d90d554e. No local `reorg-settings` branch exists, and I did not switch. Rerun against reorg-settings if it changed these files.

Summary

- Hex and raw values: none. index.styles.ts uses only theme.colors, spacing, layout, radius and textVariants. index.tsx has no inline style={{. Icon size uses theme.iconSize.md.
- Inline copy: none. Titles, labels and templates in index.tsx and the five dialog files come from settingsCopy, authCopy, commonCopy, navigationCopy, organizationCopy, accountDeletionCopy and userDataDeletionCopy. I checked only titles and labels in the dialogs, not every body string.
- Spacing rhythm is sound. The host `inner` owns inter-card spacing (gap lg), cards carry no margin, gutters come from root, paddingBottom xxl clears the last card, content is capped at contentMaxWidth on wide screens, and there is no space-between filler. The divider comment checks out (gap md + margin xs = 16dp each side).
- Glass: all cards use GlassSurface kind="card" with no nesting. Styles use StyleSheet.create((theme, rt) => …).

P3 findings (source, confirmed unless noted)

- STYLE-1: index.styles.ts:21 `header: { gap: theme.spacing.xs, marginTop: theme.spacing.lg }`. The header holds one title, so the gap does nothing. The marginTop adds a second top inset on top of rt.insets.top, which is a per-element margin where the host should own spacing. Move it to inner padding or drop it. Also, `styles.subtitle` at line 22 is not used in the header.
- STYLE-2: index.styles.ts:36 `height: 1` on the divider is a raw literal. Use a hairline token or StyleSheet.hairlineWidth, which the standards allow.
- STYLE-3 (plausible): the sign-in card status text uses styles.subtitle (index.tsx:266, 292) while the equivalent Communications status uses styles.hint (:173). Both resolve to bodySmall and muted. Same role, two names, drift risk. Use one.
- STYLE-4: index.tsx:190 a bare TextButton "Membership" sits between glass cards with no card around it, so its edge and tap area differ from the other controls. Put it in a card, or confirm in ui-ux/current-state that it is intended.
- STYLE-5: index.tsx:201-207 keys the photo and developer groups by display copy (`title === settingsCopy.developer`). It is not visual, but it ties logic to copy. Use a group id.

Not reviewed: contrast ratios (themes.ts not read), the latest docs/reviews ui-ux review, docs/agents/ui-ux/current-state files, internals of shared ToggleRow, AppButton, SegmentedControl and DialogShell, body copy inside the dialogs, and the tests in **tests** against the STYLE test criteria.

Memory: nothing from stored memory was used or needs saving.

WHY lines

- WHY code-review-protocol.md: the task prompt said to read it first. It gave the report format and evidence rules.
- WHY ui-ux-standards.md: the task prompt listed it. It gave the token, copy and spacing rules.
- WHY src/features/settings/screens/settings/: the task named this folder (listing and line counts). The audit branch is checked out, not reorg-settings.
- WHY index.styles.ts: it was in that folder and holds the screen's styles.
- WHY grep for hex, rgb, inline style, fontSize, margin and padding in *.tsx: the task asked me to flag hex and raw values. It found nothing relevant.
- WHY index.tsx: the grep found no raw values, so I read it for copy literals and layout.
- WHY grep for title=, label= and accessibilityLabel in the dialog files and DeletionIdentityStep.tsx: the task asked me to flag inline copy. All matches use copy config.
