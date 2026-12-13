# JSON pastel user guide

[Français](GUIDE.fr.md) · [Project overview](../README.md) · [Open the editor](https://nicob-44.github.io/json-pastel/)

## Enter JSON or open a file

On the welcome screen, paste with **Ctrl+V** or **⌘+V**, drop a file, or select **Open a file**. **Write JSON** places the cursor in **Source**. **Try an example** loads a sample expedition with seven levels of nesting.

Select **?** to start a 14-step guided tour using the example document. Explore the collapsible side panel, all three preview modes, folding, search and the breadcrumb. The tour then opens Settings and demonstrates changes on selected branches before covering sharing and exports.

Use **Next** and **Previous** at your own pace. On animated steps, **Replay** restarts the current demonstration. Automatic animations respect your device’s reduced motion preference. Press **Esc** or select **Exit tour** to return to your document with your settings and scroll position intact.

Once a document is loaded, pasting in the preview never replaces it. In **Source**, paste at the cursor or over the selection. Use **Open** to choose another file. **Clear** keeps the editor open and ready for typing.

Dragging a file over the page reveals the drop area in the preview when the panel is closed, or in **Source** when the panel is open. Cancelling restores the previous view.

When the editor is empty, **Settings** shows a live preview with sample data. The sample disappears when you leave the tab. Close the empty panel to return to the welcome screen.

The editor rejects files over **3 MB** before reading them and enforces a limit of **1 million characters** after UTF-8 decoding. Typing, clearing the editor, or dropping another file cancels the effect of any earlier read still in progress.

In the source field, **Tab** inserts one indentation step. **Shift+Tab** moves to the previous control. Press **Esc**, then **Tab** to move to the next control.

JSON pastel defaults to French if your browser’s primary language is French (for example, `fr-FR` or `fr-CA`) and to English otherwise. Select **EN / FR** in the header to change languages while editing. The browser remembers the choice when storage is available. The URL parameters `lang=en` and `lang=fr` override that preference. Only explicit language choices carry over into the configuration link.

When an error message gives a line and column, click the message to move the cursor there. The editor opens the **Source** panel if needed. With the message focused, press **Enter** or **Space** to do the same.

## Hover paths

Hover a key, value, or row to show its path immediately in the center of the preview footer. Highlighting, parent dashes and repeated-key dots appear after **1.5 seconds** of hovering. Moving within the same row does not restart the delay; changing rows, leaving the preview or scrolling cancels the previous wait. Array items start at **#1** and retain their original positions during search. Visible parent keys, the current key and its value turn white with a subtle glow in the dark theme and become darker in the light theme, without changing text width. Long paths are shortened.

To the left of line numbers, a **dash** marks hierarchical parents and a **dot** marks visible lines with the exact same key, including in other objects. Search adds a **right-pointing triangle** to lines matching the query. Priority is **triangle > dot > dash**. Parents retained only for search context do not receive a triangle.

Markers and the copy icon fade in and out over 140 ms; text and paths use 120 ms. Leaving an interactive target ends its hover state immediately, without a retention delay. Reduced motion disables these transitions. This feedback belongs to the preview and is not included in exports.

## Copy a branch

The **Copy** icon appears only when hovering the marker area to the left of a line number, or when it receives keyboard focus. Hovering text or the number does not reveal it. It temporarily replaces the marker without adding a column. On touch devices, tap this position to copy. The marker returns when the action disappears. The chevron and `…` remain dedicated to folding.

Hovering or focusing the icon immediately highlights its copy target. Opening and closing lines of an object or array copy the same complete block, without its parent key or trailing comma, using the selected indentation. A scalar property copies as `"temperature": -18.4`, **without a trailing comma**; a scalar array item or root value copies on its own. Folding and search never remove data from this copy. Large numbers, duplicate keys and escapes are preserved. A checkmark confirms success for 1.5 seconds. The toolbar’s copy button still copies the complete document. Search triangles appear without waiting for the hover delay.

## How the colors work

The default palette is `#F7C8D8`, `#FAD7F0`, `#CFE6FF`, `#D7F7F0`, and `#FFF1C9`. Text and indentation use a neutral background slightly darker than the line numbers and fold controls area. This background remains visible when hierarchical colors are off.

Leading levels always stay neutral while each contains a single item. A root array counts as one item. In `[{"test":"bla"},{"test":"bli"}]`, the brackets and their indentation stay neutral. The two objects are siblings, so each gets a color. All their descendants receive colors too.

The last block keeps its color even when it is alone or empty. In `{"outer":{"a":1}}`, only the root stays neutral. The documents `{"a":1}`, `[]` and `{}` receive color at the root. Folding does not change this rule. This behavior is always enabled, including for older links that disabled it.

The first colored item uses the first palette color. Three modes control how colors are assigned.

- **Interpolated** (default). Each parent divides its color range into equal segments, one per child. Each child takes the starting color of its segment and subdivides it in turn. Intermediate hues follow a red–yellow–blue wheel where the path from yellow to blue passes through green. Saturation and brightness interpolate linearly.
- **Alternating**. Each object or array cycles through the palette from the first color, without blending. With three colors, the first five children use positions 1, 2, 3, 1, 2.
- **Hybrid**. The first level with multiple siblings cycles through the palette, skipping any leading single-child wrappers. Each branch receives the range from its color to the next palette color, wrapping from the last to the first. Descendants recursively subdivide that range without restarting the palette. Links using this mode are saved as **JP14**; older links remain readable.

In all three modes, **Depth** scales intensity across all branches using the maximum document depth minus the initial neutral levels. The default saturation range is 100% to 50% and the brightness range is 100% to 200%. Brightness is mapped to a theme-appropriate range to avoid clipping to white. Indentation keeps its ancestors’ backgrounds, including on closing lines.

The **Transparency** slider controls how much background color remains visible. At 0% backgrounds become neutral; shadow intensity and blur remain unchanged. At 100% the colors are unchanged. **Start** and **End** both default to 100%. The value varies linearly from the first colored level to the deepest level, regardless of folding. A single colored level uses the start value. Shadows are independent of this transparency in the preview and HTML/PNG exports.

The **Saturation**, **Brightness** and **Transparency** checkboxes enable each adjustment independently. Unchecking uses **100% at every level** and disables the corresponding fields and sliders, while preserving the Start/End values. Checking again restores those values. **JP13** links retain disabled checkboxes; older links keep all three adjustments enabled.

The default theme is dark. The header button cycles through dark, light, and system. **Graphic** places values beside keys or array indices. **Colored** displays indented JSON with hierarchical backgrounds. **Raw** keeps indentation and syntax highlighting on a neutral background. All three modes support folding.

## Settings

The left panel has two tabs: **Source** for the JSON and **Settings** for its appearance. Settings scroll independently while the preview stays visible. Switching tabs preserves their scroll positions and the preview width. The tabs remain accessible at the top; use the left/right arrows, Home or End to switch with the keyboard. On narrow screens the panel sits above the preview. Both tabs also work in full screen.

**Share your configuration** appears first, followed by Palette, Depth, Shadows and gradients, Display, and Syntax highlighting. **Reset** restores defaults without changing whether the side panel is open. The guided tour opens the appropriate tab at each step and restores your previous view when it ends.

The fixed Settings footer keeps **Reset** on the left and a configuration-copy button on the right. Clicking either its truncated URL or its icon copies the complete link. Subtle shadows at the top and bottom of Source, Settings and the JSON preview indicate content beyond the visible area; they fade away at the corresponding scroll limit. In the light theme, headings and controls use a lighter palette accent than small text, while preserving readable contrast.

### Palette and intensity

- Use the color pickers or HEX fields to edit individual colors. The **+** button adds a color. A palette can contain 1 to 24 colors.
- Palette and syntax swatches open the same integrated color picker in both themes. Drag in the color area, adjust hue, or enter HEX/RGB values. Changes appear immediately; the left comparison swatch restores the initial color. **Done**, **Esc**, or clicking outside closes the picker and keeps the selected color. In the color area, arrow keys adjust saturation and value; hold **Shift** for larger steps.
- The HEX list and its **Copy** and **Apply** icon buttons share one row. Hover over the field or buttons for help. Apply with the checkmark or **Enter**. Codes can be joined directly (`#abc#123456`) or separated by any characters outside `0–9`, `A–F` and `#`; lowercase and codes without `#` also work. Whole runs of three or six HEX digits are kept in order; incomplete or overlong fragments are ignored. If no valid color remains, or more than 24 are found, the active palette stays unchanged.
- Drag a handle with the mouse or touch. A vertical line marks the insertion point across rows. On the keyboard, use the arrow keys on a handle, or **Home** and **End** to move it to an edge. A drop outside the palette or **Esc** cancels the drag. The preview and configuration link reflect the new order after the drop.
- **Randomize** keeps the current number of colors. It chooses a starting hue and a base step on a cyclic 0–255 scale, varying the step within 24–127. Nearby successive colors stay distinct. Saturation starts in the 44–84% range with up to 11 percentage points of variation, and brightness in the 73–90% range with up to 6 points of variation.
- Set independent **Start** and **End** values from **0 to 250% for saturation** and **50 to 250% for brightness**. Older brightness values below 50% are automatically raised to 50%, including in configuration links and when brightness is disabled. The sliders and numeric fields stay in sync. The handles can cross to reverse a ramp. Saturation at 0% produces gray and 100% uses the base value. Brightness adapts to the theme. The ranges affect backgrounds independently of syntax colors. Check text contrast when using custom values.
- In interpolated mode, each child uses its full assigned hue interval. Older configuration codes containing `hueSpread` are normalized to 100 when loaded or saved.

### Display and the source panel

Adjust indentation (1–8 spaces), text size, line height, corner radius (0–12 px, default 5), syntax colors for each theme, and automatic source hiding. Set the radius to 0 for square corners. A 4 px inset separates the colored block’s left edge from its first character, including at the root. Only the outer left corners of a group are rounded. The parent color shows through those corners, and right edges stay square. PNG and HTML exports include the chosen radius.

Automatic source hiding is off by default. Existing links retain their choice. When enabled, it closes the side panel after a valid file import, example load or paste into an empty editor. On mobile, the preview then opens in full screen. The panel stays open while editing. Invalid JSON opens **Source** for correction. Use the button at the left of the preview toolbar to hide or reopen the panel, even in full screen. The animation respects the system’s reduced-motion preference.

### Shadows and gradients

The **Shadows and gradients** card before **Display** contains two independent options, on by default with **50% shadow intensity** and **80% gradient intensity**:

- **Outer shadows by level** draws a shadow around each continuous surface, including its right edge. Consecutive siblings stay joined even when their colors differ.
- **Radial color gradients** keeps the main color on the left and introduces the next color at the bottom right. Alternating mode uses the next palette swatch, wrapping at the end; interpolated and hybrid modes use the end of the element's assigned interval. Each gradient spans its whole element rather than restarting on every row.

Corners and shadows share the same closed contour, with the actual parent background visible through the corners. The right inset mirrors the left indentation. A common width follows the content while reserving space after the text; long lines remain accessible by horizontal scrolling. Search and folding recompute visible surfaces. Neutral levels receive neither effect. HTML and PNG exports retain both effects; rich-text copying keeps solid backgrounds for compatibility with receiving applications.

Each effect has a checkbox, a slider and a numeric field from **0 to 100%**. At 0% the effect is invisible; at 100% it matches the original rendering. Unchecking turns off the effect and disables and dims both controls while retaining the chosen intensity. Checking restores that intensity.

**Shadow blur** has its own slider and numeric field from **1 to 24 px**: low values give a sharp edge, high values a diffuse shadow. The default is **16 px**. Blur is independent of intensity, disabled while shadows are unchecked and retained for the next activation. HTML and PNG exports also retain it.

Custom intensities use **JP10** links; custom blur uses **JP11**, even when shadows are unchecked. Older links remain readable and restore defaults for missing settings (100% intensity, 6 px blur). With a radius of at least 2 px, blur at 6 px does not require the JP11 format.

### Use a configuration on another device

Settings are saved automatically in the browser's **localStorage**, without cookies or saving the JSON document. The base address restores the last configuration saved on that browser and site, including the share-link checkbox. **Reset** also saves the defaults. Clearing site data removes these preferences; unavailable or invalid storage falls back to defaults. A configuration link takes priority over local preferences and becomes the saved configuration. The guided tour does not change saved preferences.

At the top of **Settings → Share your configuration**, **Open the link in full screen** is checked for new configurations. Uncheck it to create a link that opens in the normal layout. Existing configuration links retain their opening mode; visiting the base address still opens the normal layout. Copy the link with the clipboard button, bookmark it, or open it in a new tab to try it. The document stays in the original tab.

The checkbox adds `?fullscreen=1`. A compact `#config=JP8.…` fragment specifies the settings, even when sharing defaults, so the recipient's local preferences cannot override them. Values and exact RGB colors are packed into URL-safe characters, omitting defaults where useful. Everything is encoded and restored in the browser, without a shortening service, server storage, or a network request for the settings. The editor checks a corruption checksum. Existing links containing JP1 through JP7 codes remain supported; newly copied links use JP8 through JP14 depending on the selected settings. JP12 supports a radius of 0 or 1 px; JP13 retains disabled depth adjustments without changing older link formats. An invalid code displays a message and loads the defaults without overwriting saved preferences.

The link preserves the selected preview mode (**Graphic**, **Colored**, or **Raw**). Older links without a mode open in **Graphic**.

The link includes visual settings, maximum depth, source-panel visibility, and manual folds. Folds refer to positions in the tree and share common path prefixes in the compact code. More custom colors or manual folds still make the link longer. Opening the link leaves the source accessible, and the first valid document restores folds at matching positions.

## Full screen

The expand button in the preview header makes the editor fill the page. Use **Open side panel** to access either Source or Settings while staying in full screen. Click expand again or press **Esc** to restore the previous panel layout and scroll position. The checkbox in **Share your configuration** controls how its link opens.

## Search and folding

Search is a case-insensitive literal match across the complete document, including collapsed branches. The results include their parent lines and delimiters for context. Clearing the search restores the previous view and folds.

Enter a whole number under **Depth** or use **− / +**, from 0 to the document’s actual depth. The root is level 0. Nonempty containers at or below the selected level expand. Deeper containers appear as `{ … }` or `[ … ]`. Simple values and empty containers stay visible.

By default, depth follows the document: new levels stay expanded as you type, including after incomplete JSON. Choosing a lower depth keeps that limit across edits, even if the document temporarily becomes shallower. Returning to the document’s maximum depth resumes automatic expansion.

In the preview, the count after a folded array shows its direct items (`[ … ], · 24 items`). For an object, it shows its direct properties (`{ … } · 6 properties`). Empty containers have no count. Click the arrow, the `…` or the count to expand the branch, or use **Enter** or **Space** on any of these controls.

Expanding one branch beyond the maximum affects that branch only. Its children still follow the depth limit or their own overrides. Folding and reopening a parent preserves its children’s overrides, as does changing the theme.

In the editor, folding and depth changes use a short animation to help you keep your place. Repeated actions redirect the movement without waiting. Large views use a lighter effect, and the system preference for reduced motion disables these animations.

Changing the depth limit clears all manual overrides, including those in hidden branches. Editing the JSON also clears manual overrides. Copies and exports contain the full document.

## Exports and limits

PNG and HTML use the active mode (**Graphic**, **Colored**, or **Raw**), theme, colors, and effects visible in that mode. Search and depth limits never remove data from the files.

| Format | Result |
| --- | --- |
| PNG at 2× | All branches expanded. Metadata lists JSON Pastel in `Software` and the site URL in `Comment`. Images can be up to 16,384 px per dimension and 32 million pixels in total. For larger documents, use HTML. |
| Standalone HTML | Manual folds are restored when the file opens. Select text and expand or collapse branches with the chevrons, even offline. The file includes its own styles and script. |
| Rich text | HTML and plain JSON on the clipboard. Requires browser support and HTTPS or localhost. The receiving app may strip styles. Use the HTML file when exact appearance matters. |
| JSON | Complete formatted text, without colors. |

BBCode has no universal standard for background colors. JSON pastel uses HTML for rich text. Strict JSON is limited to 1 million characters, 100 levels, and 20,000 values or output lines. Numbers (including integers beyond JavaScript’s safe precision), duplicate keys, and escape sequences retain their original spelling. JSON stays in browser memory.
