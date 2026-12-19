# Barney

A card game for 2–8 friends. Lowest hand wins.

- `index.html` + `peerjs.min.js`: the web version. Hosted on GitHub Pages; one player creates a room, friends join with the 4-letter code. Also has pass-and-play and computer players.
- `claude-artifact/index.html`: the version that runs as a Claude artifact (online rooms use Claude's shared storage).

Rules are in the app under "How to play Barney".

## Wraparound crowns

`torus-crowns/`: a region-and-crowns logic puzzle on a wrapping (toroidal) board, with a seeded generator that guarantees a unique solution, difficulty ratings from a logic solver, and explained hints. Open `torus-crowns/index.html`.
