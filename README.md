# Nebula AI Agent

A small Minecraft Java diagnostic bot for Nebula Network. It joins as `bob`, gathers limited in-game read-only information, and can use Groq to summarize the observations.

## Important limitations

- This bot does **not** move the Minecraft server to Singapore, India, or Sri Lanka.
- Bot latency measures the bot runtime's route. If the bot runs in GitHub Actions, that is the GitHub runner's route—not the player's route from Sri Lanka.
- It cannot reliably measure server TPS/MSPT, CPU, RAM, disk, plugin health, or the player's ISP route through ordinary in-game access.
- The bot is read-only for diagnostics. Its only permitted server-side write is registering/logging into its own `bob` account through AuthMe; it cannot execute administrative commands or change worlds, player data, plugins, ranks, or configuration.
- Minecraft 1.21.11 is listed as supported by current Mineflayer documentation, but compatibility should still be tested against your exact Paper build and plugins. If connection fails, inspect the error before changing server settings. See the Mineflayer support list: https://github.com/PrismarineJS/mineflayer

## Setup

1. Use Node.js 22 or newer.
2. Download/clone this repository.
3. Install dependencies with `npm install`.
4. Copy `.env.example` to `.env`.
5. Set `MC_PORT` to the **actual port displayed by your current Playit tunnel**. Do not guess it.
6. Set `OWNER_USERNAME` to the exact Minecraft owner name.
7. Set `GROQ_API_KEY` as a GitHub Actions secret named `GROQ_API_KEY`.
8. Set the bot's AuthMe password as a GitHub Actions secret named `AUTHME_PASSWORD`. The bot uses it to fill both registration fields on first join and the single login field on later joins. Do not commit this password into the repository.
9. Run `npm run check`, then `npm start`.

## Chat

- `!nebula status` — prints the current read-only status.
- Other `!nebula` commands explain that changes are disabled.

## Security

If the Minecraft server uses offline/cracked authentication, a username alone is not secure proof of identity. Someone may be able to impersonate the configured owner name. This build therefore accepts no change approvals and implements no modification actions.

Read [AGENT_INSTRUCTIONS.md](AGENT_INSTRUCTIONS.md) for the full instruction message requested for the AI agent.

## Data protection

This repository does not contain code to reset, regenerate, delete, or overwrite your server world or player/plugin data. Do not add automated world-management features without a separate backup and review process.
