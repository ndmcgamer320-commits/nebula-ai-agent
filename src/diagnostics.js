export function collectDiagnostics(bot, startedAt) {
  const players = Object.keys(bot.players ?? {});
  const latency = Number.isFinite(bot.player?.ping) ? bot.player.ping : null;
  const visiblePlayerDetails = players.map(username => {
    const player = bot.players?.[username];
    return {
      username,
      pingMs: Number.isFinite(player?.ping) ? player.ping : null
    };
  });

  return {
    connectedForSeconds: Math.max(0, Math.round((Date.now() - startedAt) / 1000)),
    botUsername: bot.username,
    botLatencyMs: latency,
    onlinePlayerCountVisibleToBot: players.length,
    visiblePlayers: players,
    visiblePlayerDetails,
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
      "Bot latency measures the route from the GitHub Actions runtime, not the owner's connection in Sri Lanka.",
      "Player ping values are server-reported tab-list values and may be unavailable or affected by plugins.",
      "TPS, MSPT, CPU, RAM, disk, plugin health, and network route cannot be reliably read from ordinary in-game bot access.",
      "Player-list visibility may be affected by server plugins or permissions."
    ]
  };
}

export function formatDiagnostics(d) {
  const ping = d.botLatencyMs === null ? "unavailable" : `${d.botLatencyMs} ms (GitHub runner to server)`;
  const pos = d.position ? `${d.position.x},${d.position.y},${d.position.z}` : "unavailable";
  const playerPings = (d.visiblePlayerDetails ?? [])
    .map(player => `${player.username}: ${player.pingMs === null ? "ping unavailable" : player.pingMs + " ms"}`)
    .join("; ") || "none visible";
  return `Nebula check | Bot ping: ${ping} | Players (${d.onlinePlayerCountVisibleToBot}): ${playerPings} | Dimension: ${d.dimension} | Position: ${pos} | Server TPS/MSPT and host CPU/RAM are not available from ordinary in-game access.`;
}
