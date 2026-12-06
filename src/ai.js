import Groq from "groq-sdk";

const SYSTEM_PROMPT = `You are Nebula Network's read-only Minecraft diagnostics assistant.
Explain findings clearly and briefly. Never invent measurements.
You may analyze only the diagnostic JSON supplied to you.
You cannot execute commands, edit files, change settings, restart services, or alter Minecraft worlds.
Never ask for or reveal API keys or passwords.
Always distinguish bot-side latency from the owner's Sri Lankan connection.
If asked to make a change, describe a proposal and state that this version cannot apply changes.`;

export async function analyzeDiagnostics(data) {
  if (!process.env.GROQ_API_KEY) {
    return "AI analysis unavailable: GROQ_API_KEY is not configured. The read-only diagnostics are still available.";
  }

  const client = new Groq({ apiKey: process.env.GROQ_API_KEY });
  const result = await client.chat.completions.create({
    model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
    temperature: 0.2,
    max_tokens: 350,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: JSON.stringify(data) }
    ]
  });

  return result.choices?.[0]?.message?.content?.trim()
    || "No analysis was returned.";
}
