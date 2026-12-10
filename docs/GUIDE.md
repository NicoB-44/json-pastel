# JSON pastel user guide

[Français](GUIDE.fr.md) · [Project overview](../README.md) · [Open the editor](https://nicob-44.github.io/json-pastel/)

## Enter JSON or open a file

Paste a document, drop one file onto the source panel, or select **Try an example**. The sample expedition includes objects, arrays, and seven levels of nesting, counting the root as level 0. With automatic source hiding enabled, a valid paste, file drop, or example opens the full-screen preview on mobile. Select **Edit JSON** to return to the source.

The editor rejects files over **3 MB** before reading them and enforces a limit of **1 million characters** after UTF-8 decoding. Typing, clearing the editor, or dropping another file cancels the effect of any earlier read still in progress.

In the source field, **Tab** inserts one indentation step. **Shift+Tab** moves to the previous control. Press **Esc**, then **Tab** to move to the next control.

English is the initial language. Select **EN / FR** in the header to change languages while editing. The browser remembers the choice when storage is available. The URL parameters `lang=en` and `lang=fr` override that preference. An explicit language selection carries over into the configuration link.

## How the colors work

The default palette is `#F7C8D8`, `#FAD7F0`, `#CFE6FF`, `#D7F7F0`, and `#FFF1C9`. The root always uses its first color. For a parent with N children, JSON pastel divides the parent’s color interval into N segments with N+1 boundaries. Each child takes the starting color of its own segment, and its children subdivide that segment in turn. A single child takes the starting color of its parent’s range.

Intermediate hues follow a red–yellow–blue color wheel mapped to RGB hues. For example, the path from yellow to blue passes through green. Saturation and brightness interpolate linearly. The last palette color does not wrap back to the first, and nested branches stay within their own intervals.

The **Depth** settings use the deepest point in the whole document to scale color intensity across every branch. The default saturation range is 100% to 50% and the brightness range is 100% to 200%. Brightness is mapped to a theme-appropriate range to avoid clipping to white. Indentation keeps its ancestors’ backgrounds, including on closing lines.

The default theme is dark. The header button cycles through dark, light, and system. The **Hierarchy** switch turns colored backgrounds on or off, including indentation. Syntax colors, folding, and export remain available. Turning the backgrounds back on restores the same shades.

## Settings

**Settings** stays expanded below the editor; scroll down to reach all its controls. On desktop, the editor adapts to the viewport height, leaving the settings heading and the start of its content visible when space allows. Small screens keep a readable minimum editor height. **Reset** restores the default settings and preserves the current source-panel visibility.

### Palette and intensity

- Use the color pickers or HEX fields to edit individual colors. The **+** button adds a color. A palette can contain 1 to 24 colors.
- Copy the HEX list or replace it and select **Apply**. The field accepts `#RGB` and `#RRGGBB` values separated by spaces, commas, or semicolons. Invalid input leaves the active palette intact.
- Drag a handle with the mouse or touch. A vertical line marks the insertion point across rows. On the keyboard, use the arrow keys on a handle, or **Home** and **End** to move it to an edge. A drop outside the palette or **Esc** cancels the drag. The preview and configuration link reflect the new order after the drop.
- **Randomize** keeps the current number of colors. It chooses a starting hue and a base step on a cyclic 0–255 scale, varying the step within 24–127. Nearby successive colors stay distinct. Saturation starts in the 44–84% range with up to 11 percentage points of variation, and brightness in the 73–90% range with up to 6 points of variation.
- Set independent **Start** and **End** values from 0 to 250% for saturation and brightness. The sliders and numeric fields stay in sync. The handles can cross to reverse a ramp. Saturation at 0% produces gray and 100% uses the base value. Brightness adapts to the theme. The ranges affect backgrounds independently of syntax colors. Check text contrast when using custom values.
- Each child uses its full assigned hue interval. Older configuration codes containing `hueSpread` are normalized to 100 when loaded or saved.

### Display and the source panel

Adjust indentation (1–8 spaces), text size, line height, corner radius (2–12 px, default 5), syntax colors for each theme, automatic source hiding, and rounded blocks. A 4 px inset separates the colored block’s left edge from its first character, including at the root. Only the outer left corners of a group are rounded. The parent color shows through those corners, and right edges stay square. PNG and HTML exports include the chosen radius.

On desktop, automatic source hiding collapses the source after a valid paste, file drop, or example load. Invalid input keeps the source available for correction. The left-pointing chevron at the right of the source header hides the panel manually. The panel icon at the left of the preview reopens it with the original text. The animation respects the system’s reduced-motion preference.

### Use a configuration on another device

The base address opens the default editor configuration. Under **Settings → Your configuration**, select **Open in full screen by default** if desired. Copy the link with the clipboard button, bookmark it, or open it in a new tab to try it. The document stays in the original tab.

The checkbox adds `?fullscreen=1`. Customized settings add a `#config=JP7.…` fragment containing the differences from the versioned defaults. The editor restores the exact values and checks a corruption checksum. Links containing JP1 through JP6 codes are also supported. An invalid code displays a message and loads the defaults.

The link includes visual settings, maximum depth, source-panel visibility, and manual folds. Folds refer to positions in the tree. Opening the link leaves the source accessible, and the first valid document restores folds at matching positions.

## Full screen

The expand button in the preview header makes the editor fill the page. Use the source-panel button to edit the document. Click expand again or press **Esc** to restore the previous panel layout and scroll position. The checkbox in **Your configuration** controls how its link opens.

## Search and folding

Search is a case-insensitive literal match across the complete document, including collapsed branches. The results include their parent lines and delimiters for context. Clearing the search restores the previous view and folds.

Enter a whole number under **Depth** or use **− / +**, from 0 to the document’s actual depth. The root is level 0. Nonempty containers at or below the selected level expand. Deeper containers appear as `{ … }` or `[ … ]`. Simple values and empty containers stay visible.

Use the arrow on any nonempty container to override its fold state, including by keyboard. Expanding one branch beyond the maximum affects that branch only. Its children still follow the depth limit or their own overrides. Folding and reopening a parent preserves its children’s overrides, as does changing the theme.

Changing the depth limit clears all manual overrides, including those in hidden branches. Editing the JSON also clears manual overrides. Folds change the preview only. Copies and exports contain the full document with its indentation and colors.

## Exports and limits

| Format | Result |
| --- | --- |
| PNG at 2× | Every line, including backgrounds, syntax colors, and rounded corners. Images exceeding 16,384 px per dimension or 32 million pixels in total are rejected. |
| Standalone HTML | Selectable text, indentation, backgrounds, corners, and syntax colors with inline styles. The file opens directly in a browser and uses no scripts or remote resources. |
| Rich text | HTML and plain JSON on the clipboard. Requires browser support and HTTPS or localhost. The receiving app may strip styles. Use the HTML file when exact appearance matters. |
| JSON | Complete formatted text, without colors. |

BBCode has no universal standard for background colors. JSON pastel uses HTML for rich text. Strict JSON is limited to 1 million characters, 100 levels, and 20,000 values or output lines. Numbers (including integers beyond JavaScript’s safe precision), duplicate keys, and escape sequences retain their original spelling. JSON stays in browser memory.
