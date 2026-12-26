# Gallery workflow

The Gallery is one page backed by `src/data/gallery.json`. The same local
manager and processing pipeline run on macOS and Windows:

```sh
npm run gallery
```

The manager creates a maximum-2560 px display WebP and a 720 px thumbnail,
extracts a safe EXIF subset, detects duplicates by the original file's SHA-256
hash, resolves available GPS coordinates to an English place hierarchy down to
the county or municipality level, uploads derivatives to R2, and updates the
shared manifest. Generic administrative suffixes are omitted, and exact
coordinates are not published.

Original photographs remain local. They are never uploaded to R2.

## macOS: import from Apple Photos

1. In Photos, create an album named `Website Gallery` and add photographs to it.
2. Open **System Settings → Privacy & Security → Full Disk Access**.
3. Enable the application that actually runs the command: **Visual Studio
   Code** when using its integrated terminal, or **Terminal/iTerm** when using
   that application. Fully quit and reopen it afterward.
4. Run `npm run gallery` and leave **Apple Photos album** selected.
5. Choose whether display images receive the site mark, then start the sync.

`osxphotos` is installed in `~/.local/bin`. It incrementally exports unmodified
originals to `.gallery-cache/source`. After a derivative has uploaded
successfully, the manager deletes only that temporary export and its sidecar.
It never modifies or deletes anything inside Photos.

To add places to photographs imported before location support was added, run
the following once on the Mac:

```sh
npm run gallery:locations
```

This temporarily re-exports the album, matches originals to existing records by
content hash, updates only `src/data/gallery.json`, and removes the temporary
copies. It does not re-upload or delete any R2 objects.

The manager can also import an ordinary folder on macOS by selecting **Folder**.

## Windows: import a folder directly

1. Pull the latest website repository and run `npm ci` if dependencies are not
   present on that computer.
2. Restore the private `gallery-r2-config.json` backup to the project root,
   or copy `gallery-r2-config.example.json` to that name and fill in the R2 values.
   PicGo and OneDrive are not required on Windows.
3. Run `npm run gallery`.
4. Select **Folder**, click **Choose…**, and select the folder containing the
   original photographs.
5. Choose the watermark setting and start the sync.

The folder is scanned recursively. Successfully processed files, duplicates,
and failed files all remain untouched in their original locations. Quoted paths
copied from Windows Explorer are accepted in the path field as well.

HEIC and HEIF files are decoded locally using
[`heic-decode`](https://github.com/catdad-experiments/heic-decode) in a worker thread
on Windows and macOS. RGBA pixels feed directly into the WebP pipeline,
without an intermediate JPEG or a platform-specific conversion command.
The manager remains responsive while decoding. If a file cannot be decoded,
the job reports that file and suggests exporting it as JPEG; other photographs
continue importing, and the original remains unchanged.

## R2 configuration

The manager automatically reads the existing PicGo S3/R2 configuration from:

- macOS: `~/Library/Application Support/picgo/data.json`
- Windows: `%APPDATA%\picgo\data.json`
- PicGo CLI fallback: `~/.picgo/config.json`

It can also read `gallery-r2-config.json` in the project root, accepting either
the minimal fields in `gallery-r2-config.example.json` or a copied PicGo
configuration. The real configuration is ignored by Git and must be backed up
and transferred separately. It contains credentials in plain text; never commit
or share the real file. Code is synchronized through GitHub.

Alternatively, the following local environment variables can be supplied:

```text
GALLERY_R2_ENDPOINT
GALLERY_R2_BUCKET
GALLERY_R2_ACCESS_KEY_ID
GALLERY_R2_SECRET_ACCESS_KEY
GALLERY_R2_FORCE_PATH_STYLE=true   # optional
GALLERY_PUBLIC_ORIGIN=https://img.mockingbird.team   # optional
```

Credentials are never copied into the repository or exposed to the public
Gallery page.

## Titles, places, and descriptions

The import creates editable metadata fields in `src/data/gallery.json`:

```json
{
  "title": { "zh": "", "en": "Optional English title" },
  "caption": { "zh": "", "en": "Longer lightbox description" },
  "location": { "zh": "", "en": "Yangpu, Shanghai, China" }
}
```

The archive view uses the optional English title, English county/district or
municipality-level place, exact date, and camera model. The longer caption and
complete technical EXIF remain available in the lightbox. If `title` is absent,
older entries may use `caption` as the title for compatibility.

Match place names to existing Gallery entries before publishing. Use English
names from the district/county outward: `Xihu, Hangzhou, Zhejiang, China` or
`Jiading, Shanghai, China`. Omit generic administrative suffixes such as
`District`, `County`, and `Province`, and do not repeat a municipality as both
city and province. Preserve meaningful names such as `Inner Mongolia` and
`Urad Rear Banner`.

Reverse-geocoding results are provisional: the service can omit a district or
return a district in the city field. Check the full hierarchy against existing
names and the photographed location; do not publish a shortened name merely
because the lookup succeeded. Keep the Chinese field empty when following the
existing English-only Gallery convention.

## Publishing and device migration

Before importing on a new computer, pull the latest `main` branch so the manager
sees every photo already present in `src/data/gallery.json`. After checking
`/gallery` locally, run `npm run publish -- "Update gallery"` to validate, commit
and push the manifest. Original photo folders and R2 configuration need their
own private backups. If two computers import at once, reconcile the manifest
before publishing.

`.gallery-cache/` is local and ignored by Git. On macOS it includes the
`osxphotos` incremental-export database; do not delete that database unless the
Photos album should be treated as a fresh export.
