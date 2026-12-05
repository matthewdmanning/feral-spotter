"""List what each subagent run auto-loaded and read, from Claude Code transcripts.

Usage:
  python -I extract_doc_paths.py --session ID [--dir TRANSCRIPTS_DIR] [--match TEXT] [--out FILE]

Runs live in <dir>/<session>/subagents/agent-*.jsonl with a .meta.json beside
each. Without --dir, the folder comes from the transcript_path the audit hook
recorded, so this works locally and in cloud sessions. A run is kept when
--match appears in its meta description or agentType.

Per run: the auto-loaded instruction files, then each Read/Grep/Glob call and
shell command in order, with the size of what it returned and the reason the
agent gave (its 'WHY ...:' line, else the next text it wrote). A shell command
that prints a doc (cat, sed, grep, git show ref:path, ...) is tagged [doc-shell]
and counts toward docs read. The first
Edit/Write/NotebookEdit call is marked, so reads before work can be told apart.
"""
import argparse, glob, json, os, re, shlex, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # python -I drops the script dir
from audit_paths import transcripts_dir  # noqa: E402

READ_TOOLS = {"Read", "Grep", "Glob", "Bash", "PowerShell"}
EDIT_TOOLS = {"Edit", "Write", "NotebookEdit"}
DOC_EXTS = (".md", ".mdx", ".txt")
# Shell commands that print file content. wc, ls, find, file and stat print
# only facts about a file, so they are not doc reads.
SHELL_READERS = {"cat", "head", "tail", "sed", "awk", "grep", "egrep", "rg", "less", "more",
                 "nl", "cut", "tac", "get-content", "gc", "type", "select-string"}
PATTERN_FIRST = {"grep", "egrep", "rg", "sed", "awk", "select-string"}  # first operand is a pattern or script
HEREDOC = re.compile(r"<<-?\s*(['\"]?)(\w+)\1.*?\n.*?\n\s*\2\s*(?=\n|$)", re.S)
SEPARATORS = {";", "|", "||", "&", "&&", "\n"}
REDIRECTS = {">", ">>", "<", "<<", "2>", "&>", ">&", "2>>"}


def segments(command):
    """Split a shell command into simple commands, honoring quotes."""
    lex = shlex.shlex(HEREDOC.sub("", command).replace("\n", " ; "), posix=True,
                      punctuation_chars=";&|<>")
    lex.whitespace_split = True
    words = []
    try:
        for tok in lex:
            if tok in SEPARATORS:
                yield words
                words = []
            else:
                words.append(tok)
    except ValueError:  # unbalanced quote: keep what was read
        pass
    yield words


def target_of(name, inp):
    if name == "Read":
        return inp.get("file_path", "")
    if name in ("Bash", "PowerShell"):
        return " ".join(str(inp.get("command", "")).split())[:160]
    where = inp.get("path") or inp.get("glob") or "."
    return f"{name.lower()} {inp.get('pattern', '')!r} in {where}"


def is_doc(path):
    p = path.replace("\\", "/")
    return p.endswith(DOC_EXTS) or "/docs/" in p or p.startswith("docs/")


def shell_doc_reads(command):
    """Doc files a shell command prints, e.g. `cat a.md` or `git show ref:docs/a.md`.

    A doc named only as a redirect target (`cat >> a.md <<EOF`) is a write, and
    heredoc bodies are dropped before parsing.
    """
    docs = []
    for words in segments(str(command)):
        while words and re.match(r"^\w+=", words[0]):  # leading VAR=value
            words = words[1:]
        if not words:
            continue
        verb = os.path.basename(words[0]).lower()
        args = words[1:]
        if verb == "git" and args[:1] == ["show"]:
            args = [a.split(":", 1)[1] for a in args[1:] if ":" in a]
        elif verb not in SHELL_READERS or (verb == "sed" and any(a.startswith("-i") for a in args)):
            continue  # sed -i edits in place
        operands, skip = [], False
        pattern_given = any(a in ("-e", "-f") or a.startswith(("--regexp", "--file")) for a in args)
        for a in args:
            if skip:
                skip = False
            elif a in REDIRECTS or a in ("-e", "-f", "--regexp", "--file"):
                skip = True  # the next word is a redirect target or a pattern
            elif not a.startswith("-"):
                operands.append(a)
        if verb in PATTERN_FIRST and not pattern_given:
            operands = operands[1:]
        for a in operands:
            if is_doc(a) and a not in docs:
                docs.append(a)
    return docs


def kind_of(name, target, docs=()):
    if name in ("Bash", "PowerShell"):
        return "doc-shell" if docs else "shell"
    if name != "Read":
        return "search"
    return "doc" if is_doc(target) else "code"


def result_len(content):
    if isinstance(content, str):
        return len(content)
    return sum(len(c.get("text", "")) for c in content or [] if isinstance(c, dict))


def why_lines(texts):
    lines = (ln.strip().lstrip("-*• ").strip("`") for t in texts for ln in t.splitlines())
    return [ln for ln in lines if ln.startswith("WHY ")]


