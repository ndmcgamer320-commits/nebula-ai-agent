import Groq from "groq-sdk";

const SYSTEM_PROMPT = `You are Nebula Network's read-only Minecraft diagnostics assistant.
Explain findings clearly and briefly. Never invent measurements.
You may analyze only the diagnostic JSON supplied to you.
You cannot execute commands, edit files, change settings, restart services, or alter Minecraft worlds.
Never ask for or reveal API keys or passwords.
Always distinguish bot-side latency from the owner's Sri Lankan connection.
If asked to make a change, describe a proposal and state that this version cannot apply changes.`;

function localFallback(data, reason) {
  const ping = data.botLatencyMs === null
    ? "Bot latency was unavailable."
    : `The GitHub runner measured ${data.botLatencyMs} ms to the server; this is not the owner's Sri Lankan ping.`;
  const players = data.visiblePlayers?.length
    ? `The bot could see ${data.visiblePlayers.length} player(s): ${data.visiblePlayers.join(", ")}.`
    : "No other players were visible to the bot.";
  const details = reason ? ` AI service issue: ${reason}.` : "";
  return `Local diagnostics summary: ${ping} ${players} Dimension: ${data.dimension ?? "unknown"}. TPS, MSPT, host CPU/RAM and the owner's route cannot be measured from this in-game bot.${details}`;
}

export async function analyzeDiagnostics(data) {
  if (!process.env.GROQ_API_KEY) {
    console.warn("GROQ_API_KEY is not configured; using local diagnostics summary.");
    return localFallback(data, "GROQ_API_KEY is not configured");
  }

  try {
    const client = new Groq({
      apiKey: process.env.GROQ_API_KEY,
      timeout: 20000,
      maxRetries: 1
    });
    const result = await client.chat.completions.create({
      model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
      temperature: 0.2,
      max_tokens: 350,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: JSON.stringify(data) }
      ]
    });

    const answer = result.choices?.[0]?.message?.content?.trim();
    if (!answer) {
      console.warn("Groq returned an empty analysis; using local summary.");
      return localFallback(data, "Groq returned an empty response");
    }
    return answer;
  } catch (error) {
    const reason = [
      error?.status ? `HTTP ${error.status}` : null,
      error?.code ?? null,
      error?.message ?? "unknown error"
    ].filter(Boolean).join(" - ").slice(0, 240);
    console.error("Groq AI analysis request failed; local summary will be used:", reason);
    return localFallback(data, reason);
  }
}
