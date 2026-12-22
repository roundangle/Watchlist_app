# Watchlist

A single checklist web app, built to live on the iPhone home screen. No build step, no server code, no accounts.

## Files

- `index.html`: the whole app (HTML, CSS and JS)
- `manifest.webmanifest`, `icons/`: home-screen name and icon
- `sw.js`: lets the app open offline

## Put it online (one-time)

It must be served over **https** to install properly. Any static host works:

- **Netlify Drop**: sign in at https://app.netlify.com/drop and drag this folder onto the page.
- **GitHub Pages**: push this folder to a repo, then turn on Settings → Pages → "Deploy from branch".

## Add it to the iPhone home screen

1. Open the URL in **Safari**.
2. Tap Share → **Add to Home Screen** → Add.
3. Open it **from the home-screen icon** from now on.

The home-screen app keeps its own storage, separate from Safari tabs. Items you add in a Safari tab won't show up in the icon version, so add your items from the icon.

## Data

The list is saved on the phone (localStorage). It does not sync to other devices. Use ⋯ → **Share / copy list** for a quick text backup, and ⋯ → **Paste in a list…** to bring items in (for example from Google Keep).

## Updating

After changing any file, bump `VERSION` in `sw.js`. Then open the app twice to pick up the change.