def pick_reason(call, all_whys):
    # Only a WHY line that names this file counts; position alone would credit
    # a line written for a parallel call. Shell commands match on their words.
    if call["kind"] in ("shell", "doc-shell"):
        words = {w for w in call["target"].replace("/", " ").split() if len(w) > 3}
        words |= {os.path.basename(d) for d in call.get("docs", [])}
        best = max(all_whys, key=lambda w: len(words & set(w.split(":")[0].split())), default="")
        return best[:300] if best and words & set(best.split(":")[0].split()) else ""
    name = os.path.basename(call["target"].replace("\\", "/")).lower()
    return next((w[:300] for w in all_whys if name and name in w.split(":")[0].lower()), "")


def parse_run(jsonl):
    autoload, calls, by_id, stopped, hook_hits, all_texts = [], [], {}, None, 0, []
    current = None  # last read call; collects text written after it
    for line in open(jsonl, encoding="utf-8", errors="ignore"):
        try:
            o = json.loads(line)
        except ValueError:
            continue
        a = o.get("attachment") or {}
        if a.get("type") == "instructions" and not autoload:
            autoload = [(f["path"], f.get("type", ""), len(f.get("content", ""))) for f in a.get("files", [])]
        if a.get("type") == "hook_additional_context" and "Doc-path audit" in json.dumps(a):
            hook_hits += 1
        m = o.get("message") or {}
        content = m.get("content")
        if not isinstance(content, list):
            continue
        for b in content:
            if not isinstance(b, dict):
                continue
            if b.get("type") == "tool_result" and b.get("tool_use_id") in by_id:
                by_id[b["tool_use_id"]]["chars"] = result_len(b.get("content"))
            if o.get("type") != "assistant":
                continue
            if b.get("type") == "text":
                all_texts.append(b["text"])
                if current is not None:
                    current["texts"].append(b["text"])
            if b.get("type") == "tool_use" and b.get("name") == "SubagentHandback":
                all_texts.append(str(b.get("input", {}).get("message", "")))
            if b.get("type") != "tool_use" or b["id"] in by_id:
                continue
            if b["name"] in EDIT_TOOLS and not stopped:
                stopped = f"{b['name']} after read #{len(calls)}"
                by_id[b["id"]] = {"chars": None}
            elif b["name"] in READ_TOOLS:
                inp = b.get("input", {})
                t = target_of(b["name"], inp)
                docs = shell_doc_reads(inp.get("command", "")) if b["name"] in ("Bash", "PowerShell") else []
                current = {"kind": kind_of(b["name"], t, docs), "target": t, "docs": docs,
                           "chars": None, "texts": []}
                calls.append(current)
                by_id[b["id"]] = current
            else:
                by_id[b["id"]] = {"chars": None}
    whys = why_lines(all_texts)
    for c in calls:
        c["reason"] = pick_reason(c, whys)
    return autoload, calls, stopped, hook_hits


def render(meta, autoload, calls, stopped, hook_hits):
    out = [f"### {meta.get('agentType')} — {meta.get('description', '')}", "", "**Auto-loaded:**"]
    out += [f"- `{p}` ({t}, {n:,} chars)" for p, t, n in autoload] or ["- none recorded"]
    out += ["", "**Reads (in order):**"]
    for i, c in enumerate(calls, 1):
        size = f"{c['chars']:,} chars" if c["chars"] is not None else "no result"
        named = f" docs: {', '.join(c['docs'])};" if c.get("docs") else ""
        out.append(f"{i}. [{c['kind']}] `{c['target']}` ({size}){named} — {c['reason'] or 'no reason given'}")
    read_docs = sum(c["chars"] or 0 for c in calls if c["kind"] == "doc")
    shell_docs = sum(c["chars"] or 0 for c in calls if c["kind"] == "doc-shell")
    docs = read_docs + shell_docs
    auto = sum(n for _, _, n in autoload)
    warn = "" if hook_hits else " WARNING: audit hook never fired in this run."
    out += ["", f"**Totals:** auto-loaded {auto:,} chars; docs read {docs:,} chars "
                f"({read_docs:,} by Read, {shell_docs:,} by shell; a shell figure is the whole "
                f"command output, so it can include non-doc text); "
                f"{len(calls)} read calls; first edit: {stopped or 'none'}; "
                f"hook fired {hook_hits}x.{warn}", ""]
    return "\n".join(out)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--session", required=True)
    ap.add_argument("--dir")
    ap.add_argument("--match", default="")
    ap.add_argument("--out")
    args = ap.parse_args()
    folder = args.dir or transcripts_dir(args.session)
    if not folder:
        sys.exit("No transcripts folder: pass --dir, or run an audited agent first so the hook records it.")
    pattern = os.path.join(folder, args.session, "subagents", "agent-*.meta.json")
    sections = []
    for mp in sorted(glob.glob(pattern), key=os.path.getmtime):
        with open(mp, encoding="utf-8") as fh:
            meta = json.load(fh)
        if args.match not in f"{meta.get('description', '')} {meta.get('agentType', '')}":
            continue
        sections.append(render(meta, *parse_run(mp[: -len(".meta.json")] + ".jsonl")))
    text = "\n".join(sections) or "No matching runs."
    if args.out:
        with open(args.out, "a", encoding="utf-8", newline="") as fh:
            fh.write(text + "\n")
    print(text)


if __name__ == "__main__":
    main()
