# Web GUI verification

The refresh is live on Render. See [hosted verification and before/after screenshots](hosted/README.md) for public-page checks and their limits.

Run the web server, then `node tests/web-gui.mjs`. Set `UZBEKGRAM_WEB_URL` for another local port and `CHROMIUM_PATH` for your Chromium installation. The test intercepts HTTP requests with fixtures and does not write to a database. Live socket send/delivery is outside this GUI test; offline send is verified disabled.

Six configurations: 320/390/1440 px, saved light/dark theme. Covers email-code errors, unread filtering, search, profile save, short-screen scrolling, Escape dismissal, reply context, overflow and page errors. Screenshots are written to ignored `web-evidence/`.

![Mobile inbox](inbox-mobile.png)
![Mobile conversation](chat-mobile.png)
