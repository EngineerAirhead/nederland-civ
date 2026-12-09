"""Pack only the built document root into a reproducible upload archive."""
import gzip
from pathlib import Path
import tarfile
from tempfile import NamedTemporaryFile

ROOT = Path(__file__).resolve().parents[1]
dist = ROOT / "dist"
release = ROOT / "releases" / "nederland-civ.tar.gz"
release.parent.mkdir(exist_ok=True)
with NamedTemporaryFile(dir=release.parent, delete=False) as tmp:
    path = Path(tmp.name)
try:
    with path.open("wb") as raw, gzip.GzipFile(filename="", fileobj=raw, mode="wb", mtime=0) as stream:
        with tarfile.open(fileobj=stream, mode="w|") as archive:
            for file in sorted(dist.rglob("*")):
                if file.is_file():
                    info = tarfile.TarInfo(file.relative_to(dist).as_posix())
                    info.size = file.stat().st_size
                    info.mode = 0o644
                    with file.open("rb") as source:
                        archive.addfile(info, source)
    path.chmod(0o644)
    path.replace(release)
finally:
    path.unlink(missing_ok=True)
print(release)
