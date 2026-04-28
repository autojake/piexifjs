const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { exiftool } = require('exiftool-vendored');
const piexif = require('../piexif');

const filesDir = path.join(__dirname, 'files');
const noExifPath = path.join(filesDir, 'noexif.jpg');
const testOutPath = path.join(filesDir, 'test_out.jpg');

after(async () => {
    await exiftool.end();
    if (fs.existsSync(testOutPath)) {
        fs.unlinkSync(testOutPath);
    }
});

test('Write cross-check: Comprehensive coverage', async () => {
    const jpeg = fs.readFileSync(noExifPath, 'binary');

    const zeroth = {};
    const exif = {};
    const gps = {};
    const first = {};

    // Coverage axes:
    // EXIF types: Ascii, Short, Long, Rational, SRational, Undefined, Byte
    // IFDs: 0th, Exif, GPS, 1st (thumbnail IFD)

    zeroth[piexif.ImageIFD.Make] = "PiexifjsMake"; // Ascii
    zeroth[piexif.ImageIFD.Orientation] = 3; // Short
    zeroth[piexif.ImageIFD.ImageWidth] = 50; // Long (matches noexif.jpg)
    zeroth[piexif.ImageIFD.XResolution] = [300, 1]; // Rational
    zeroth[piexif.ImageIFD.Software] = "Piexifjs"; // Ascii

    exif[piexif.ExifIFD.DateTimeOriginal] = "2023:10:10 10:10:10"; // Ascii
    exif[piexif.ExifIFD.ExposureTime] = [1, 100]; // Rational
    exif[piexif.ExifIFD.ISOSpeedRatings] = 800; // Short
    exif[piexif.ExifIFD.BrightnessValue] = [10, 1]; // SRational
    // UserComment is Undefined. Per spec, first 8 bytes are encoding.
    exif[piexif.ExifIFD.UserComment] = "ASCII\x00\x00\x00SomeComment";
    // LensSpecification: Rational array
    exif[piexif.ExifIFD.LensSpecification] = [[1, 1], [1, 1], [1, 1], [1, 1]];

    gps[piexif.GPSIFD.GPSVersionID] = [2, 3, 0, 0]; // Byte
    gps[piexif.GPSIFD.GPSLatitudeRef] = "N"; // Ascii
    gps[piexif.GPSIFD.GPSLatitude] = [[35, 1], [39, 1], [10, 1]]; // Rational

    // 1st IFD and thumbnail handling
    const thumbnail = fs.readFileSync(noExifPath, 'binary');
    first[piexif.ImageIFD.Make] = "ThumbMake";
    first[piexif.ImageIFD.ImageWidth] = 50;

    const exifObj = {"0th":zeroth, "Exif":exif, "GPS":gps, "1st":first, "thumbnail":thumbnail};
    const exifbytes = piexif.dump(exifObj);
    const newData = piexif.insert(exifbytes, jpeg);

    fs.writeFileSync(testOutPath, newData, 'binary');

    const tags = await exiftool.read(testOutPath, ["-n", "-G1"]);

    assert.strictEqual(tags["IFD0:Make"], "PiexifjsMake", "0th:Ascii match");
    assert.strictEqual(tags["IFD0:Orientation"], 3, "0th:Short match");
    assert.strictEqual(tags["IFD0:ImageWidth"], 50, "0th:Long match");
    assert.strictEqual(tags["IFD0:XResolution"], 300, "0th:Rational match");
    assert.strictEqual(tags["ExifIFD:DateTimeOriginal"].rawValue, "2023:10:10 10:10:10", "Exif:Ascii match");
    assert.strictEqual(tags["ExifIFD:ExposureTime"], 0.01, "Exif:Rational match");
    assert.strictEqual(tags["ExifIFD:ISO"], 800, "Exif:Short match");
    assert.strictEqual(tags["ExifIFD:BrightnessValue"], 10, "Exif:SRational match");
    assert.strictEqual(tags["ExifIFD:UserComment"], "SomeComment", "Exif:Undefined match");
    assert.deepStrictEqual(tags["GPS:GPSVersionID"].split(' ').map(Number), [2, 3, 0, 0], "GPS:Byte match");
    assert.strictEqual(tags["GPS:GPSLatitudeRef"], "N", "GPS:Ascii match");
    assert.ok(Math.abs(tags["GPS:GPSLatitude"] - 35.65277777777778) < 0.0001, "GPS:Rational match");

    assert.strictEqual(tags["IFD1:Make"], "ThumbMake", "1st:Ascii match");
    assert.ok(tags["IFD1:ThumbnailImage"], "Thumbnail presence match");
});

