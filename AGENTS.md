<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Era Of Giants — architecture rules

- Game rules (survival, growth, bots, world generation) live in `src/game/sim/` as plain TypeScript with no React or three.js imports, so they stay unit-testable.
- Per-frame state lives in the mutable runtime (`src/game/runtime.ts`); React/zustand (`src/game/store.ts`) only holds HUD values, throttled — never call setState inside `useFrame`.
- A single stepper (`src/game/scene/GameLoop.tsx`) advances input, actions, player, survival, bots, camera and HUD in that order.
- Dinosaurs are procedural low-poly rigs built once per species and shared (`dinoRig.ts`), because CC0 model sources were unreachable from the sandbox; replace with GLBs only if a CC0 source becomes available.
- Anatomy choices live in presentation-only `scene/anatomy.ts`, with literature and uncertainty in `scene/anatomy-sources.md`; preserve gameplay stats when revising reconstructions.
- Mobile trees use bounded shadow-only instances on layer 1, while the sun shadow camera includes layers 0 and 1; this keeps tree shadows without rendering the whole forest twice.
- Coins and purchases are changed only through security-definer database functions (`buy_dino`, `claim_survival_coins`, `save_growth`); profiles have no client UPDATE policy so players cannot edit coins directly.
- The menu price list in `src/game/data/dinos.ts` must match `public.dino_price()`; a test enforces this.
- Accounts are username + password: the username maps to a synthetic email (`src/lib/account.ts`) and email auto-confirm is on, so password recovery by email is not possible.
- Multiplayer is client-authoritative broadcast + presence on one realtime channel at 5 Hz; bots are simulated locally per client (not synced).
- Dev-only debug hooks: `window.__eogAudio` is the audio engine; `window.__eog` exposes the live runtime (teleport via `player.x/z`, set `vitals.growth`, push `actions`).
- All sound is synthesized with Web Audio in `src/game/audio/` (no audio files): calls come from per-species voice numbers (`voices.ts`), ambience from the biome + altitude mix in `src/game/sim/soundscape.ts`; positioned calls use our own stereo pan + distance gain from `audio/spatial.ts` (not PannerNode, which flips ears for sounds below a flyer) and are re-placed every frame; how wild dinosaurs react to calls lives in `reactToCall` (`sim/bots.ts`) and is unit-tested.
- Player calls are broadcast as a `call` event on the world channel; each client plays them positioned and applies `reactToCall` to its own local bots.
- Textures are procedural canvas textures built lazily in the browser (`src/game/scene/textures.ts`), multiplied over vertex/instance colours; dinosaur rigs get box-projected UVs so one shared scale texture covers every part. No image files, so nothing can 404.
- Pterosaur wings are separate rig parts (`DinoRig.wings`, pivot at the shoulder) animated in `DinoModel` from `motion.flying`: flapping in the air, folded into front limbs on the ground.
- Small wild animals (insects, birds, lizards) live in `src/game/sim/critters.ts`: a fixed pool kept around the local player, respawned nearby when far or eaten, not synced. Only carnivores up to `SMALL_PREDATOR_MAX` body length can catch them (Comer/Atacar); rendered as instanced meshes in `scene/Critters.tsx`.
- World chat is a `chat` broadcast on the world channel (no database storage); text rules and send limits live in `src/game/sim/chat.ts` and are unit-tested, receivers re-clean text and drop senders over the limit.
- Weather (rain, storms, floods) comes from the wall clock in `src/game/sim/weather.ts` so all players match without syncing; floods raise the water plane and the player's water surface in GameLoop (`waterY`), bots/terrain keep the base water level.
