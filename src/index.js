import mineflayer from "mineflayer";
import { collectDiagnostics, formatDiagnostics } from "./diagnostics.js";
import { analyzeDiagnostics } from "./ai.js";

const required = ["MC_HOST", "MC_PORT", "MC_USERNAME", "OWNER_USERNAME"];
for (const key of required) {
  if (!process.env[key]) {
    console.error(`Missing required environment variable: ${key}`);
    process.exit(1);
  }
}

const port = Number(process.env.MC_PORT);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error("MC_PORT must be the numeric port shown in your Playit tunnel settings.");
  process.exit(1);
}

if (process.env.READ_ONLY !== "true") {
  console.error("This build only supports READ_ONLY=true.");
  process.exit(1);
}

const startedAt = Date.now();
const bot = mineflayer.createBot({
  host: process.env.MC_HOST,
  port,
  username: process.env.MC_USERNAME || "bob",
  auth: process.env.MC_AUTH || "offline",
  version: process.env.MC_VERSION || "1.21.11",
  hideErrors: false
});

let reportSent = false;

bot.once("spawn", async () => {
  console.log("Connected to Minecraft. Read-only mode is active.");
  bot.chat("Nebula diagnostics bot online. Read-only mode: no changes will be made.");
  const data = collectDiagnostics(bot, startedAt);
  console.log(JSON.stringify(data, null, 2));
  bot.chat("Running a read-only connection and player check. I will report findings shortly.");

  try {
    const analysis = await analyzeDiagnostics(data);
    const chunks = analysis.match(/.{1,180}(?:\s|$)/g) || [analysis];
    for (const chunk of chunks.slice(0, 4)) bot.chat(chunk.trim());
  } catch (error) {
    console.error("AI analysis failed:", error.message);
    bot.chat("AI analysis failed. Basic read-only diagnostics are in the runtime log.");
  }
  reportSent = true;
});

bot.on("chat", (username, message) => {
  if (username === bot.username) return;
  if (username !== process.env.OWNER_USERNAME) return;

  const normalized = message.trim().toLowerCase();
  if (normalized === "!nebula status") {
    const data = collectDiagnostics(bot, startedAt);
    bot.chat(formatDiagnostics(data));
  } else if (normalized.startsWith("!nebula")) {
    bot.chat("This build is read-only. Use !nebula status for diagnostics. No changes can be applied.");
  }
});

bot.on("kicked", reason => {
  console.error("Bot was kicked:", reason);
});
bot.on("error", error => {
  console.error("Minecraft bot error:", error.message);
});
bot.on("end", reason => {
  console.error("Minecraft connection ended:", reason || "unknown reason");
  process.exitCode = 1;
});

process.on("SIGINT", () => {
  console.log("Stopping diagnostic bot.");
  bot.quit("Diagnostic session ended");
});
