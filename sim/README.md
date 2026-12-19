# Barney simulator

Plays computer-vs-computer games with the real rules and computer logic, read straight from ../index.html.

    node sim.js <players> <games> <seed> <mode>

mode: base (today's cautious computer in every seat), bold, early or smart (seat 0 plays that persona). For smart, SKIP=noHalf|noCount|oldThrow|oldCall switches one skill off.

smart.js is the Smart computer: one turn of lookahead, halving-aware scoring, card counting and odds-based Barney calls. calibrate.js checks its odds against real outcomes.

report.html is the write-up of the first run: 5,000 games at each table size from 2 to 8 players.
