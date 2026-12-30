# Seawares

**Trade, plunder, repeat.** A browser game about sailing between island ports, buying low, selling high, and deciding how honest to be about it.

**[Play it in your browser](https://andrejciganj1.github.io/seawares/)** (needs a keyboard)

![A prosperous port seen from the water, with its market, tavern and shipyard](assets/screenshot.jpg)

- A new archipelago every voyage, generated from a seed. Add `?seed=42` to the address to share a world.
- Port prices that react to what you, and around a hundred other merchants, buy and sell.
- Ports that grow into cities when trade is good, and shrink and burn when raiders take their merchants. You see it on the sea, on the chart, through the spyglass and in harbour.
- Rich ports that crave cloth, tea, spice and pearls, and fishing boats that keep every port fed.
- Quests on the notice board of every tavern, from urgent letters and treasure maps to work no honest captain would take.
- A port of your own to govern, with taxes, a treasury and public works.
- Raiders to fight, wardens to avoid, and hidden pirate coves that ask no questions.
- Wind, currents and storms that affect how you sail, and rocks and piers that damage a ship that runs into them.
- A crew that needs food and water, sails faster when morale is high, and likes a musician aboard.
- A picture that suits itself to your computer: on a slower one it is drawn a little more simply. *Graphics* in the menu sets it by hand.
- A small boat to start with, and bigger ships to earn. Treat the crew badly and they may take yours.

## How ports grow

![The same port as an outpost, a town and a grand harbour](assets/growth.jpg)

Every cargo bought or sold raises a port's trade, and yours count for more than one merchant's. A merchant taken by raiders, or by you, sets back both the port it left and the one it was bound for. Sinking raiders near a port helps it recover.

Richer ports are harder to please. An outpost asks for grain, salt and timber; a village adds cloth, a town iron and tea, and a major port spice and pearls. The wealthier the port, the faster it uses its luxuries up. When they run short it stops growing or slips back, so a luxury it is asking for fetches a good price and helps it more than another load of grain.

Small fishing boats work the waters around every lawful port, and there are more of them as it grows. Their catch makes food cheaper and spares the grain stores. They run for harbour when raiders come near, and sinking one makes you notorious.

## Making rum and tools

Some goods are made from others. Low, warm islands grow sugar cane and sell its molasses. Distilleries in other, busier ports turn molasses into rum, with some timber for the fire and the barrels, much as molasses and lumber once crossed the seas between the Caribbean and New England. A distillery short of either slows down, so its rum grows scarce and dear and its molasses fetches a good price. The harbour screen says what it is waiting for.

Smithies forge tools from bars of iron, with timber for charcoal and handles. Every port from a village up wants axes, hoes, hammers and saws, and uses the most while it is growing. With plenty of tools a port grows more than twice as fast as with none, so bringing them, or iron and timber to a smithy, is a good way to help a port along.

## Quests

The notice board in a tavern offers two or three quests at a time, and you can take on three at once. What is on it depends on the port: one that runs short of something asks for it, and one that suffers from raiders puts a price on a captain's head.

| Quest | What to do |
|---|---|
| Letter | Reach another port before time runs out |
| Relief | Bring goods the port is short of. It pays better than the market and helps the port grow |
| Wanted captain | Sink a named raider, who has more guns and a stronger hull |
| Treasure map | Drop anchor at the X |
| Contraband (coves) | Slip crates into a lawful port while the wardens hunt you |
| Plunder (coves) | Bring goods, no questions asked |
| Merchants (coves) | Sink them, and live with the consequences |

A red seal marks where to go, at sea, on the chart and through the spyglass. Letters and contraband are lost if your ship goes down.

## Crew morale

A crew in good spirits trims the sails and works the guns faster. At its best your ship sails 12% faster and reloads 25% faster than usual, and a wretched crew is as much slower. Morale is shown with your other figures, on a scale of 0 to 100, and 50 changes nothing.

Left alone, morale settles at 50. With a musician aboard it settles at 80. Many taverns, larger ports most of all, have a fiddler, piper or drummer looking for a ship for 120 gold. One is enough, and they can be lost in a fight like any other sailor. You hear them play on deck now and then.

Defeating any ship and finishing a quest raise morale for a while, and losing sailors lowers it. These wear it down for as long as they last:

| Cause | What to do about it |
|---|---|
| Too much fighting | Rest. One fight does no harm, several in a row do. Weariness passes quickly in port |
| Unpaid wages | Wages are 2 gold per sailor every 3 minutes at sea. If you cannot pay, you owe the crew until you settle up in a tavern |
| Stale food | Food starts to go stale after 2.5 minutes at sea. Buy fresh food at a market |
| Sickness | Stale food makes sailors ill. They cannot work, and recover slowly on fresh food or quickly in port |
| Short rations, hunger and thirst | Fill up in port |
| Heavy storms | Sail out of them |

Rum in the hold adds 12. The crew drinks it alongside the water, so the water lasts longer, and lives on it when the water is gone. If you mean to sell it, choose *Keep it for sale* at the rum stand.

The *Sailors* table in a tavern shows what is moving morale and by how much.

### Mutiny

If morale falls to 12 or lower at sea, the crew starts to talk of mutiny, and you have 45 seconds to put it right: reach a port, where the clock stops, or lift morale above 20. Otherwise they take the ship, its refits, the cargo and all but 60 of your gold, and leave you alone in a small boat with some food and water. Your buildings in the ports remain yours, and the law forgets you, since it was looking for the ship.

## What to spend gold on

**Bigger ships.** You set out in a small boat with 100 gold. Every lawful port sells fishing boats, towns also sell sloops, and major ports sell the rest. They take your old ship in part payment. Your crew, cargo and refits come along.

| Ship | Gold | Hull | Cannons | Hold | Crew |
|---|---|---|---|---|---|
| Small boat | yours from the start | 40 | none | 8 | 2 |
| Fishing boat | 300 | 65 | 2 | 16 | 5 |
| Sloop | 1,000 | 100 | 4 | 30 | 16 |
| Brig | 2,500 | 170 | 6 | 60 | 22 |
| Merchantman | 5,500 | 210 | 4 | 130 | 24 |
| Frigate | 9,000 | 280 | 12 | 70 | 36 |

The small boat has no guns and cannot be refitted, but raiders do not think it worth the trouble.

**Buildings.** In any lawful port, choose *Invest in the port*. What you pay for flies your gold pennant, helps the port grow, and stands even if the port declines.

| Building | Gold | What it does |
|---|---|---|
| Trading house | 1,200 | Better prices for you, and a share of the port's trade to collect when you call |
| Dry dock | 1,500 | Repairs at half price, with every refit and ship for sale |
| Harbour battery | 2,000 | Fires on raiders nearby, and halves the harm of raids |
| Theatre | 2,800 | Keeps people content when luxuries run short, and draws twice as many sailors |

## Governing a port

Pay for two buildings in a lawful port and its council asks you to be governor. You can hold one such post at a time. A house with your gold flag goes up near the harbour, and the port carries a star at sea and on the chart.

*Govern the port*, on the harbour screen, is where you decide how it is run:

| Decision | What it does |
|---|---|
| Taxes | Fill the port's treasury, more of it the richer the port. Low taxes let the port grow a little larger, high ones hold it back |
| Standing order | The treasury pays merchants extra to bring one good the port needs, such as tools, until there is enough |
| Warden patrol | Two warden ships keep to the port's waters, for 12 gold a minute |
| Public works | Any of the buildings above, and one new workshop for the island: a distillery or a smithy |

You receive 15% of the taxes as pay, which waits for you in port. The rest belongs to the port: you can add your own gold to the treasury, but not take any out. You keep the post until you step down, or sink a merchant on the way to or from your port.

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
| Drag, scroll, `C` | Look around, move closer, look north again |

The game saves itself as you play. **Save** keeps a separate copy you can return to with **Load**. Saves stay in your browser and are not sent anywhere.

## Run it locally

There is nothing to install or build, but the game needs a local web server:

```bash
python3 -m http.server 8377
```

Then open http://localhost:8377.

Run the tests with `npm test` (needs Node.js 22 or later).

## How it is built

Plain JavaScript modules, WebGL, Canvas 2D and Web Audio, with nothing to install. The 3D drawing uses [three.js](https://threejs.org), which is included in `vendor/`. Sound effects are generated in code, and the music is played from notes with a few recorded instruments.

| Path | What is there |
|---|---|
| `src/state.js` | Shared game state |
| `src/world/` | Islands, ports, pathfinding, rocks and piers (`hazards.js`), town plans (`town.js`), how ports grow (`growth.js`) and where goods are made from others (`industry.js`) |
| `src/sim/` | Ships, combat, storms, AI, quests (`quests.js`), crew morale (`morale.js`), governing a port (`governor.js`) and the update loop |
| `src/render/` | The chart's paper, the spyglass, the harbour screen and instruments. `style.js` holds the colours every view shares, `models.js` the buildings, `shipModels.js` the ships and `figures.js` the people, all made of the solids in `parts.js` |
| `src/render3d/` | The world in 3D: sea, islands, towns and ships, the market, tavern and shipyard (`rooms.js`) and the sea chart on its table (`table.js`) |
| `src/music/` | The tunes as notes (`songs.js`), the band that plays them (`player.js`) and which tune plays where (`index.js`) |
| `src/ui/` | HUD and port screens |
| `src/trade.js`, `src/economy.js` | Trading rules and prices |
| `src/save.js`, `src/session.js` | Saving and loading |

## Music

Ten original tunes in the style of about 1650 to 1725: three for the sea, four for taverns and three for pirate coves. Every tavern's band knows a different set, and each player moves to the notes of their own part. The instruments in `src/music/samples.mp3` come from the MuseScore General SoundFont, used under the MIT License. See [its notices](src/music/SAMPLES-LICENSE.md).

## Artwork

The market, tavern, shipyard, harbour and cove pictures, which the game no longer shows, were created with Google generative AI.
The ship sprites, which the game no longer shows either, were created with generative AI too, using ChatGPT (Astra 6.3 model).

## Licence

The code is available under the [MIT License](LICENSE). The images in `assets/` are not covered by it.
