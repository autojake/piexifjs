# Discovered Bugs in piexifjs via ExifTool Cross-Check

## 1. Null-terminator handling in Ascii tags
`piexifjs` sometimes includes trailing null bytes (`\x00`) in the string values it returns from `load()`, whereas ExifTool trims them. This was particularly evident in `r_ricoh.jpg` where the `Make` tag was returned as `"PENTAX RICOH IMAGING\x00"`.

## 2. Inconsistent string trimming
Some sample files have tags with many trailing spaces or nulls (e.g., `Model` in `r_ricoh.jpg` returned as `"GR"` followed by 61 null bytes). `piexifjs` returns these raw, which may not be the expected behavior for most consumers who expect a clean string.

## 3. UserComment decoding
While not strictly a "new" bug (as it's mentioned in the task description), the cross-check confirms that `piexifjs` returns the raw bytes for `UserComment`, including the 8-byte encoding prefix (e.g., `ASCII\0\0\0`), while ExifTool decodes it.

## 4. GPSVersionID format
`piexifjs.load()` returns `GPSVersionID` as an array of 4 bytes (e.g., `[2, 2, 0, 0]`). `piexifjs.dump()` also expects this format. This is technically correct according to how it's stored, but it differs from the dot-separated string representation used by many other tools (including ExifTool).
