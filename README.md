# Watchlist

Simple checklist web apps, built to live on the iPhone home screen. No build step, no server code, no accounts.

Live at https://roundangle.github.io/Watchlist_app/ (GitHub Pages, published from `main`).

## Lists

| List      | Address                | Storage key                | Icon  |
|-----------|------------------------|----------------------------|-------|
| Watchlist | `/Watchlist_app/`           | `checklist:v1`           | blue  |
| Groceries | `/Watchlist_app/groceries/` | `checklist:groceries:v1` | green |
| Shows     | `/Watchlist_app/shows/`     | `checklist:shows:v1`     | red   |

Each list has its own address, name, icon and storage key, so their items never mix.

To add another list, copy the `shows/` folder. In its `index.html`, change `data-list`, `data-title`, `data-examples`, the page title and the icon paths. Update its `manifest.webmanifest` to match, add the new files to `ASSETS` in `sw.js`, and make a set of icons.

## Files

- `app.js`, `app.css`: the app itself, shared by every list
- `index.html`, `groceries/index.html`, `shows/index.html`: one small page per list (name, icon, storage key)
- `*/manifest.webmanifest`, `icons/`: home-screen name and icon for each list
- `sw.js`: lets every list open offline

## Add a list to the iPhone home screen

1. Open the list's address in **Safari**.
2. Tap Share → **Add to Home Screen** → Add. On newer iOS, Share is inside the ⋯ menu.
3. Open it **from the home-screen icon** from now on.

The home-screen app keeps its own storage, separate from Safari tabs. Items you add in a Safari tab won't show up in the icon version, so add your items from the icon.

## Data

Each list is saved on the phone (localStorage). It does not sync to other devices. Deleting a list's home-screen icon deletes its items. Use ⋯ → **Share / copy list** for a quick text backup, and ⋯ → **Paste in a list…** to bring items in.

## Updating

After changing any file, bump `VERSION` in `sw.js`. Then open the app twice to pick up the change.
