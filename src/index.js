import mineflayer from "mineflayer";
import nbt from "prismarine-nbt";
import { encodeAuthMeCustomClickAction } from "./authme-dialog.js";
import minecraftData from "minecraft-data";
import { resolveSrv } from "node:dns/promises";
import { collectDiagnostics, formatDiagnostics } from "./diagnostics.js";
import { analyzeDiagnostics } from "./ai.js";

const host = process.env.MC_HOST;
const username = process.env.MC_USERNAME || "bob";

// AuthMe 6.0.1 pre-join dialog password for the dedicated diagnostic account.
// Supply AUTHME_PASSWORD as a GitHub Actions secret; never print it.
const authMePassword = process.env.AUTHME_PASSWORD;

// PrismarineJS currently models custom_click_action NBT as an optional NBT
// field, but Minecraft 1.21.8+ sends a VarInt-length-prefixed unnamed NBT
// buffer. Patch the protocol schema before Mineflayer creates its serializer.
function patchCustomClickActionProtocol(version) {
  const data = minecraftData(version);
  const types = data?.protocol?.types;
  if (!types?.packet_common_custom_click_action) {
    throw new Error(`Cannot patch custom_click_action protocol for Minecraft ${version}.`);
  }
  types.packet_common_custom_click_action = [
    "container",
    [
      { name: "id", type: "string" },
      { name: "nbt", type: ["buffer", { countType: "varint" }] }
    ]
  ];
  console.log(`Applied 1.21.8+ custom_click_action NBT framing fix for ${version}.`);
}

const AUTHME_REGISTER_ACTION = "authme:prejoin-register/submit";
const AUTHME_LOGIN_ACTION = "authme:prejoin-login/submit";

function containsExactString(value, target) {
  if (value === target) return true;
  if (Array.isArray(value)) return value.some(entry => containsExactString(entry, target));
  if (value && typeof value === "object") {
    return Object.values(value).some(entry => containsExactString(entry, target));
  }
  return false;
}


if (!host) {
  console.error("Missing required environment variable: MC_HOST");
  process.exit(1);
}
if (process.env.READ_ONLY !== "true") {
  console.error("This build only supports READ_ONLY=true.");
  process.exit(1);
}

if (!authMePassword) {
  console.error("Missing required environment variable: AUTHME_PASSWORD (GitHub Actions secret).");
  process.exit(1);
}

// Playit Java hostnames may publish an SRV record and omit the port.
// Prefer an explicitly configured port; otherwise resolve Minecraft's SRV record.
async function resolveMinecraftEndpoint() {
  if (process.env.MC_PORT) {
    const port = Number(process.env.MC_PORT);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error("MC_PORT must be a valid numeric TCP port.");
    }
    return { host, port, source: "MC_PORT variable" };
  }

  try {
    const records = await resolveSrv(`_minecraft._tcp.${host}`);
    if (records.length) {
      records.sort((a, b) => a.priority - b.priority);
      const record = records[0];
      return { host: record.name.replace(/\.$/, ""), port: record.port, source: "Minecraft SRV record" };
    }
  } catch (error) {
    console.log("No Minecraft SRV record found; using standard Java port 25565.");
  }
  return { host, port: 25565, source: "default Java port" };
}

patchCustomClickActionProtocol(process.env.MC_VERSION || "1.21.11");

const endpoint = await resolveMinecraftEndpoint();
console.log(`Connecting to ${endpoint.host}:${endpoint.port} (${endpoint.source}) as ${username}`);

const startedAt = Date.now();
const bot = mineflayer.createBot({
  host: endpoint.host,
  port: endpoint.port,
  username,
  auth: process.env.MC_AUTH || "offline",
  version: process.env.MC_VERSION || "1.21.11",
  hideErrors: false
});



/*
 * AuthMe 6.0.1 sends native authentication dialogs before the player
 * enters the world. Respond only to its explicit pre-join login/register
 * actions; do not click unrelated dialogs or inventory menus.
 */
