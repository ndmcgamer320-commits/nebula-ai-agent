// Minecraft Java 1.21.11 configuration serverbound packet IDs.
const CUSTOM_CLICK_ACTION_PACKET_ID = 0x08;

function encodeVarInt(value) {
  if (!Number.isInteger(value) || value < 0) throw new RangeError("VarInt must be a non-negative integer.");
  const bytes = [];
  do {
    let part = value & 0x7f;
    value >>>= 7;
    if (value !== 0) part |= 0x80;
    bytes.push(part);
  } while (value !== 0);
  return Buffer.from(bytes);
}

function encodeProtocolString(value) {
  const data = Buffer.from(String(value), "utf8");
  return Buffer.concat([encodeVarInt(data.length), data]);
}

function encodeUnnamedStringCompound(fields) {
  const parts = [Buffer.from([0x0a])];
  for (const [name, rawValue] of Object.entries(fields)) {
    const key = Buffer.from(name, "utf8");
    const value = Buffer.from(String(rawValue), "utf8");
    if (key.length > 0xffff || value.length > 0xffff) {
      throw new RangeError("AuthMe dialog field exceeds the NBT string limit.");
    }
    const keyLength = Buffer.alloc(2);
    keyLength.writeUInt16BE(key.length);
    const valueLength = Buffer.alloc(2);
    valueLength.writeUInt16BE(value.length);
    parts.push(Buffer.from([0x08]), keyLength, key, valueLength, value);
  }
  parts.push(Buffer.from([0x00]));
  return Buffer.concat(parts);
}

export function encodeAuthMeCustomClickAction(actionId, fields) {
  if (!actionId || typeof actionId !== "string") throw new TypeError("A valid AuthMe action ID is required.");
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) {
    throw new TypeError("AuthMe dialog fields must be an object.");
  }
  const nbtPayload = encodeUnnamedStringCompound(fields);
  return Buffer.concat([
    encodeVarInt(CUSTOM_CLICK_ACTION_PACKET_ID),
    encodeProtocolString(actionId),
    encodeVarInt(nbtPayload.length),
    nbtPayload
  ]);
}
