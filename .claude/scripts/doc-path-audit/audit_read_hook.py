"""PreToolUse hook for doc-path audit runs.

Acts only on subagent calls (input has agent_id) while the audit marker file
exists and holds the auditing session's id, or '*' for any session.

- Any operation on node_modules (a path or command that names it, or a package
  install/remove/update command) is denied. Audit runs share the main tree's
  node_modules, so no run may change it.
- Every other read (Read, Grep, Glob, Bash, PowerShell) gets a reminder to write
  a 'WHY <target>:' line, so the transcript records why the agent read it.
"""
import json, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # python -I drops the script dir
from audit_paths import MARKER, TRANSCRIPT_NOTE  # noqa: E402

FILE_TOOLS = {"Read", "Grep", "Glob"}
SHELL_TOOLS = {"Bash", "PowerShell"}
NODE_MODULES_OP = re.compile(
    r"node_modules"
    r"|\b(npm|pnpm|yarn|bun)\s+(install|i|ci|add|remove|rm|uninstall|un|update|up|upgrade|prune|dedupe|link|rebuild)\b"
    r"|\bnpx\s+expo\s+install\b",
    re.I)


def emit(**fields):
    print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", **fields}}))


def main():
    data = json.load(sys.stdin)
    if not data.get("agent_id") or not os.path.exists(MARKER):
        return
    with open(MARKER, encoding="utf-8") as fh:
        if fh.read().strip() not in ("*", data.get("session_id")):  # '*': single-session cloud VM
            return
    if data.get("transcript_path"):  # lets the extractor find transcripts, local or cloud
        with open(TRANSCRIPT_NOTE, "w", encoding="utf-8") as fh:
            fh.write(data["transcript_path"])
    tool, inp = data.get("tool_name", ""), data.get("tool_input", {})
    if NODE_MODULES_OP.search(json.dumps(inp)):
        emit(permissionDecision="deny", permissionDecisionReason=(
            "Doc-path audit: node_modules is shared with the user's tree. "
            "Do not read, change, install or remove packages. Continue without it."))
        return
    if tool in FILE_TOOLS:
        target = os.path.basename(str(inp.get("file_path") or "")) or inp.get("pattern", "")
        ask = f"write a line that starts with 'WHY {target}:'"
    elif tool in SHELL_TOOLS:
        ask = "if this command reads files, write a line that starts with 'WHY <file or pattern>:'"
    else:
        return
    emit(additionalContext=(
        f"Doc-path audit: if you have not yet, {ask} in your next message. Name the link or "
        f"instruction that led you here, and say if it helped."))


if __name__ == "__main__":
    main()