const authMeDialogAttempts = new Map();
bot._client.on("show_dialog", packet => {
  const dialog = packet?.dialog ?? packet;
  const action = containsExactString(dialog, AUTHME_REGISTER_ACTION)
    ? AUTHME_REGISTER_ACTION
    : containsExactString(dialog, AUTHME_LOGIN_ACTION)
      ? AUTHME_LOGIN_ACTION
      : null;

  if (!action) {
    // AuthMe dialogs arrive during Minecraft's configuration phase, before spawn.
    // Log only the dialog's available action identifiers so protocol mismatches
    // can be diagnosed without exposing any submitted password.
    const strings = [];
    const collectStrings = value => {
      if (typeof value === "string") strings.push(value);
      else if (Array.isArray(value)) value.forEach(collectStrings);
      else if (value && typeof value === "object") Object.values(value).forEach(collectStrings);
    };
    collectStrings(dialog);
    const actionIds = [...new Set(strings.filter(value => value.includes(":")))];
    console.log("Pre-join dialog received; no recognized AuthMe action. Dialog action IDs:", actionIds.slice(0, 12));
    return;
  }

  const attempts = (authMeDialogAttempts.get(action) ?? 0) + 1;
  authMeDialogAttempts.set(action, attempts);
  if (attempts > 2) {
    console.error(`AuthMe ${action.includes("register") ? "registration" : "login"} dialog repeated; automatic submission stopped.`);
    return;
  }

  const fields = action === AUTHME_REGISTER_ACTION
    ? { password: authMePassword, confirm: authMePassword }
    : { password: authMePassword };

  console.log(action === AUTHME_REGISTER_ACTION
    ? "AuthMe first-join registration dialog detected; submitting both fields for bob."
    : "AuthMe returning-player login dialog detected; submitting the password for bob.");

  try {
    // 1.21.11 requires a VarInt length prefix before anonymous NBT.
    // minecraft-data currently models this field incorrectly as optional NBT,
    // so send the correctly encoded packet payload directly.
    bot._client.writeRaw(encodeAuthMeCustomClickAction(action, fields));
  } catch (error) {
    console.error("Could not submit AuthMe dialog:", error.message);
  }
});

bot.on("login", () => {
  console.log("Minecraft login accepted; waiting for the authenticated player to spawn.");
});

bot.once("spawn", async () => {
  // This account is a stationary diagnostic observer. Disable client-side physics
  // so it does not generate unnecessary movement updates while standing still.
  bot.clearControlStates();
  bot.physicsEnabled = false;
  console.log("SPAWN EVENT CONFIRMED. Stationary observer mode enabled; read-only diagnostics are starting.");
  bot.chat("Nebula diagnostics: connected as bob. Starting read-only checks.");

  let data;
  try {
    data = collectDiagnostics(bot, startedAt);
    console.log("READ-ONLY DIAGNOSTICS:", JSON.stringify(data, null, 2));
    // Send the factual report immediately; Groq is supplemental and must not
    // be required for the owner to see the connection/player results.
    const report = formatDiagnostics(data);
    for (let offset = 0; offset < report.length; offset += 180) {
      bot.chat(report.slice(offset, offset + 180));
    }
  } catch (error) {
    console.error("Basic diagnostics failed:", error.stack || error.message);
    bot.chat("Nebula diagnostics error: basic checks failed. See the GitHub Actions log.");
    return;
  }

  try {
    const analysis = await analyzeDiagnostics(data);
    const chunks = Array.from({ length: Math.ceil(analysis.length / 180) }, (_, index) => analysis.slice(index * 180, (index + 1) * 180));
    for (const chunk of chunks.slice(0, 4)) bot.chat(chunk.trim());
  } catch (error) {
    console.error("AI analysis failed:", error.message);
    bot.chat("AI summary unavailable. Basic connection and player results were reported above.");
  }
});

bot.on("chat", (chatUsername, message) => {
  if (chatUsername === bot.username) return;
  // Owner chat commands are disabled until an owner name is configured.
  if (!process.env.OWNER_USERNAME || chatUsername !== process.env.OWNER_USERNAME) return;

  const normalized = message.trim().toLowerCase();
  if (normalized === "!nebula status") {
    bot.chat(formatDiagnostics(collectDiagnostics(bot, startedAt)));
  } else if (normalized.startsWith("!nebula")) {
    bot.chat("This build is read-only. Use !nebula status for diagnostics. No changes can be applied.");
  }
});

bot.on("kicked", reason => {
  let detail = reason;
  try {
    if (reason && typeof reason === "object" && reason.type) detail = nbt.simplify(reason);
  } catch {}
  console.error("Bot was kicked; decoded server reason:", JSON.stringify(detail, null, 2));
});
bot.on("error", error => console.error("Minecraft bot error:", error.message));
bot.on("end", reason => {
  console.error("Minecraft connection ended:", reason || "unknown reason");
  process.exitCode = 1;
});
process.on("SIGINT", () => {
  console.log("Stopping diagnostic bot.");
  bot.quit("Diagnostic session ended");
});
