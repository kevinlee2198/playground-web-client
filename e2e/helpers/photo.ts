const JPEG_16X8_BASE64 =
  "/9j/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCAAIABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAT/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCMAVdf/9k=";

const ASCII = 2;
const SHORT = 3;
const LONG = 4;
const RATIONAL = 5;

const ORIENTATION = 0x0112;
const GPS_DIRECTORY = 0x8825;
const LATITUDE_REF = 1;
const LATITUDE = 2;
const LONGITUDE_REF = 3;
const LONGITUDE = 4;

const QUARTER_TURN_CLOCKWISE = 6;

function uint16(value: number) {
  const bytes = Buffer.alloc(2);
  bytes.writeUInt16BE(value);
  return bytes;
}

function uint32(value: number) {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(value);
  return bytes;
}

function entry(tag: number, type: number, count: number, value: Buffer) {
  return Buffer.concat([uint16(tag), uint16(type), uint32(count), value], 12);
}

function directory(...entries: Buffer[]) {
  return Buffer.concat([uint16(entries.length), ...entries, uint32(0)]);
}

function degrees(...parts: [degrees: number, minutes: number, seconds: number]) {
  return Buffer.concat(parts.flatMap((part) => [uint32(part), uint32(1)]));
}

/** A picture stored 16 wide and 8 high that is to be shown turned, taken at an invented place in the open Atlantic. */
export function turnedPhotoWithPosition() {
  const latitude = degrees(30, 12, 34);
  const longitude = degrees(40, 56, 17);
  const position = Buffer.concat([latitude, longitude]);

  const header = Buffer.concat([Buffer.from("MM\0*", "latin1"), uint32(8)]);
  const gpsStart = 38;
  const positionStart = 92;
  const exif = Buffer.concat([
    Buffer.from("Exif\0\0", "latin1"),
    header,
    directory(
      entry(ORIENTATION, SHORT, 1, uint16(QUARTER_TURN_CLOCKWISE)),
      entry(GPS_DIRECTORY, LONG, 1, uint32(gpsStart)),
    ),
    directory(
      entry(LATITUDE_REF, ASCII, 2, Buffer.from("N\0", "latin1")),
      entry(LATITUDE, RATIONAL, 3, uint32(positionStart)),
      entry(LONGITUDE_REF, ASCII, 2, Buffer.from("W\0", "latin1")),
      entry(LONGITUDE, RATIONAL, 3, uint32(positionStart + latitude.length)),
    ),
    position,
  ]);

  const picture = Buffer.from(JPEG_16X8_BASE64, "base64");
  const startOfImage = picture.subarray(0, 2);
  const buffer = Buffer.concat([
    startOfImage,
    Buffer.from([0xff, 0xe1]),
    uint16(exif.length + 2),
    exif,
    picture.subarray(startOfImage.length),
  ]);

  return { file: { name: "photo.jpg", mimeType: "image/jpeg", buffer }, position };
}