test('Write cross-check: IFD pointer fixup', async () => {
    // Start with a file that has EXIF to test IFD pointer fixup when re-dumping
    const sourceJpeg = path.join(filesDir, 'r_canon.jpg');
    const jpegData = fs.readFileSync(sourceJpeg, 'binary');

    const exifObj = piexif.load(jpegData);

    // Modify tags in several IFDs to force relocation
    exifObj["0th"][piexif.ImageIFD.Software] = "PiexifFixup";
    exifObj["Exif"][piexif.ExifIFD.UserComment] = "ASCII\x00\x00\x00FixupComment";
    exifObj["GPS"][piexif.GPSIFD.GPSMapDatum] = "WGS-84";

    const exifbytes = piexif.dump(exifObj);
    const newData = piexif.insert(exifbytes, jpegData);

    fs.writeFileSync(testOutPath, newData, 'binary');

    const tags = await exiftool.read(testOutPath, ["-n", "-G1"]);

    assert.strictEqual(tags["IFD0:Software"], "PiexifFixup");
    assert.strictEqual(tags["ExifIFD:UserComment"], "FixupComment");
    assert.strictEqual(tags["GPS:GPSMapDatum"], "WGS-84");
    assert.strictEqual(tags["IFD0:Make"], "Canon");
});

test('Read cross-check: ExifTool writes -> piexifjs reads', async () => {
    const tempFile = path.join(filesDir, 'test_read.jpg');
    if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
    fs.copyFileSync(noExifPath, tempFile);

    try {
        await exiftool.write(tempFile, {
            "IFD0:Orientation#": 6,
            "IFD0:Make": "ExifToolMake",
            "IFD0:XResolution": 72,
            "ExifIFD:DateTimeOriginal": "2024:01:01 12:00:00",
            "ExifIFD:ExposureTime": "1/60",
            "ExifIFD:BrightnessValue": -1,
            "ExifIFD:UserComment": "ExifToolComment",
            "GPS:GPSVersionID": "2.2.0.0",
            "GPS:GPSLatitude": 45.5,
            "GPS:GPSLatitudeRef": "N"
        });

        const jpeg = fs.readFileSync(tempFile, 'binary');
        const exifObj = piexif.load(jpeg);

        assert.strictEqual(exifObj["0th"][piexif.ImageIFD.Make], "ExifToolMake");
        assert.strictEqual(exifObj["0th"][piexif.ImageIFD.Orientation], 6);
        assert.deepStrictEqual(exifObj["0th"][piexif.ImageIFD.XResolution], [72, 1]);
        assert.strictEqual(exifObj["Exif"][piexif.ExifIFD.DateTimeOriginal], "2024:01:01 12:00:00");
        assert.deepStrictEqual(exifObj["Exif"][piexif.ExifIFD.ExposureTime], [1, 60]);
        assert.deepStrictEqual(exifObj["Exif"][piexif.ExifIFD.BrightnessValue], [-1, 1]);

        const userComment = exifObj["Exif"][piexif.ExifIFD.UserComment];
        // ExifTool prepends 'ASCII\0\0\0' by default.
        assert.ok(userComment.includes("ExifToolComment"));

        assert.deepStrictEqual(exifObj["GPS"][piexif.GPSIFD.GPSVersionID], [2, 2, 0, 0]);
        assert.strictEqual(exifObj["GPS"][piexif.GPSIFD.GPSLatitudeRef], "N");
        assert.deepStrictEqual(exifObj["GPS"][piexif.GPSIFD.GPSLatitude], [[45, 1], [30, 1], [0, 1]]);

    } finally {
        if (fs.existsSync(tempFile)) {
            fs.unlinkSync(tempFile);
        }
        if (fs.existsSync(tempFile + "_original")) {
            fs.unlinkSync(tempFile + "_original");
        }
    }
});

function cleanString(s) {
    if (typeof s !== 'string') return s;
    return s.replace(/\0+$/, '').trim();
}

test('Cross-check all sample files', async () => {
    const files = fs.readdirSync(filesDir).filter(f => f.endsWith('.jpg') && f !== 'noexif.jpg');

    for (const file of files) {
        const filePath = path.join(filesDir, file);
        const jpeg = fs.readFileSync(filePath, 'binary');

        const piexifData = piexif.load(jpeg);
        const etData = await exiftool.read(filePath, ["-n", "-G1"]);

        if (piexifData["0th"][piexif.ImageIFD.Make]) {
            assert.strictEqual(cleanString(piexifData["0th"][piexif.ImageIFD.Make]), cleanString(etData["IFD0:Make"]), `Make mismatch in ${file}`);
        }
        if (piexifData["0th"][piexif.ImageIFD.Model]) {
            assert.strictEqual(cleanString(piexifData["0th"][piexif.ImageIFD.Model]), cleanString(etData["IFD0:Model"]), `Model mismatch in ${file}`);
        }
    }
});
