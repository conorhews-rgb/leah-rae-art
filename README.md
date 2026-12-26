# Leah Rae Fine Art

Static site, no build step. Open with any web server: `python3 -m http.server 4611`

- `index.html`, `style.css`, `app.js`: the whole site
- `ART` at the top of `app.js`: titles, Shopify variant ids, colors, zoom spots, drifting parts
- `tools/make_assets.py <originals> img`: makes the crop, line drawing, motion map and palette for each painting
- Checkout uses Shopify cart links, so orders, payment and shipping stay in Leah's existing store. Prices are set in `app.js` (`PRICE`) and must match Shopify.
