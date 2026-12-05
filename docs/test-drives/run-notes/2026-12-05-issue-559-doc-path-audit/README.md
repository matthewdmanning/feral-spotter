# Run notes: issue #559 Part B, doc-path audit in a cloud session

These are the raw outputs from the 3x agent test, run on 2026-12-04 and 2026-12-05. The summary report is on issue #559.

## Folders

- **`all-reports.md`:** every run's final report, in one file.
- **`reports/`:** one final report per run, recovered from its transcript.
- **`extractor-rerun.md`:** the fixed extractor's output, which also counts docs read through shell commands.
- **`extractor/`:** the `extract_doc_paths.py` output for each run. `report.md` holds all of them, appended in run order.
- **`patches/`:** the patch checkpoints taken before each reset. Only the code-writer runs changed files.
- **`transcripts/`:** the raw subagent transcripts (`.jsonl`) and metadata (`.meta.json`).
- **`transcripts/excluded/`:** the two navigation-ui #2 attempts that were not counted. One was stopped by the usage limit and the other by hand.

## Not part of the 24 baseline runs

The `wk-code-writer-*` files are not part of the 24 runs.

- They used the original `code-writer` agent, with the audit rules added to the task.
- They ran because the audit agent types had not loaded yet.
