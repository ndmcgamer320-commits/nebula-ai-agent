export function collectDiagnostics(bot, startedAt) {
  const players = Object.keys(bot.players ?? {});
  const latency = Number.isFinite(bot.player?.ping) ? bot.player.ping : null;

  return {
    connectedForSeconds: Math.max(0, Math.round((Date.now() - startedAt) / 1000)),
    botUsername: bot.username,
    botLatencyMs: latency,
    onlinePlayerCountVisibleToBot: players.length,
    visiblePlayers: players,
    dimension: bot.game?.dimension ?? "unknown",
    health: Number.isFinite(bot.health) ? bot.health : null,
    food: Number.isFinite(bot.food) ? bot.food : null,
    position: bot.entity?.position
      ? {
          x: Math.round(bot.entity.position.x),
          y: Math.round(bot.entity.position.y),
          z: Math.round(bot.entity.position.z)
        }
      : null,
    limitations: [
      "Bot latency measures the route from the bot runtime, not the owner's connection in Sri Lanka.",
      "TPS, MSPT, CPU, RAM, disk, plugin health, and network route cannot be reliably read from ordinary in-game bot access.",
      "Player-list visibility may be affected by server plugins or permissions."
    ]
  };
}

export function formatDiagnostics(d) {
  const ping = d.botLatencyMs === null ? "unavailable" : `${d.botLatencyMs} ms (bot-side only)`;
  const pos = d.position ? ` ${d.position.x}, ${d.position.y}, ${d.position.z}` : " unavailable";
  return [
    "Nebula read-only check:",
    `Bot ping: ${ping}`,
    `Visible players: ${d.onlinePlayerCountVisibleToBot} (${d.visiblePlayers.join(", ") || "none"})`,
    `Dimension: ${d.dimension}`,
    `Position:${pos}`,
    "TPS/MSPT and host CPU/RAM are not available from in-game access.",
    "This bot ping does not measure the Sri Lankan player's route."
  ].join("\n");
}
