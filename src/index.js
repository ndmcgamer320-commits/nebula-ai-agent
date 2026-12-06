import mineflayer from "mineflayer";
import { resolveSrv } from "node:dns/promises";
import { collectDiagnostics, formatDiagnostics } from "./diagnostics.js";
import { analyzeDiagnostics } from "./ai.js";

const host = process.env.MC_HOST;
const username = process.env.MC_USERNAME || "bob";

// Demo-server authentication. Kept in code as requested; do not reuse this password elsewhere.
const authPassword = "dinethhh";
let registrationAttempted = false;
let loginAttempted = false;

if (!host) {
  console.error("Missing required environment variable: MC_HOST");
  process.exit(1);
}
if (process.env.READ_ONLY !== "true") {
  console.error("This build only supports READ_ONLY=true.");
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


// Handle common AuthMe-style text prompts. This sends only the server's
// standard /register and /login commands; it cannot click custom GUI fields.
bot.on("messagestr", message => {
  const prompt = String(message).toLowerCase();
  if (!registrationAttempted && /\\b(register|registration)\\b/.test(prompt) && /password|\\/register/.test(prompt)) {
    registrationAttempted = true;
    console.log("Registration prompt detected; sending the configured registration command.");
    bot.chat(`/register ${authPassword} ${authPassword}`);
    return;
  }
  if (!loginAttempted && /\\b(login|log in|authenticate)\\b/.test(prompt) && /password|\\/login/.test(prompt)) {
    loginAttempted = true;
    console.log("Login prompt detected; sending the configured login command.");
    bot.chat(`/login ${authPassword}`);
  }
});

bot.once("spawn", async () => {
  console.log("Connected to Minecraft. Read-only mode is active.");
  bot.chat("Nebula diagnostics bot online. Read-only mode: no changes will be made.");
  const data = collectDiagnostics(bot, startedAt);
  console.log(JSON.stringify(data, null, 2));
  bot.chat("Running a read-only connection and player check. I will report findings shortly.");

  try {
    const analysis = await analyzeDiagnostics(data);
    const chunks = analysis.match(/.{1,180}(?:\\s|$)/g) || [analysis];
    for (const chunk of chunks.slice(0, 4)) bot.chat(chunk.trim());
  } catch (error) {
    console.error("AI analysis failed:", error.message);
    bot.chat("AI analysis failed. Basic read-only diagnostics are in the runtime log.");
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

bot.on("kicked", reason => console.error("Bot was kicked:", reason));
bot.on("error", error => console.error("Minecraft bot error:", error.message));
bot.on("end", reason => {
  console.error("Minecraft connection ended:", reason || "unknown reason");
  process.exitCode = 1;
});
process.on("SIGINT", () => {
  console.log("Stopping diagnostic bot.");
  bot.quit("Diagnostic session ended");
});
