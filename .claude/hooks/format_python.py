"""Claude Code hook: format Python files with black after Claude edits them.

Claude sends details about the edit as JSON on stdin. This script reads the
file path from that JSON and runs black on it, but only for .py files.
"""

import json
import subprocess
import sys


def main():
    # Claude passes the edit details in as JSON text.
    hook_input = json.load(sys.stdin)
    file_path = hook_input.get("tool_input", {}).get("file_path", "")

    # Skip anything that is not a Python file.
    if not file_path.endswith(".py"):
        return

    subprocess.run(["python", "-m", "black", file_path, "--quiet"])


if __name__ == "__main__":
    main()
