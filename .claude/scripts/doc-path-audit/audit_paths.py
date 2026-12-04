"""Base paths for the doc-path audit tools, local or cloud.

Cloud sessions (CLAUDE_CODE_REMOTE=true) have no user-level ~/.claude: they
read only the repo's .claude/. So the Claude base is <repo>/.claude in the
cloud and ~/.claude locally. Transcripts are found from the transcript_path the
hook records, so their location never has to be guessed.
"""
import os, subprocess, tempfile

TEMP = tempfile.gettempdir()
MARKER = os.path.join(TEMP, "claude-doc-path-audit.active")
TRANSCRIPT_NOTE = os.path.join(TEMP, "claude-doc-path-audit.transcript")


def is_cloud():
    return os.environ.get("CLAUDE_CODE_REMOTE") == "true"


def project_dir():
    if os.environ.get("CLAUDE_PROJECT_DIR"):
        return os.environ["CLAUDE_PROJECT_DIR"]
    try:
        return subprocess.run(["git", "rev-parse", "--show-toplevel"], capture_output=True,
                              text=True, check=True).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return os.getcwd()


def claude_base():
    if is_cloud():
        return os.path.join(project_dir(), ".claude")
    return os.path.join(os.path.expanduser("~"), ".claude")


def agents_dir():
    return os.path.join(claude_base(), "agents")


def transcripts_dir(session_id):
    """The folder that holds <session_id>/subagents/, found from the hook's note."""
    try:
        with open(TRANSCRIPT_NOTE, encoding="utf-8") as fh:
            path = fh.read().strip()
    except OSError:
        return None
    folder = os.path.dirname(path)
    while folder and os.path.dirname(folder) != folder:
        if os.path.isdir(os.path.join(folder, session_id, "subagents")):
            return folder
        folder = os.path.dirname(folder)
    return None
