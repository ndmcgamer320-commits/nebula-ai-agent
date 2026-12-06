import assert from "node:assert/strict";
import { encodeAuthMeCustomClickAction } from "../src/authme-dialog.js";

const packet = encodeAuthMeCustomClickAction("authme:prejoin-register/submit", {
  password: "example",
  confirm: "example"
});

assert.equal(packet[0], 0x08);
const actionLength = packet[1];
assert.equal(packet.subarray(2, 2 + actionLength).toString("utf8"), "authme:prejoin-register/submit");
let offset = 2 + actionLength;
const nbtLength = packet[offset++];
assert.equal(nbtLength, packet.length - offset);
assert.equal(packet[offset], 0x0a);
assert.equal(packet.at(-1), 0x00);
const nbtHex = packet.subarray(offset).toString("hex");
assert.ok(nbtHex.includes(Buffer.from("password").toString("hex")));
assert.ok(nbtHex.includes(Buffer.from("confirm").toString("hex")));
console.log("AuthMe custom-click packet encoding test passed.");
