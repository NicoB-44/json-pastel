# JSON pastel user guide

[Français](GUIDE.fr.md) · [Project overview](../README.md) · [Open the editor](https://jsonpastel.net/)

## Enter JSON or open a file

On the welcome screen, paste with **Ctrl+V** or **⌘+V**, drop a file, or select **Open a file**. **Write JSON** places the cursor in **Source**. **Try an example** loads a sample expedition with seven levels of nesting.

Select **?** to start a 14-step guided tour using the example document. Explore the collapsible side panel, all three preview modes, folding, search and the breadcrumb. The tour then opens Settings and demonstrates changes on selected branches before covering sharing and exports.

Use **Next** and **Previous** at your own pace. On animated steps, **Replay** restarts the current demonstration. Automatic animations respect your device’s reduced motion preference. Press **Esc** or select **Exit tour** to return to your document with your settings and scroll position intact.

Once a document is loaded, pasting in the preview never replaces it. In **Source**, paste at the cursor or over the selection. Click the folder icon to open another file. To empty the source, hold **Clear** for one second as the red outline fills. A quick click leaves the text intact. The editor stays open and ready for typing.

Click the staggered lines to the left of the folder to indent the JSON using the **Indentation** setting. When the source is already indented, the button shows two chevrons. Click to compact the JSON onto one line. Holding the button always compacts the JSON. The outline fills even if the source is already compact. Use **Space** or **Enter** on the keyboard. The button is disabled for empty or invalid input.

Formatting preserves key order, duplicate keys, numeric spelling and spaces inside strings. Sorting, search and folds in the preview stay in place. On narrow screens the tabs may show icons only.

Dragging a file over the page reveals the drop area in the preview when the panel is closed, or in **Source** when the panel is open. Cancelling restores the previous view.

When the editor is empty, **Settings** shows a live preview with sample data. The sample disappears when you leave the tab. Close the empty panel to return to the welcome screen.

The editor rejects files over **3 MB** before reading them and enforces a limit of **1 million characters** after UTF-8 decoding. Typing, clearing the editor, or dropping another file cancels the effect of any earlier read still in progress.

In the source field, **Tab** inserts one indentation step. **Shift+Tab** moves to the previous control. Press **Esc**, then **Tab** to move to the next control.

JSON pastel defaults to French if your browser’s primary language is French (for example, `fr-FR` or `fr-CA`) and to English otherwise. Select **EN / FR** in the header to change languages while editing. The browser remembers the choice when storage is available. The URL parameters `lang=en` and `lang=fr` override that preference. Only explicit language choices carry over into the configuration link.

In **Source**, each line of the document has one number, even when it wraps on screen. Blank lines count too.

A triangle points to the line where JSON Pastel detected a syntax error. Hover over the triangle or the error message to highlight the line and the character. Hovering over the message brings the error into view if needed. For an incomplete document, the marker may point to the end of the text. Click the triangle or the message to move the cursor there, or focus either control and press **Enter** or **Space**.

## Hover paths

Hover a key, value, or row to see its path, value and type followed by the formatted line number in parentheses in the preview footer, including in Graphic mode. Highlighting, parent dashes and repeated-key dots appear after **1.5 seconds** of hovering. Moving within the same row does not restart the delay; changing rows, leaving the preview or scrolling cancels the previous wait. Array items start at **#1** and retain their original positions during search. Visible parent keys, the current key and its value turn white with a subtle glow in the dark theme and become darker in the light theme, without changing text width. Long paths are shortened.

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

- **Interpolated** (default). Each parent divides its color range into equal segments, one per child. Each child takes the starting color of its segment and subdivides it in turn.
- **Alternating**. Each object or array cycles through the palette from the first color, without blending. With three colors, the first five children use positions 1, 2, 3, 1, 2.
- **Hybrid**. The first level with multiple siblings cycles through the palette, skipping any leading single-child wrappers. Each branch receives the range from its color to the next palette color, wrapping from the last to the first. Descendants recursively subdivide that range without restarting the palette.

Interpolated and Hybrid blend neighboring palette colors in OKLab to produce intermediate shades. Depth settings apply after blending.

In all three modes, **Depth** scales intensity across all visible branches using the deepest expanded level minus the initial neutral levels. The default saturation range is 100% to 165% and the brightness range is 120% to 200%. Brightness is mapped to a theme-appropriate range to avoid clipping to white. Indentation keeps its ancestors’ backgrounds, including on closing lines.

The **Transparency** slider controls how much background color remains visible. At 0% backgrounds become neutral; shadow intensity and blur remain unchanged. At 100% the colors are unchanged. **Start** defaults to 55% and **End** to 80%. The value varies linearly from the first colored level to the deepest visible level. A single colored level uses the start value. Shadows are independent of this transparency in the preview and HTML/PNG exports.

The **Saturation**, **Brightness** and **Transparency** checkboxes enable each adjustment independently. Unchecking uses **100% at every level** and disables the corresponding fields and sliders, while preserving the Start/End values. Checking again restores those values. Links preserve disabled settings.

The theme follows the system by default. The initial palette runs from periwinkle (`#8695F5`) to mint (`#60D6B0`). The broad upper brushstroke shows the gradient. The thin stroke below shows the individual palette colors with diagonal edges. Click the brushstrokes to open palette settings. Click the theme button in the site header or on the right of the **Settings** tab to switch between light and dark. Hold to follow the system theme again. In full screen, use the button in **Settings**. **Graphic** places values beside keys or array indices. **Colored** displays indented JSON with hierarchical backgrounds. **Raw** keeps indentation and syntax highlighting on a neutral background. All three modes support folding.

Use **A-Z** next to the mode selector to sort keys in every object, including objects inside arrays. Click again to reverse the order and a third time to restore the original order. Copies and exports follow the displayed order. The source text and array element order stay unchanged.

## Settings

The left panel has two tabs: **Source** for the JSON and **Settings** for its appearance. Settings scroll independently while the preview stays visible. Switching tabs preserves their scroll positions and the preview width. The tabs remain accessible at the top; use the left/right arrows, Home or End to switch with the keyboard. On narrow screens the panel sits above the preview. Both tabs also work in full screen.

**Share your configuration** appears first, followed by Palette, Depth, Shadows and gradients, Display, and Syntax highlighting. Hold **Reset** for one second to restore defaults without changing whether the side panel is open. A quick click shows a reminder and keeps your settings. The guided tour opens the appropriate tab at each step and restores your previous view when it ends.

The fixed Settings footer keeps **Reset** on the left and a configuration-copy button on the right. Clicking either its truncated URL or its icon copies the complete link. Subtle shadows at the top and bottom of Source, Settings and the JSON preview indicate content beyond the visible area; they fade away at the corresponding scroll limit. In the light theme, headings and controls use a lighter palette accent than small text, while preserving readable contrast.

### Palette and intensity

- Click a segment of the palette preview or its matching swatch to open the color picker. You can also edit the HEX fields directly. The **+** button adds a color. A palette can contain 1 to 24 colors.
- Palette and syntax swatches open the same integrated color picker in both themes. Drag in the color area, adjust hue, or enter HEX/RGB values. Changes appear immediately; the left comparison swatch restores the initial color. **Done**, **Esc**, or clicking outside closes the picker and keeps the selected color. In the color area, arrow keys adjust saturation and value; hold **Shift** for larger steps.
- The HEX list and its **Copy** and **Apply** icon buttons share one row. Hover over the field or buttons for help. Apply with the checkmark or **Enter**. Codes can be joined directly (`#abc#123456`) or separated by any characters outside `0–9`, `A–F` and `#`; lowercase and codes without `#` also work. Whole runs of three or six HEX digits are kept in order; incomplete or overlong fragments are ignored. If no valid color remains, or more than 24 are found, the active palette stays unchanged.
- Drag a handle with the mouse or touch. A vertical line marks the insertion point across rows. On the keyboard, use the arrow keys on a handle, or **Home** and **End** to move it to an edge. A drop outside the palette or **Esc** cancels the drag. The preview and configuration link reflect the new order after the drop.
- The palette button on **About** generates a new palette for the entire site. Its first color also sets the contact form accent.
- **Randomize** keeps the current number of colors. It chooses a starting hue and a base step on a cyclic 0–255 scale, varying the step within 24–127. Nearby successive colors stay distinct. Saturation starts in the 44–84% range with up to 11 percentage points of variation, and brightness in the 73–90% range with up to 6 points of variation.
- Set independent **Start** and **End** values from **0 to 250% for saturation** and **50 to 250% for brightness**. Older brightness values below 50% are automatically raised to 50%, including in configuration links and when brightness is disabled. The sliders and numeric fields stay in sync. The handles can cross to reverse a ramp. Saturation at 0% produces gray and 100% uses the base value. Brightness adapts to the theme. The ranges affect backgrounds independently of syntax colors. Check text contrast when using custom values.
- In interpolated mode, each child uses its full assigned hue interval. Older configuration codes containing `hueSpread` are normalized to 100 when loaded or saved.

### Display and the source panel

Adjust indentation (1–8 spaces), text size (default 11 px), line height (default 20 px), corner radius (0–12 px, default 6), syntax colors for each theme, and automatic source hiding. Set the radius to 0 for square corners. A 4 px inset separates the colored block’s left edge from its first character, including at the root. Only the outer left corners of a group are rounded. The parent color shows through those corners, and right edges stay square. PNG and HTML exports include the chosen radius.

Automatic source hiding is off by default. Existing links retain their choice. When enabled, it closes the side panel after a valid file import, example load or paste into an empty editor. On mobile, the preview then opens in full screen. The panel stays open while editing. Invalid JSON opens **Source** for correction. Use the button at the left of the preview toolbar to hide or reopen the panel, even in full screen. The animation respects the system’s reduced-motion preference.

### Shadows and gradients

The **Shadows and gradients** card before **Display** contains two independent options, on by default with **55% shadow intensity** and **70% gradient intensity**:

- **Outer shadows by level** draws a shadow around each continuous surface, including its right edge. Consecutive siblings stay joined even when their colors differ.
- **Radial color gradients** blend the main color on the left with the next color at the bottom right in OKLab. Each gradient spans the full height of its block. Alternating mode uses the next palette swatch, wrapping at the end. Interpolated and Hybrid modes use the end of the block’s assigned range.

Corners and shadows share the same closed contour, with the actual parent background visible through the corners. The right inset mirrors the left indentation. A common width follows the content while reserving space after the text; long lines remain accessible by horizontal scrolling. Search and folding recompute visible surfaces. Neutral levels receive neither effect. HTML and PNG exports retain both effects.

Each effect has a checkbox, a slider and a numeric field from **0 to 100%**. At 0% the effect is invisible. At 100% it reaches full intensity. Unchecking turns off the effect and disables and dims both controls while retaining the chosen intensity. Checking restores that intensity.

**Shadow blur** has its own slider and numeric field from **1 to 24 px**: low values give a sharp edge, high values a diffuse shadow. The default is **14 px**. Blur is independent of intensity, disabled while shadows are unchecked and retained for the next activation. HTML and PNG exports also retain it.

Links preserve intensities and blur even when effects are disabled.

### Use a configuration on another device

The base address restores this browser’s preferences from **localStorage**. A shared link overrides them for the current visit. Editing a customization setting then saves the entire active configuration. **Reset** saves the defaults. The guided tour and changes to the preview mode leave stored preferences untouched.

At the top of **Settings → Share your configuration**, **Open the link in full screen** is checked for new configurations. Uncheck it to create a link that opens in the normal layout. Existing configuration links retain their opening mode; visiting the base address still opens the normal layout. Copy the link with the clipboard button, bookmark it, or open it in a new tab to try it. The document stays in the original tab.

The fragment `#cfg=A` preserves the previous five-color settings. The new two-color preset uses `#cfg=HDZccUrw3oMJpvGaHDSvrYNawASBaP7kjB6yn8O`. Older JP1 through JP14 links remain readable and their checksums are ignored. If decoding fails, the app displays a message and uses the defaults for this visit.

Language (`lang=fr` or `lang=en`), full screen (`fs=1`) and preview mode (`view=c` for Colored or `view=r` for Raw) are independent of the code. Links without a mode open in **Graphic**.

The code includes visual settings and automatic panel hiding. The document, search, displayed depth, folds and panel position stay in the current tab. Each new document opens fully expanded with an empty search.

## Full screen

The expand button in the preview header makes the editor fill the page. Use **Open side panel** to access either Source or Settings while staying in full screen. Click expand again or press **Esc** to restore the previous panel layout and scroll position. The checkbox in **Share your configuration** controls how its link opens.

## Search and folding

Search is a case-insensitive literal match across the complete document, including collapsed branches. The results include their parent lines and delimiters for context. Clearing the search restores the previous view and folds.

Use **− / +** or enter a whole number under **Depth**. Level **1** shows the root properties or items. Each subsequent level expands one layer of nonempty objects and arrays. Deeper containers appear as `{ … }` or `[ … ]`. Simple values and empty containers stay visible without adding a step. When there is nothing to expand, the control stays at **1** and is disabled.

The counter shows the deepest expanded level. If two branches reach level 6, the counter and color scale change only when the last one folds. Search uses the levels visible in its results.

The depth icon shows one, two or three levels of branches. Beyond three levels, the icon stays the same and the counter shows the exact depth.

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
| JSON | Complete formatted text, without colors. |
| Copy formatted JSON | Copies the entire indented document to the clipboard. Requires HTTPS or localhost. |

Strict JSON is limited to 1 million characters, 100 levels, and 20,000 values or output lines. Numbers (including integers beyond JavaScript’s safe precision), duplicate keys, and escape sequences retain their original spelling. JSON stays in browser memory.
