<p align="center">
  <img src="assets/banner.jpg" width="100%" alt="A painted desk at night by a rain-streaked window: a glowing orange mushroom lamp, stacks of records, coffee cups and a sleeping black cat. A neon sign in the window reads Rainy Night.">
</p>

<p align="center">
  <b>Your Claude sessions, at a desk by the window, while it rains.</b>
</p>

<p align="center">
  <a href="#install"><img src="https://img.shields.io/badge/install-one_line-e8622c?style=for-the-badge&labelColor=131211" alt="Install with one line"></a>
  <img src="https://img.shields.io/badge/Claude-desktop_mod-e8622c?style=for-the-badge&labelColor=131211" alt="A mod for the Claude desktop app">
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-MIT-32d74b?style=for-the-badge&labelColor=131211" alt="Code under the MIT license"></a>
</p>

## Install

In a terminal session of Claude Code:

```
/plugin install rainy-night --marketplace owenwalSe7en/rainy-night
```

Answer `y`, press Enter, and every session you open in the Claude desktop app has the look.

<details>
<summary><b>From your shell, or from the desktop app</b></summary>

<br>

From a shell:

```sh
claude plugin install rainy-night --marketplace owenwalSe7en/rainy-night
```

In the desktop app: click **+** next to the prompt box, then **Plugins**, then **Add marketplace** with `owenwalSe7en/rainy-night`, then **Add plugin**.

</details>

## See it

<p align="center">
  <img src="assets/demo.gif" width="100%" alt="A session finishes its work and its dot in the sidebar turns green and flashes. Then the sidebar closes and the rest of the painted room slides into view.">
</p>

<p align="center"><sub>A rendered preview, drawn from the mod's own scene and colors.</sub></p>

- **A painting behind your work.** The desk sits behind the conversation, with your messages and Claude's on dark cards so they stay easy to read.
- **Green means done.** When a session finishes, its dot flashes green six times, then stays green. You see it from whichever session you're in.
- **More room when you close the sidebar.** The painting carries on underneath it, so closing the menu shows the whole lamp, more window and a row of records.
- **Near-black everything else.** Quiet panels and soft white text, so the lamp is the brightest thing in the room.

## A painting made of 127,642 characters

<p align="center">
  <img src="assets/details.jpg" width="100%" alt="Three close-ups of the painting: the orange lamp and its reflection in the glass, a pink record sleeve beside a coffee cup, and the black cat asleep on a cushion.">
</p>

The app takes no photo as a background. It draws vector shapes, and it leaves the background blank once they pass 131,072 characters. So there is no image file in this mod: the whole room is 50 flat colors and 440 strokes of rain and glint, traced to spend its characters where your eye goes first. The cat gets a palette of its own, or it would vanish into the dark.

The flash is a trick too. A mod can't animate that dot, but it can set the theme. So the session that finishes leaves a note, every open session checks for one each second, and the one you're looking at switches its green between dim and bright.

The tracer is in [`scripts/`](scripts), if you like that sort of thing.

## Make it yours

Fork it, then change these:

| To change | Edit |
| --- | --- |
| The green, the panels, the text colors | [`hooks/look.ts`](hooks/look.ts) |
| How dark the painting sits behind the conversation | `glass.opacity` in [`hooks/look.ts`](hooks/look.ts) |
| How long and how fast the dot flashes | [`hooks/flash.ts`](hooks/flash.ts) |

`claude plugin test .` checks that the look loads, the dot flashes when it should, and the painting stays under the app's limit.

## Good to know

- The painting shows in the desktop app. Terminal sessions look the same as before.
- The rain is painted, so it doesn't move.
- The dot shares its color with a few other things, so focus rings, ticked boxes and switches turn green too. When one session finishes, every green dot on screen flashes.
- It's a dark look, whatever your light or dark setting.
- Tested on a Mac with Claude Code 2.1.341 and 2.1.355. It includes a phone version of the scene, which hasn't been tried on a phone yet.

## Turn it off

```sh
claude plugin disable rainy-night@rainy-night
```

Swap `disable` for `uninstall` to remove it.

## Credits and license

The code is under the [MIT license](LICENSE). Two things in this repo are [not covered by it](NOTICE.md):

- **The painting** (`hooks/scene.ts` and everything in `assets/`). It's traced from the rainy-night desk on X's Writer page. Please don't reuse it outside this mod.
- **`hooks/make-colors.js`** and its types, which come with Claude Code's own tools for making mods.

This is a fan-made mod. It isn't made or endorsed by Anthropic or X.
