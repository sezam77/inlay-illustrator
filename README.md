# Inlay Illustrator (streaming build)

A stripped-down fork of Inlay Illustrator for Lumiverse that keeps only **streaming mode**: your roleplay model writes
image tags while it replies, and the extension renders them with your Lumiverse NovelAI or ComfyUI connection as soon as
each tag is complete.

The analyzer pipeline, character asset workspace, Maid Atelier, zoom viewer, count panel and image puppet of upstream
Inlay Illustrator are not part of this build.

## How it works

- **Instruction.** Before every generation, an interceptor injects the streaming instruction (at a depth, into the main
  system prompt, or wherever you put `[[INLAY_IMAGE_RULES]]`). It lists the characters already known in this chat.
- **Profiles.** At the start of a reply the model writes hidden profiles for new characters and outfits:
  `<inlay-char name="Mika" tag="mika (blue archive)">body tags</inlay-char>`, `<inlay-char name="Mika.swimsuit">outfit tags</inlay-char>`.
  They are stored per chat and hidden from the message.
- **Image tags.** Where a picture fits, the model writes `{[Mika.swimsuit, Asuna] 2girls, rating, scene tags}`. Each finished
  tag is composed (rating split, quality and artist tags, the characters' stored look and outfit, NovelAI character prompts
  on V4+) and sent to the image model while the text keeps streaming. A placeholder shows until the picture replaces the tag.
- **History.** Older replies show the model their tags instead of the images, so it keeps the format.
- Stopping, swiping or regenerating cancels the images that are not done. Click a streamed image to render it again, copy
  its prompt or open it.

## Setup

1. Install the extension and grant its permissions. `app_manipulation` is privileged (an admin approves it); without it the
   settings open in a full-screen float widget (`ui_panels`).
2. Drawer tab **Inlay Illustrator** → **Open settings**.
3. **Image generation:** pick a Lumiverse NovelAI or ComfyUI connection, the model, and the sampling / workflow settings.
4. **Streaming mode:** turn it on, adjust the instruction, rating / quality / artist tags, prompt template and image size.
   The drawer tab also has an on / off switch.

Other pages: **Prompt inspector** (the last 40 image prompts and the tags they came from), **Run logs**, **Display**
(interface size of the extension's screens).

## Development

```sh
bun install --frozen-lockfile
bun test
bun run typecheck
bun run build      # scoped Tailwind CSS + dist/backend.js + dist/frontend.js
bun run deploy     # build, then copy into the local Lumiverse extension folder
```

Layout:

- `src/backend.ts`: entry; interceptor, render hook, host events, RPC channel.
- `src/backend/fork/`: streaming controller (`streaming.ts`), tag / profile parsing and prompt composition
  (`stream-markup.ts`), settings / inspector / review / profile stores (`services.ts`), RPC handlers (`index.ts`).
- `src/backend/services/`: storage, image service (NovelAI / ComfyUI through `spindle.imageGen`), sources, run log.
- `src/frontend.tsx`, `src/frontend/`: drawer launcher, settings overlay, chat-side review dialog and image menu.
- `src/shared/contract/`: types and normalizers shared by both sides (`fork.ts` = streaming, `rpc.ts` = protocol). The
  image settings schema (`config.ts`) is inherited from the Asset Maid port and still built on `character.ts`, `chat.ts`,
  `history.ts` and `atelier.ts`.

## Credits

Upstream: [Inlay Illustrator](https://github.com/japolino/inlay-illustrator) by japolino, whose image service and settings
schema are ported from the RisuAI plugin [Asset Maid](https://github.com/acahaAM/Asset-Maid) by acahaAM.
