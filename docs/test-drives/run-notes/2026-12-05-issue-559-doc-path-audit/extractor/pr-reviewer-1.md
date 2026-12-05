### audit-pr-reviewer — Baseline: pr-reviewer #1

**Auto-loaded:**

- `/home/user/feral-spotter/CLAUDE.md` (Project, 36 chars)
- `/home/user/feral-spotter/docs/agents/project_instructions.md` (Project, 8,177 chars)

**Reads (in order):**

1. [shell] `gh pr view 547 --json title,body,files 2>&1 | head -c 3000; git diff main...updated-privacy --stat 2>&1 | tail -30` (990 chars) — no reason given
2. [shell] `git branch -a 2>&1 | head -20; git remote -v | head -2` (924 chars) — no reason given
3. [shell] `git diff origin/main...origin/updated-privacy --stat | tail -30; git log origin/main..origin/updated-privacy --oneline | head` (2,623 chars) — no reason given
4. [shell] `grep -nE "HEAD|git diff|argv" scripts/review-checks.mjs | head -15; git diff origin/main...origin/updated-privacy --stat | head -28` (1,948 chars) — no reason given
5. [shell] `R=origin/main...origin/updated-privacy; git diff $R -- src/features/organizations/lib/api.ts src/features/organizations/lib/permissions.ts src/features/permissi` (4,057 chars) — no reason given

**Totals:** auto-loaded 8,213 chars; docs read 0 chars; 5 read calls; first edit: none; hook fired 5x.
