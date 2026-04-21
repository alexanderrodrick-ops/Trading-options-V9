# Options Verdict

Options Verdict is a static options-trading site built with plain HTML, CSS, and JavaScript so it can be deployed directly to GitHub Pages.

The main experience has been rebuilt around one core idea: show a clear overall judgment first, then explain why that judgment exists and how to act on it.

## What the main site includes

- Live daily market data from Twelve Data
- Stock search by company name or ticker
- A judgment-first homepage with a dominant overall verdict card
- A ranked opportunity board showing the highest bullish scores across a watchlist
- Daily candlestick chart rendering with 1 month, 3 month, 6 month, and 1 year views
- A plain-English reason panel that explains what is helping or hurting the verdict
- An execution playbook comparing stock, long call, and bull call spread structures
- Black-Scholes call pricing and a compact Greeks readout
- Local browser storage for your last symbol, API key, expiry days, and rate

## Files

- `index.html` - main GitHub Pages site
- `styles.css` - visual design and responsive layout
- `app.js` - API fetching, verdict engine, charting, and rendering

## Run locally

Open `index.html` in a browser, or use a simple static server if you prefer.

## GitHub Pages deploy

1. Create a new GitHub repository.
2. Upload `index.html`, `styles.css`, `app.js`, and any extra pages you want to keep.
3. Commit and push to `main`.
4. In GitHub, open `Settings -> Pages`.
5. Set the source to deploy from the `main` branch root.

## API setup

This site uses the Twelve Data API.

- Create an account at [Twelve Data](https://twelvedata.com/).
- Copy your API key from the Twelve Data dashboard.
- Paste the key into the API key field on the site.

Because this is a fully static site, the API key is used in the browser and stored in local storage on your device.

## Notes

- If the API request fails or your key is missing, the site shows a clear error instead of fake data.
- The options model uses Black-Scholes for a European call estimate.
- The verdict engine is educational and analytical, not financial advice.
