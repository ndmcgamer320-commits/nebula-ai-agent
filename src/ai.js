const SYSTEM_PROMPT = `You are Nebula Network's read-only Minecraft diagnostics assistant.
Explain findings clearly and briefly. Never invent measurements.
You may analyze only the diagnostic JSON supplied to you.
You cannot execute commands, edit files, change settings, restart services, or alter Minecraft worlds.
Never ask for or reveal API keys or passwords.
Always distinguish bot-side latency from the owner's Sri Lankan connection.
If asked to make a change, describe a proposal and state that this version cannot apply changes.`;

const API_BASE = "https://openrouter.ai/api/v1";

function localFallback(data, reason) {
  const ping = data.botLatencyMs == null ? "Bot latency was unavailable." : `The GitHub runner measured ${data.botLatencyMs} ms to the server; this is not the owner's Sri Lankan ping.`;
  const players = data.visiblePlayers?.length ? `The bot could see ${data.visiblePlayers.length} player(s): ${data.visiblePlayers.join(", ")}.` : "No other players were visible to the bot.";
  return `Local diagnostics summary: ${ping} ${players} Dimension: ${data.dimension ?? "unknown"}. TPS, MSPT, host CPU/RAM and the owner's route cannot be measured from ordinary in-game access.${reason ? ` AI note: ${reason}.` : ""}`;
}

async function requestModel(apiKey, model, data) {
  const response = await fetch(`${API_BASE}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "X-OpenRouter-Title": "Nebula Network Diagnostics" },
    body: JSON.stringify({ model, temperature: 0.2, max_tokens: 350, messages: [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: JSON.stringify(data) }] }),
    signal: AbortSignal.timeout(20000)
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${body.error?.message ?? "OpenRouter request failed"}`);
  const answer = body.choices?.[0]?.message?.content?.trim();
  if (!answer) throw new Error("OpenRouter returned an empty response");
  return answer;
}

async function getFreeModelFallbacks(apiKey) {
  const response = await fetch(`${API_BASE}/models`, { headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`Model-list HTTP ${response.status}`);
  const body = await response.json();
  return (body.data ?? []).filter(model => model.id?.endsWith(":free")).slice(0, 4).map(model => model.id);
}

export async function analyzeDiagnostics(data) {
  // Keep giveaway/shared keys in GitHub Actions Secrets, never in source code.
  const apiKeys = [...new Set([process.env.OPENROUTER_API_KEY, process.env.OPENROUTER_API_KEY_2].filter(Boolean))];
  if (!apiKeys.length) {
    console.warn("No OpenRouter keys configured; using local diagnostics summary.");
    return localFallback(data, "OpenRouter keys are not configured");
  }

  const primary = process.env.OPENROUTER_MODEL || "openrouter/free";
  const errors = [];
  for (let keyIndex = 0; keyIndex < apiKeys.length; keyIndex++) {
    const apiKey = apiKeys[keyIndex];
    const attempted = new Set([primary]);
    try {
      console.log(`Trying OpenRouter key slot ${keyIndex + 1} with the free router.`);
      return await requestModel(apiKey, primary, data);
    } catch (error) {
      errors.push(`key slot ${keyIndex + 1}, ${primary}: ${error.message}`);
      console.warn(`OpenRouter key slot ${keyIndex + 1} primary route failed; trying free-model fallbacks.`);
    }

    try {
      const fallbacks = await getFreeModelFallbacks(apiKey);
      for (const model of fallbacks) {
        if (attempted.has(model)) continue;
        attempted.add(model);
        try {
          console.log(`Trying free fallback ${model} with key slot ${keyIndex + 1}.`);
          return await requestModel(apiKey, model, data);
        } catch (error) {
          errors.push(`key slot ${keyIndex + 1}, ${model}: ${error.message}`);
          console.warn(`OpenRouter free fallback failed: ${model}`);
        }
      }
    } catch (error) {
      errors.push(`key slot ${keyIndex + 1}, free-model discovery: ${error.message}`);
    }
  }

  const reason = errors.join(" | ").slice(0, 350);
  console.error("All OpenRouter keys/free-model attempts failed; using local diagnostics.", reason);
  return localFallback(data, reason);
}