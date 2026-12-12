"""Check local file targets in repository Markdown links."""

import re
import subprocess
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[2]
INLINE_LINK = re.compile(r"!?\[[^\]]*\]\(\s*(<[^>]+>|[^)\s]+)")
REFERENCE_LINK = re.compile(r"^\s*\[[^\]]+\]:\s*(<[^>]+>|\S+)", re.MULTILINE)


def markdown_files() -> list[Path]:
    """Return repository Markdown files, excluding temporary review artifacts."""
    result = subprocess.run(
        ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", "*.md"],
        cwd=ROOT,
        check=True,
        capture_output=True,
    )
    return [
        ROOT / path.decode()
        for path in result.stdout.split(b"\0")
        if path and not path.decode().startswith(".tmp/")
    ]


def link_targets(markdown: str) -> list[str]:
    """Extract inline and reference-definition targets outside fenced code blocks."""
    markdown = re.sub(r"```.*?```|~~~.*?~~~", "", markdown, flags=re.DOTALL)
    targets = [
        match.group(1).strip("<>")
        for pattern in (INLINE_LINK, REFERENCE_LINK)
        for match in pattern.finditer(markdown)
    ]
    return targets


def main() -> None:
    errors = []
    for markdown_file in markdown_files():
        content = markdown_file.read_text(encoding="utf-8")
        for target in link_targets(content):
            parsed = urlsplit(target)
            if parsed.scheme or not parsed.path:
                continue
            destination = (markdown_file.parent / unquote(parsed.path)).resolve()
            if not destination.exists():
                errors.append(f"{markdown_file.relative_to(ROOT)}: {target}")

    if errors:
        raise SystemExit("Broken local Markdown links:\n" + "\n".join(errors))
    print("All local links in repository Markdown files resolve.")


if __name__ == "__main__":
    main()
