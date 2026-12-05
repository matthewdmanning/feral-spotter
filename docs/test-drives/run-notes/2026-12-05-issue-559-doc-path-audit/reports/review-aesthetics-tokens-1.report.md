# Baseline: review-aesthetics-tokens #1 (audit-review-aesthetics-tokens)

Transcript: agent-a80cff7453d7d7fc1.jsonl

STYLE review of Settings screens on reorg-settings. No report file written (instructions said not to write report files). All findings basis: source; nothing run.

Version reviewed: the checkout is doc-path-audit/2026-12-04 at d90d554e, where index.tsx is still the old monolith. reorg-settings exists only as origin/reorg-settings at 72e493d3. I read that version with git show and did not switch branches. Files: index.tsx (hub), AccountScreen, PrivacyScreen, PreferencesScreen, SettingsPage, index.styles.ts.

Summary

- Hex colours: none in any screens/settings file on either branch. The only '#' matches are issue numbers in comments.
- Inline copy: none. All titles, labels and templates come from settingsCopy, authCopy, navigationCopy, commonCopy and organizationCopy. I did not audit those copy files.
- Spacing and tokens: all spacing, radius, gap, icon size, text variant and colour values use theme tokens. Raw values are only the 1px divider and 100%/flex structural values.
- Counts: 0 P1, 0 P2, 4 P3.

Findings (all P3, confirmed unless noted)

- STYLE-1: index.styles.ts, divider has raw height: 1, and its comment hard-codes "card gap (12)" and "16dp". Use StyleSheet.hairlineWidth or a border token, and drop the numbers from the comment so it cannot go stale.
- STYLE-2: PreferencesScreen.tsx, uneven divider rhythm in the Photos card. Toggles are separated by dividers, but the capture-priority SegmentedControl follows the last toggle with no divider. It is reachable only with experimentalCamera on Android or iOS. Fix: add a divider before it, or group it separately.
- STYLE-3: AccountScreen.tsx, the Subscribe action changes size by state. It is size="compact" inside actionRow, but a full-size AppButton secondary ("Add email" or "Subscribe") in the no-email state. This conflicts with the standard that sizing stays consistent across states. Pick one size or record the difference as intentional.
- STYLE-4 (plausible): PrivacyScreen.tsx uses navigationCopy.agreement beside settingsCopy.dataPolicy and settingsCopy.privacyPolicy. AccountScreen uses settingsCopy.account while the hub uses navigationCopy.settingsAccount. Check for duplicated vocabulary or owner drift. Not a central-config violation.

Clean checks

- Cards use GlassSurface kind="card" with no nesting.
- The host inner column owns inter-card gap (spacing.lg); cards add no margins.
- Content is capped with contentMaxWidth at the md breakpoint.
- SettingsPage uses variants for the tab versus pushed top inset, so there is no double inset.
- actionRow and linkRow use minHeight: controlHeight.touchTarget and wrap at large font sizes.
- Icons use theme.iconSize.*. Foregrounds are text, muted and accent tokens. No background token is used as a foreground.
- No space-between filler in the screen layout.
- Headings carry accessibilityRole="header".

Handoffs

- review-navigation-ui: the hub rows in index.tsx are a hand-rolled Pressable with accessibilityRole="link", selectionHaptic and router.push. Check whether a shared row component should own this.

Test findings: not reviewed. I did not open **tests**/.

Not reviewed

- Contrast: no ratios computed, and themes.ts was not read. This includes muted hints and carets on glass in both themes.
- Dialog files (AccountDeletionDialogs, DeletionIdentityStep, PasswordResetDialog, ProviderSwitchDialog, UserDataDeletionDialogs): grepped for hex, inline styles and literals only (none found); not read for layout.
- settingsCopy.ts, the shared ToggleRow, SegmentedControl and AppButton, current-state docs, and the latest review-ui-ux doc (so I did not check whether earlier findings are still unfixed).
- No device checks.

Memory: nothing new to save. I did not use any memory notes.

WHY lines

- WHY code-review-protocol.md: the task prompt said to read it first. It helped with the report format and severity rules.
- WHY ui-ux-standards.md: the task prompt listed it under "Also read". It helped with the spacing, token and copy rules.
- WHY src/features/settings/screens/settings/**: the task named this folder. The glob listed the files.
- WHY index.styles.ts: the task asked about spacing and token use. It helped.
- WHY index.tsx: the main screen, to check for inline copy and inline styles. It helped.
- WHY git branch --show-current and git rev-parse (Bash): to report the branch and sha for the protocol header. It showed the checkout is not reorg-settings.
- WHY grep for hex, fontSize and inline styles over the settings folder: the task asked for hex colours and inline copy.
- WHY grep for string-literal patterns over the same folder: the same reason, for copy literals.
- WHY git branch -a and wc -l: to confirm reorg-settings exists. It exists only on the remote.
- WHY git diff against origin/reorg-settings: to see whether my checkout matched the target branch. It did not, so I switched to git show.
- WHY git ls-tree and git show of index.styles.ts and index.tsx on origin/reorg-settings: to review the actual target branch files.
- WHY git show of SettingsPage, AccountScreen, PrivacyScreen and PreferencesScreen, plus the hex and literal scan across the branch's settings files: these files exist only on reorg-settings. The scan covered the files I had not read in full.
