import { Buffer } from 'node:buffer';

const crcTable = Array.from({length:256}, (_, value) => {
  for (let bit=0; bit<8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  return value >>> 0;
});

export function zip(entries) {
  const local = [], directory = [];
  let offset = 0;
  for (const [filename, bytes] of entries) {
    const name = Buffer.from(filename);
    let crc = 0xffffffff;
    for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
    crc = (crc ^ 0xffffffff) >>> 0;
    const header = Buffer.alloc(30), central = Buffer.alloc(46);
    header.writeUInt32LE(0x04034b50,0);
    header.writeUInt16LE(20,4);
    header.writeUInt16LE(0x800,6);
    header.writeUInt16LE(33,12);
    header.writeUInt32LE(crc,14);
    header.writeUInt32LE(bytes.length,18);
    header.writeUInt32LE(bytes.length,22);
    header.writeUInt16LE(name.length,26);
    central.writeUInt32LE(0x02014b50,0);
    central.writeUInt16LE(20,4);
    header.copy(central,6,4,30);
    central.writeUInt32LE(offset,42);
    local.push(header,name,bytes);
    directory.push(central,name);
    offset += header.length + name.length + bytes.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(entries.length,8);
  end.writeUInt16LE(entries.length,10);
  end.writeUInt32LE(directory.reduce((sum, bytes) => sum + bytes.length,0),12);
  end.writeUInt32LE(offset,16);
  return Buffer.concat([...local,...directory,end]);
}

export function sampleStitch(id) {
  // A small, continuous five-petal test motif encoded as Tajima DST stitches.
  const points = Array.from({length:181}, (_, index) => {
    const angle = index * Math.PI / 90;
    const radius = 28 * Math.sin(5 * angle);
    return [Math.round(radius * Math.cos(angle)), Math.round(radius * Math.sin(angle))];
  });
  const header = Buffer.alloc(512,32);
  header.write(`LA:SAMPLE-${id}\rST:    181\rCO:  0\r+X:   28\r-X:   28\r+Y:   28\r-Y:   28\rAX:+    0\rAY:+    0\rMX:+    0\rMY:+    0\rPD:******\r\x1a`, 'ascii');
  const records = Buffer.alloc(points.length * 3 + 3);
  const positions = [2,1,1,0,0];
  const units = [81,27,9,3,1];
  const bits = [[[4,8],[4,8],[1,2],[4,8],[1,2]],[[32,16],[32,16],[128,64],[32,16],[128,64]]];
  points.forEach((point,index) => {
    const previous = points[index-1] ?? [0,0];
    const address = index*3;
    records[address+2] = 3;
    bits.forEach((axisBits, axis) => {
      let remainder = point[axis]-previous[axis];
      units.forEach((unit, digit) => {
        if (Math.abs(remainder) <= (unit-1)/2) return;
        const sign = Math.sign(remainder);
        records[address+positions[digit]] |= axisBits[digit][sign > 0 ? 0 : 1];
        remainder -= sign*unit;
      });
    });
  });
  records[records.length-1] = 0xf3;
  return Buffer.concat([header,records]);
}
