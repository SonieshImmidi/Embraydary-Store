import io
import os
import zipfile
from dataclasses import dataclass
from pathlib import PurePosixPath, PureWindowsPath


SUPPORTED_EXTENSIONS = {
    ".dst", ".dsb", ".dsz", ".pes", ".pec", ".jef", ".jef+", ".sew",
    ".exp", ".vp3", ".vip", ".hus", ".xxx", ".tap", ".pcs", ".pcd",
    ".pcm", ".cnd", ".emd", ".ksm", ".u01", ".emb", ".art", ".jan",
    ".svg", ".ai", ".eps", ".cdr", ".dxf", ".pdf", ".png", ".jpg",
    ".jpeg", ".bmp",
}


@dataclass(frozen=True)
class ArchiveEntry:
    filename: str
    content: bytes


@dataclass(frozen=True)
class ArchiveReport:
    accepted: list[ArchiveEntry]
    skipped: list[dict[str, str]]


def inspect_archive(
    payload: bytes,
    *,
    max_archive_bytes: int,
    max_entries: int,
    max_total_bytes: int,
    max_file_bytes: int,
    max_compression_ratio: int,
) -> ArchiveReport:
    if len(payload) > max_archive_bytes:
        raise ValueError("ZIP archive exceeds the upload size limit.")
    try:
        archive = zipfile.ZipFile(io.BytesIO(payload))
    except (zipfile.BadZipFile, OSError) as exc:
        raise ValueError("The uploaded ZIP is corrupt or invalid.") from exc

    accepted: list[ArchiveEntry] = []
    skipped: list[dict[str, str]] = []
    total_size = 0
    entries = archive.infolist()
    if len(entries) > max_entries:
        raise ValueError("ZIP archive contains too many entries.")

    with archive:
        for info in entries:
            name = info.filename
            path = PurePosixPath(name.replace("\\", "/"))
            windows_path = PureWindowsPath(name)
            if info.is_dir():
                continue
            if (
                path.is_absolute()
                or windows_path.is_absolute()
                or windows_path.drive
                or ".." in path.parts
                or ".." in windows_path.parts
            ):
                skipped.append({"filename": name, "reason": "Unsafe path."})
                continue
            if path.parts and (
                "__MACOSX" in path.parts or os.path.basename(name) == ".DS_Store"
            ):
                skipped.append({"filename": name, "reason": "Operating-system metadata."})
                continue
            if info.flag_bits & 0x1:
                skipped.append({"filename": name, "reason": "Encrypted ZIP entries are not supported."})
                continue
            if info.file_size > max_file_bytes:
                skipped.append({"filename": name, "reason": "File exceeds the per-file size limit."})
                continue
            if info.file_size > 0 and info.compress_size == 0:
                skipped.append({"filename": name, "reason": "Invalid compression metadata."})
                continue
            if info.compress_size and info.file_size / info.compress_size > max_compression_ratio:
                skipped.append({"filename": name, "reason": "Compression ratio exceeds the safety limit."})
                continue
            if total_size + info.file_size > max_total_bytes:
                skipped.append({"filename": name, "reason": "Archive extracted-size limit exceeded."})
                continue
            extension = path.suffix.lower()
            if extension not in SUPPORTED_EXTENSIONS:
                skipped.append({"filename": name, "reason": "Unsupported file extension."})
                continue

            try:
                content = archive.read(info)
            except (zipfile.BadZipFile, RuntimeError, OSError):
                skipped.append({"filename": name, "reason": "Entry is corrupt or could not be extracted."})
                continue
            if len(content) != info.file_size:
                skipped.append({"filename": name, "reason": "Extracted size does not match archive metadata."})
                continue
            total_size += len(content)
            accepted.append(ArchiveEntry(filename=name, content=content))
    return ArchiveReport(accepted=accepted, skipped=skipped)
