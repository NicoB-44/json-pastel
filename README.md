# JSON pastel

[Français](README.fr.md)

**Your JSON. A little clearer.**

Explore JSON with pastel backgrounds that show how objects and arrays fit together. Paste a document, drop a file, or choose **Try an example** to explore the Shade Observatory, a fictional expedition with seven levels of nesting. JSON processing runs in your browser, with no installation or account.

**[Open JSON pastel](https://jsonpastel.net/)** · [User guide](docs/GUIDE.md) · [Contributing](CONTRIBUTING.md) · [About](https://jsonpastel.net/about.html)

![JSON pastel in the dark theme, with EN selected in the header and the example document beside its color-coded preview.](docs/images/json-pastel.png)

## What you can do

- Read the structure with colored indentation, fold individual branches, or set a maximum expansion depth.
- Search the entire document, including folded branches, and switch to full screen.
- Customize the palette, shading, typography, syntax colors, and theme.
- Export a 2× PNG, a standalone HTML file, or formatted JSON. You can also copy the formatted JSON.
- Paste a code or link into **Configuration** and press Enter to import settings without changing your view or full screen. **Copy** creates a complete link to share.

The interface defaults to French if your browser’s primary language is French and to English otherwise. Use **EN / FR** in the header to switch languages. An explicit language choice is included in your configuration link.

## Privacy and document limits

The editor processes JSON in memory. Reloading clears the document, so export it if you want to keep it. Configuration links contain settings only. Opening a link leaves your local preferences intact until you edit a setting. JSON content is not sent to Cloudflare Web Analytics.

The official public site uses Cloudflare Web Analytics to measure visits and performance. It loads a Cloudflare script and sends page addresses, referral information and performance metrics to Cloudflare. According to Cloudflare, this service uses no cookies or browser storage and does not track individual visitors over time. [Cloudflare data collection documentation](https://developers.cloudflare.com/speed/observatory/rum-beacon/)

Only the editor and About page on `https://jsonpastel.net/` load analytics. Local previews and copies hosted elsewhere do not load the beacon. The local preview server also blocks external scripts and outgoing application requests through its Content Security Policy. Standalone HTML exports contain no analytics.

GitHub Pages handles the requests that load the public site. [GitHub Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement)

| Operation | Limit or behavior |
| --- | --- |
| Read JSON | Strict JSON, up to 1 million characters, 100 levels, and 20,000 values or output lines |
| Drop a file | Up to 3 MB before reading, followed by the character limit after decoding |
| Export PNG | Up to 16,384 pixels per dimension and 32 million pixels in total |
| Copy formatted JSON | Requires clipboard support and HTTPS or localhost |

Large numbers, duplicate keys, and escape sequences retain their original spelling. See the [user guide](docs/GUIDE.md) for details.

## Run locally

On Windows, double-click **`test-local.cmd`**. It checks that the preview responds before opening it in your browser. Keep the console open and refresh the page after editing files. Close the console or press **Ctrl+C** to stop the server. The launcher uses Node.js 20 or later from the Codex runtime cache or your `PATH`.

The launcher reserves **4170** for `release/*` branches. For other branches and copies without Git, it looks for a compatible server for this directory on **4171 through 4179**, then takes the first free port if needed. Run each branch in a separate worktree for parallel previews. If another server occupies the release port or all development ports are taken, the launcher stops with an error.

From the repository directory, use Node.js 20 or later:

```sh
node server.mjs
```

Open the address printed in the terminal. The running release is available at <http://127.0.0.1:4170/>. The server listens only on your computer. In PowerShell, use the following commands to choose a port outside the reserved range and restore automatic selection when the server stops.

```powershell
$env:PORT = "4200"
try { node server.mjs } finally { Remove-Item Env:PORT }
```

## Firefox prototype

On Windows, run [test-firefox.cmd](test-firefox.cmd) to try the first-run experience in a fresh temporary Firefox profile. Settings open in the foreground with 26 test scenarios available in the other tab. The website and extension use the same [viewer](viewer/). The [Firefox guide in French](firefox/README.md) covers permissions, expected results, and automated checks.

## Tests and contributions

```sh
node --test
```

Tests cover validation, exact JSON values, colors, folding, exports, and configuration codes. GitHub Actions runs them on pull requests and pushes to `main`. [Test workflow](.github/workflows/tests.yml)

Report bugs or suggestions in [GitHub Issues](https://github.com/NicoB-44/json-pastel/issues). To propose a change, open a pull request. The maintainer reviews and decides which changes to merge. [Contribution guide](CONTRIBUTING.md)

## GitHub Pages

After changing `index.html`, `about.html` or `viewer/language.mjs`, run `node build-seo.mjs` and `node --test`. The script updates the SEO blocks and generates the static pages in `fr/`, the sitemap and `robots.txt`. Commit the generated files with the sources. The social cards `social.png` and `social.fr.png` are static 1200 × 630 images.

The `CNAME` file sets the production domain to `jsonpastel.net`. Keep the hostname in Cloudflare Web Analytics → Manage site in sync with this domain.

Configure the Contact & feedback recipient in Formspree. Keep email optional in the service's validation rules. If you switch forms, update the public `formId` in [contact.mjs](contact.mjs) and the URL allowed by `connect-src` in `index.html` and `about.html`. Only the official HTTPS site can submit messages. Local previews validate input without sending anything.

On submission, Formspree receives the subject, message and any contact details provided. The form includes a hidden spam trap. It never attaches the JSON document or editor settings.

The site deploys from **Settings → Pages → Deploy from a branch → main → / (root)**. The `.nojekyll` file lets Pages serve static files directly. The Node.js server is for local use. Each push to `main` triggers deployment. The test workflow runs separately and does not itself block deployment.

## Author and license

Created by [NicoB-44](https://github.com/NicoB-44). [Source code](https://github.com/NicoB-44/json-pastel)

Copyright (c) 2026 NicoB-44. JSON pastel is source-available under the **MIT License with the Commons Clause 1.0**. The Commons Clause places a restriction on selling the software, so this license does not meet the OSI definition of open source. [Full license](LICENSE)

Personal and professional use is free. You may modify and share the software subject to the license, including retaining the required notices and the Commons Clause.

Selling a product or service for a fee or other consideration whose value derives entirely or substantially from the software’s functionality requires separate permission. This can include hosting, consulting, or support. Some integrations in a larger product with independent value are permitted. The license governs the precise scope. [License terms](LICENSE) · [Commons Clause explanation](https://commonsclause.com/)

To request permission, open a public issue describing the intended use. Keep confidential information out of the request. Permission requires an explicit agreement. [Request commercial permission](https://github.com/NicoB-44/json-pastel/issues/new?template=commercial-permission.md)
