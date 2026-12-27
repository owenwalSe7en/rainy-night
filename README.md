# Rainy Night

A dark theme for the Claude desktop app. It adds a background image and flashes a session's dot green when the session finishes.

<img src="assets/banner.jpg" width="100%" alt="The theme's background: a desk at night by a rainy window, with an orange lamp, stacks of records, coffee cups and a black cat.">

## Features

- **Background:** an illustrated desk and window behind every conversation. Messages sit on dark panels so text stays readable.
- **Session status:** when a session finishes, its dot flashes green six times, then stays green. You can see this from any other session. Working sessions keep the app's gray dot.
- **Sidebar:** the background continues under the sidebar, so closing it shows more of the image.
- **Colors:** near-black panels with off-white text.

## Install

In a terminal session of Claude Code:

```
/plugin install rainy-night --marketplace owenwalSe7en/rainy-night
```

Answer `y` and press Enter. The theme applies to all your sessions in the desktop app.

From a shell instead:

```sh
claude plugin install rainy-night --marketplace owenwalSe7en/rainy-night
```

From the desktop app instead: click **+** next to the prompt box, then **Plugins**, then **Add marketplace** with `owenwalSe7en/rainy-night`, then **Add plugin**.

## Preview

<img src="assets/demo.gif" width="100%" alt="A session finishes and its dot in the sidebar flashes green. The sidebar then closes, showing more of the background.">

A rendered preview made from the theme's background and colors, not a screen recording.

## Limitations

- The background appears in the desktop app only. Terminal sessions are unchanged.
- The background is still. The rain doesn't move.
- The green dot color is shared with focus rings, checkboxes and switches, so those are green too.
- When one session finishes, every green dot on screen flashes.
- The theme is always dark, regardless of your light or dark setting.
- Tested on macOS with Claude Code 2.1.341 and 2.1.355. The phone version of the background is untested.

## Customize

Fork the repo and edit these files:

| To change | Edit |
| --- | --- |
| Colors | [`hooks/look.ts`](hooks/look.ts) |
| How dim the background is behind the conversation | `glass.opacity` in [`hooks/look.ts`](hooks/look.ts) |
| Flash length and speed | [`hooks/flash.ts`](hooks/flash.ts) |

Run `claude plugin test .` to check that the theme loads, the dot flashes and the background is within the app's size limit.

## How it works

<img src="assets/details.jpg" width="100%" alt="Three close-ups of the background: the lamp, a record sleeve beside a coffee cup, and the sleeping cat.">

- The app's theme API draws vector shapes, not image files, and leaves the background blank above 131,072 characters. The background is an SVG of 128,698 characters: 50 flat colors plus short strokes for rain and highlights. The scripts that generate it are in [`scripts/`](scripts).
- A mod can't animate the session dot, but it can change the theme's colors. The finished session writes a note to shared storage, other open sessions check for it once a second, and the green alternates between dim and bright.

## Update or remove

```sh
claude plugin update rainy-night@rainy-night
```

```sh
claude plugin disable rainy-night@rainy-night
```

To remove it, use `uninstall` in place of `disable`.

## License

The code is under the [MIT license](LICENSE). Two things are [not covered by it](NOTICE.md):

- **The background art** (`hooks/scene.ts` and `assets/`). It is traced from the rainy desk image on X's Writer page. Please don't reuse it outside this theme.
- **`hooks/make-colors.js`** and its types, which come with Claude Code's tools for making mods.

This is an unofficial project, not made or endorsed by Anthropic or X.
