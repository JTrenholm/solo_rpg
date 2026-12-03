# Solo Engine — AI-Powered Solo Tabletop RPG

![Solo Engine Gameplay](screenshot.jpeg)

A mobile-friendly Progressive Web App (PWA) for running solo tabletop RPG campaigns with an AI Game Master powered by Google Gemini. Designed to be modular, fast, and 100% client-side—bring your own world, ruleset, and free Gemini API key.

👉 **[Play Live on GitHub Pages](https://jtrenholm.github.io/solo_rpg/)**

---

## Features

- **Bring Your Own Key (BYOK):** Uses your own free Google Gemini API key directly from the browser—no subscriptions, accounts, or paywalls.
- **Swappable Worlds & Dynamic Theming:** Fully interchangeable setup—play the built-in campaigns or load your own custom rules and world files, and the UI automatically adapts its color theme, stats, and labels to match your setting.
- **Interactive Topographic Maps:** Generates zoomable, pan-and-pinch SVG maps for your campaign with elevation contours, points of interest (POIs), danger levels, and known NPCs per location.
- **Persistent State, Dice & Backups:** Tracks characters, gear, journals, clocks, and campaign history locally in your browser (`IndexedDB` / `localStorage`) with built-in dice rolling, Undo/Reroll controls, slash commands (`/status`, `/quests`, `/memory`), and one-click `.json` save export/import.
- **Installable Mobile PWA:** Add it directly to your phone's home screen (iOS Safari or Android Chrome) for a full-screen, app-like experience.
- **Zero Backend:** Everything runs locally in your browser. Your saves and API key stay on your device.

---

## How to Play

1. **Get a free Gemini API key** from [Google AI Studio](https://aistudio.google.com/app/apikey).
2. **Open the app** at [https://jtrenholm.github.io/solo_rpg/](https://jtrenholm.github.io/solo_rpg/).
3. **Enter your API key** in the Settings menu (it is saved locally in your browser).
4. **Pick a campaign or load your own** world/rules files and start playing.

### Installing on Mobile
- **iOS (Safari):** Tap the **Share** button → **Add to Home Screen**.
- **Android (Chrome):** Tap the **Menu (⋮)** → **Install app** / **Add to Home screen**.

---

## Privacy & API Key Security

- **No backend server:** This app is hosted statically on GitHub Pages.
- **Local storage only:** Your Gemini API key and campaign save data are stored strictly in your browser's `localStorage / IndexedDB`.
- **Direct requests:** Prompts are sent directly from your browser to Google's Gemini API—your key is never sent to or logged by any third-party server.

---

## Local Development

If you want to fork the project or run it locally:

```bash
# Clone the repository
git clone https://github.com/JTrenholm/solo_rpg.git
cd solo_rpg

# Install dependencies
npm install

# Start the local dev server
npm run dev

# Build for production
npm run build
