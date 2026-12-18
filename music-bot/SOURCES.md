# Mewlo audio sources

A request keeps its original YouTube video ID and queue key. Mewlo first checks
the local library. If YouTube fails, it checks Internet Archive metadata for
an exact ID, a matching original URL, CC0 1.0 and one unambiguous original file.
The public video ID is sent to archive.org during these checks. The bot never
sends room IDs, names or Discord credentials. An archive license label is
provided by the uploader. Check rights before adding any manual mapping.

## Local library

Place recordings cleared for this use in data/library/ using the 11-character
YouTube ID as the filename, preserving case. Supported extensions include mp3,
opus, wav, ogg, webm, flac and m4a. Use one file per ID. Files must be readable
by the container user. The directory is indexed every ten seconds on demand.
The next local track is warmed by reading up to 64 KiB. No YouTube media is
saved. Keep a separate backup of this directory. Database backups omit it.

## Reviewed Internet Archive mappings

For a verified identical recording with a different archive identifier, create
data/library/archive.json using the following schema. Replace the example
values with the actual ID, item identifier and filename.

    {"VIDEO_ID_11":{"item":"archive-item-id","file":"recording.mp3"}}

Only CC0 items and files up to 100 MiB are accepted. The bot refuses arbitrary
URLs and redirects outside archive.org. Positive metadata is kept for ten
minutes and misses for five. Changes to mappings may take that long to apply.
Preflight checks for the next track prepare metadata when mapped, deferred
or following a YouTube failure. They do not open a second YouTube stream.

## Operations

Inspect sources on the private /health endpoint. A last playback result is
historical. It does not guarantee availability for the next song. A failed
Archive metadata request pauses further lookups for one minute. A failed
local or Archive recording is suppressed for five minutes. An unavailable
song moves behind available songs for retry. Stopping cancels pending playback.
The usage_log events source_start, source_result and backup_lookup record
selection and playback. Tests run with npm test and npm run smoke.
