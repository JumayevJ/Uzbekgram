# Web GUI verification

The refresh is live on Render. See [hosted verification and before/after screenshots](hosted/README.md) for public-page checks and their limits.

Run the web server, then `node tests/web-gui.mjs`. Set `UZBEKGRAM_WEB_URL` for another local port and `CHROMIUM_PATH` for your Chromium installation. The test intercepts HTTP requests with fixtures and does not write to a database. Live socket send/delivery is outside this GUI test; offline send is verified disabled.

Eight configurations: 320/390/768/1440 px, saved light/dark theme. Covers email-code errors, unread filtering, search, profile save, short-screen scrolling, Escape dismissal, reply context, overflow and page errors. Screenshots are disabled by default; explicitly set `GUI_SCREENSHOTS=1` to write them to ignored `web-evidence/`.

`node tests/web-interaction.mjs` runs a local-only HTTP/Socket.IO fixture flow through successful email login, search, sending, reply and profile save. It also verifies preservation of the history reading position, jump-to-latest, multiline composer growth and menu keyboard focus. Set `UZBEKGRAM_WEB_URL` to the local server (default port 3012). CI runs both checks along with the real PostgreSQL/API/browser regression. Neither fixture test verifies real email delivery.

![Mobile inbox](inbox-mobile.png)
![Mobile conversation](chat-mobile.png)
