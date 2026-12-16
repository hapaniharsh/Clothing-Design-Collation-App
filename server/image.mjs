const pngSignature=Buffer.from([137,80,78,71,13,10,26,10]);

export function imageMediaType(bytes) {
  if(bytes.length<12) return undefined;
  if(bytes.subarray(0,8).equals(pngSignature)) return 'image/png';
  if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255) return 'image/jpeg';
  const tag=(offset)=>bytes.toString('ascii',offset,offset+4);
  if(tag(0)==='RIFF'&&tag(8)==='WEBP') return 'image/webp';
  if(tag(4)==='ftyp') {
    const brandSize=Math.min(bytes.readUInt32BE(0),bytes.length);
    for(let offset=8;offset+4<=brandSize;offset+=4) {
      if(offset!==12&&['avif','avis'].includes(tag(offset))) return 'image/avif';
    }
  }
}
