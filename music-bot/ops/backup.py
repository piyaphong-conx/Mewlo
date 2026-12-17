#!/usr/bin/env python3
"""Online SQLite backup, restore verification and 30-day local retention."""
import datetime, pathlib, sqlite3, sys
source = pathlib.Path(sys.argv[1] if len(sys.argv)>1 else "/opt/max-music-git/music-bot/data/music.sqlite")
dest = pathlib.Path(sys.argv[2] if len(sys.argv)>2 else "/var/backups/mewlo")
dest.mkdir(parents=True, exist_ok=True, mode=0o700)
stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
target = dest / ("music-" + stamp + ".sqlite")
with sqlite3.connect(source.as_uri()+"?mode=ro", uri=True) as src:
    with sqlite3.connect(target) as backup:
        src.backup(backup)
target.chmod(0o600)
with sqlite3.connect(target.as_uri()+"?mode=ro",uri=True) as backup:
    assert backup.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    tables = [x[0] for x in backup.execute("SELECT name FROM sqlite_master WHERE type='table'")]
    assert "rooms" in tables
    with sqlite3.connect(":memory:") as restored:
        backup.backup(restored)
        assert restored.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        assert restored.execute("SELECT count(*) FROM rooms").fetchone() == backup.execute("SELECT count(*) FROM rooms").fetchone()
cutoff = datetime.datetime.now().timestamp() - 30*86400
for old in dest.glob("music-*.sqlite"):
    if old != target and old.stat().st_mtime < cutoff:
        old.unlink()
print("Backup and restore verified:",target.name)
