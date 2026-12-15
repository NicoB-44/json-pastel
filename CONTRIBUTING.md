# Contributing to JSON pastel

[Français](CONTRIBUTING.fr.md)

Bug reports, suggestions, and pull requests are welcome. For a substantial change, open an issue first so the intended behavior can be discussed.

## Report an issue

Choose a template in [GitHub Issues](https://github.com/NicoB-44/json-pastel/issues). For a bug, include the browser and version, steps to reproduce it, and the expected and actual results. A small fictional JSON document makes a good test case. Issues, screenshots, and pull requests are public. Remove personal data, access keys, and confidential information before posting.

## Propose a change

1. Fork the repository and create a branch.
2. Run `node server.mjs` and open the URL printed in the terminal. On Windows, double-click `test-local.cmd` to launch the server and open the browser. Node.js 20 or later is sufficient. There are no packages to install.
3. Keep the change focused and follow the existing project conventions.
4. Run `node --test`. For interface changes, check both themes, English and French, a narrow viewport, and keyboard navigation.
5. Open a pull request against `main`. Describe the problem, your changes, and how you checked them. Include a screenshot for a visual change.

GitHub Actions runs the automated tests on pull requests and pushes to `main`. Check the browser rendering separately.

## Project map

| File | Purpose |
| --- | --- |
| `site.mjs` | Site startup, configuration links, and local preferences |
| `viewer-assets.mjs` | Shared preview and Firefox assets. Register new viewer modules and styles here |
| `firefox/extension/` | Detection, permissions, popup, and Firefox viewer startup |
| `firefox/build.mjs` | Run `node firefox/build.mjs` to assemble the extension in `dist/firefox/` |
| `index.html`, `viewer/styles.css`, `viewer/app.mjs` | Editor interface and interactions |
| `viewer/engine.mjs` | JSON validation, tree model, colors, and HTML exports |
| `viewer/config.mjs` | Settings, palettes, and configuration codes |
| `viewer/language.mjs` | French translations and language selection |
| `viewer/example.mjs`, `viewer/example.fr.mjs` | English and French editions of the seven-level sample |
| `viewer/file-input.mjs` | File-size limits and cancellation of stale reads |
| `viewer/png-export.mjs` | PNG rendering from a complete model and theme |
| `viewer/engine.test.mjs`, `viewer/config.test.mjs` | Engine and configuration tests |
| `viewer/file-input.test.mjs`, `server.test.mjs` | File limits, concurrent reads, and preview server routes |
| `about.html`, `about.mjs` | Project information, language, and theme |
| `server.mjs` | Local static server |

Keep JSON processing local, preserve the original spelling of values, and use relative paths that work under `/json-pastel/`. Use English for source strings, comments, and default documentation. Put French strings in the translation catalog or a French-specific file. Update the [user guide](docs/GUIDE.md) and its [French edition](docs/GUIDE.fr.md) when behavior changes.

## Contribution license

By submitting a contribution for inclusion, you confirm that you have the rights to submit it and agree that it can be distributed under the project’s **MIT License with the Commons Clause 1.0**. [Full license](LICENSE)

You retain your copyright. A contribution does not transfer ownership or grant blanket permission to relicense it. Separate commercial permission involving third-party contributions must take the contributors’ rights into account. The maintainer decides which proposals to merge into the official site.
