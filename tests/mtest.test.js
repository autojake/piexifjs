const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const piexif = require('../piexif');

const filesDir = path.join(__dirname, 'files');
const files = {};
fs.readdirSync(filesDir).forEach(file => {
    if (file.endsWith('.jpg')) {
        files[file] = fs.readFileSync(path.join(filesDir, file), 'binary');
    }
});

test('Roundtrip Test', () => {
    const noexif = files["noexif.jpg"];

    for (const file in files) {
        const jpeg = files[file];
        const exifObj1 = piexif.load(jpeg);
        const exifStr = piexif.dump(exifObj1);
        const newJpeg = piexif.insert(exifStr, noexif);
        const exifObj2 = piexif.load(newJpeg);

        for (const ifd in exifObj1) {
            if (ifd == "thumbnail") {
                continue;
            }

            for (let tag in exifObj1[ifd]) {
                tag = parseInt(tag);
                if ((ifd == "0th") && ([34665, 34853].indexOf(tag) > -1)) {
                    continue;
                } else if ((ifd == "Exif") && (tag == 40965)) {
                    continue;
                } else if ((ifd == "1st") && ([513, 514].indexOf(tag) > -1)) {
                    continue;
                }
                assert.deepStrictEqual(exifObj1[ifd][tag], exifObj2[ifd][tag], `IFD: ${ifd}, Tag: ${tag} (${piexif.TAGS[ifd][tag]["name"]}) in file ${file}`);
            }
        }
    }
});

test('remove Test', () => {
    let passedFile = 0;
    let failedFile = 0;

    for (const file in files) {
        if (file === "noexif.jpg") {
            continue;
        }

        const jpeg = files[file];
        const removed = piexif.remove(jpeg);
        const exifObj = piexif.load(removed);

        let keyNum = 0
        if (exifObj["thumbnail"] != null) {
            failedFile += 1;
            continue;
        } else {
            delete exifObj.thumbnail;
        }
        for (const ifd in exifObj) {
            for (let tag in exifObj[ifd]) {
                tag = parseInt(tag);
                keyNum += 1;
            }
        }

        if (keyNum) {
            failedFile += 1;
        } else {
            passedFile += 1;
        }
    }

    assert.strictEqual(failedFile, 0, `Passed: ${passedFile}, Failed: ${failedFile}`);
});
