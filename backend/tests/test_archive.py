import io
import zipfile

import pytest

from app.archive import inspect_archive


LIMITS = {
    "max_archive_bytes": 100_000,
    "max_entries": 10,
    "max_total_bytes": 10_000,
    "max_file_bytes": 5_000,
    "max_compression_ratio": 100,
}


def make_zip(entries: list[tuple[str, bytes]]) -> bytes:
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, content in entries:
            archive.writestr(name, content)
    return output.getvalue()


def test_extracts_supported_files_and_reports_unsupported_entries() -> None:
    report = inspect_archive(
        make_zip([("flower.pes", b"design"), ("notes.txt", b"notes")]),
        **LIMITS,
    )

    assert [entry.filename for entry in report.accepted] == ["flower.pes"]
    assert report.skipped == [{"filename": "notes.txt", "reason": "Unsupported file extension."}]


@pytest.mark.parametrize("filename", ["../outside.pes", r"..\\outside.pes", "C:\\outside.pes"])
def test_rejects_archive_path_traversal(filename: str) -> None:
    report = inspect_archive(make_zip([(filename, b"design")]), **LIMITS)

    assert report.accepted == []
    assert report.skipped[0]["reason"] == "Unsafe path."


def test_rejects_archive_over_entry_limit() -> None:
    with pytest.raises(ValueError, match="too many entries"):
        inspect_archive(
            make_zip([(f"{index}.pes", b"x") for index in range(11)]),
            **LIMITS,
        )
