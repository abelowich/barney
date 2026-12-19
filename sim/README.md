# Barney simulator

Plays computer-vs-computer games with the real rules and computer logic, read straight from ../index.html.

    node sim.js <players> <games> <seed> <mode>

mode: base (today's cautious computer in every seat), bold, early or smart (seat 0 plays that persona). For smart, SKIP=noHalf|noCount|oldThrow|oldCall switches one skill off.

smart.js is the Smart computer: one turn of lookahead, halving-aware scoring, card counting and odds-based Barney calls. calibrate.js checks its odds against real outcomes.

report.html is the write-up of the first run: 5,000 games at each table size from 2 to 8 players.

super.js is the Super computer: it plans 2 to 4 of its own turns ahead to make its game total as low as possible at the end of the round. tourney.js seats several personas at one table:

    node tourney.js <players> <games> <seed> <lineup>     e.g. node tourney.js 4 300 1 vD,smart

Every seat not named in the lineup is today's computer. vA to vL are the Super settings tried while tuning (see tourney.js).
