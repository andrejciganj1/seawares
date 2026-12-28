# Seawares

**Trade, plunder, repeat.** A browser game about sailing between island ports, buying low, selling high, and deciding how honest to be about it.

**[Play it in your browser](https://andrejciganj1.github.io/seawares/)** (needs a keyboard)

![A harbour town with market stalls, a tavern and a shipyard](assets/harbour.jpg)

- A new archipelago every voyage, generated from a seed. Add `?seed=42` to the address to share a world.
- Port prices that react to what you, and around a hundred other merchants, buy and sell.
- Raiders to fight, wardens to avoid, and hidden pirate coves that ask no questions.
- Wind, currents and storms that affect how you sail.
- A crew that needs food and water, and a ship you can repair and upgrade.

## Controls

| Key | Action |
|---|---|
| `W` / `S` | Raise or lower sails, weigh or drop anchor |
| `A` / `D` | Steer, or pan the spyglass |
| `Q` / `E` | Fire port or starboard cannons |
| `Space` | Fire both sides |
| `F` | Dock, or leave port |
| `M` | Sea chart |
| `N` | Spyglass |
| `P` | Pause |
| `V` | Mute |

The game saves itself as you play. **Save** keeps a separate copy you can return to with **Load**. Saves stay in your browser and are not sent anywhere.

## Run it locally

There is nothing to install or build, but the game needs a local web server:

```bash
python3 -m http.server 8377
```

Then open http://localhost:8377.

Run the tests with `npm test` (needs Node.js 22 or later).

## How it is built

Plain JavaScript modules, Canvas 2D and Web Audio, with no dependencies. All sound is generated in code.

| Path | What is there |
|---|---|
| `src/state.js` | Shared game state |
| `src/world/` | Islands, ports and pathfinding |
| `src/sim/` | Ships, combat, storms, AI and the update loop |
| `src/render/` | Drawing: the sea, ships, chart and spyglass |
| `src/ui/` | HUD and port screens |
| `src/trade.js`, `src/economy.js` | Trading rules and prices |
| `src/save.js`, `src/session.js` | Saving and loading |

## Artwork

The five port scenes (harbour, cove, market, tavern and shipyard) were created with Google generative AI.
The ship sprites and the ocean texture were created with generative AI too, using ChatGPT (Astra 6.3 model).

## Licence

The code is available under the [MIT License](LICENSE). The images in `assets/` are not covered by it.
