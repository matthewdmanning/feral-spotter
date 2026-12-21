# Settings screens: UX best practices

General guidance for organizing in-app settings so they are clear, easy to navigate and uncluttered. This is a reference, not project rules. The project's own rules for Settings are in [ui-ux-standards.md](../agents/ui-ux-standards.md#settings-screens).

Sources:

- [D] Android Developers, Settings pattern: <https://developer.android.com/design/ui/mobile/guides/patterns/settings>
- [S] Android Open Source Project, Settings design guidelines: <https://source.android.com/docs/core/settings/settings-guidelines>
- [A] Apple Human Interface Guidelines, Settings: <https://developer.apple.com/design/human-interface-guidelines/settings>
- [U] Uxcel, Settings best practices: <https://uxcel.com/lessons/settings-best-practices-572>

## What belongs in settings

- Put infrequently changed preferences in settings. Put frequent actions and contextual preferences next to the feature they affect [D].
- Keep account management, app information (version, licenses), help and feedback off the settings overview; give them their own destinations [D].
- Do not repeat device-level settings, and never override them: they can be a person's accessibility needs [D][S].
- Choose defaults most people would pick: neutral, low-risk and not interrupting [D].
- On iOS, keep settings inside the app; only rarely changed options belong in the system Settings app. In-app settings should be easy to find, but not prominent [A].

## Structure and navigation

- Settings is usually a secondary destination. When it is in the main navigation, put it last, after every other destination except Help [D].
- Keep each screen short: more than 10–15 items overwhelms. From about 15 settings, move groups to subscreens opened from the overview [D][S].
- The overview shows the most important settings and their current values at a glance [D][S].
- A row that opens a subscreen uses the subscreen's title as its label [D].
- An entity screen (one account, device or organization) holds only settings about that entity [S].
- A setting that belongs in two places gets one screen with an entry point from each place [S].
- Add search only for deep or complex hierarchies [D].
- On wide screens, use a list–detail layout and a maximum content width; do not stretch rows edge to edge [D].

## Grouping and visual clutter

- Group related settings into small groups. Separate groups with containment (cards) and headings, not dividers between every item [D][S].
- A divider marks a group: a group heading always has a divider above it, and so does a footer [S].
- Hide rarely used settings in an "Advanced" group only when there are at least 3 of them; its summary lists what is inside [S].
- Use icons only where they clarify a setting's meaning or show its status [D][S].
- Show secondary text only when the label is not enough; put long explanations on another screen or in a footer [D][S].
- Links inside a settings list are discouraged; put related documents in a footer [S].
- Set destructive actions (delete data, delete account) apart at the bottom, with colour or an icon, to prevent accidental taps [U].

## Labels and status

- Labels are brief and meaningful, start with the key word and may wrap [D][S].
- Use impersonal, neutral wording ("Notifications", not "Notify me"; "Block", not "Never") [S].
- Avoid generic verbs in setting titles (Set, Change, Edit, Manage, Use, Choose) and vague names such as "General" or "Other" [S].
- Do not repeat the section or screen title inside its items [S].
- Show a setting's current value under its label: a specific value, not a description [S][U].

## Controls

- On/off settings that apply at once use a switch; prefer switches to checkboxes [D][S][U].
- Do not mix immediate switches and confirm-first checkboxes on one page [U].
- Choices among a few options use radio buttons in a dialog or child screen [D][S]. Material 3 segmented buttons are an accepted inline control for two to five short options.
- Use a slider for ranges or imprecise values [D].
- One text field opens in a dialog; several fields use a full-screen form [S].
- A dependent setting sits below the setting it depends on and says briefly why it is unavailable [D].
