const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const piexif = require('../piexif');

test('nodetest roundtrip', () => {
    const jpeg = fs.readFileSync(path.join(__dirname, 'files/noexif.jpg'), 'binary');
    const data = jpeg;

    const zeroth = {};
    const exif = {};
    const gps = {};
    zeroth[piexif.ImageIFD.Make] = "Make";
    zeroth[piexif.ImageIFD.XResolution] = [777, 1];
    zeroth[piexif.ImageIFD.YResolution] = [777, 1];
    zeroth[piexif.ImageIFD.Software] = "Piexifjs";
    exif[piexif.ExifIFD.DateTimeOriginal] = "2010:10:10 10:10:10";
    exif[piexif.ExifIFD.LensMake] = "LensMake";
    exif[piexif.ExifIFD.Sharpness] = 777;
    exif[piexif.ExifIFD.LensSpecification] = [[1, 1], [1, 1], [1, 1], [1, 1]];
    gps[piexif.GPSIFD.GPSVersionID] = [7, 7, 7, 7];
    gps[piexif.GPSIFD.GPSDateStamp] = "1999:99:99 99:99:99";
    const exifObj = {"0th":zeroth, "Exif":exif, "GPS":gps};
    const exifbytes = piexif.dump(exifObj);

    const newData = piexif.insert(exifbytes, data);
    const exifObj2 = piexif.load(newData);

    delete exifObj2["0th"][34665];
    delete exifObj2["0th"][34853];
    delete exifObj2["Interop"];
    delete exifObj2["1st"];
    delete exifObj2["thumbnail"];

    assert.deepStrictEqual(exifObj, exifObj2);
});
