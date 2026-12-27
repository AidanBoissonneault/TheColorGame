<script setup lang="ts">
defineProps<{ solo?: boolean }>();
</script>
<template>
  <section class="menu-rules" aria-label="Game rules">
    <h2>How to play</h2>
    <ol v-if="solo">
      <li>Choose a rival. Echo adapts to your recent moves and starts fresh each match.</li>
      <li>Pick a board and the bot chooses who starts. Skip to play on the bot’s preset and choose the opening player yourself.</li>
      <li>Open with one piece. Then place two different colors per turn. Tap to cycle colors or clear a draft piece. Hold for a new color.</li>
      <li>Leave room for each pair to connect through at least six cells including both ends. Move across shared edges. Paths cannot overlap.</li>
      <li>Think the bot left an impossible board? Challenge it. If challenged, add missing partners and draw every path before the proof timer expires.</li>
      <li>A valid proof wins for the defender. Otherwise the challenger wins. Refreshing ends your local game.</li>
    </ol>
    <ol v-else>
      <li>
        Create a room for 2–8 players and share the code. The host starts when
        everyone is in.
      </li>
      <li>
        Each player submits a board or skips. One submitted board is chosen at
        random; if everyone skips, a full board is generated. A chosen player
        picks who goes first.
      </li>
      <li>
        The first player places one piece. After that, place two different
        colors on empty spaces each turn. Each color has two pieces in total.
        Tap to cycle colors or clear a draft piece. Hold for a new color. Running out of time eliminates you.
      </li>
      <li>
        Matching pieces must be connectable across shared edges in a path
        of at least six spaces, including both ends. Paths cannot cross, share
        spaces, or pass through another color’s piece.
      </li>
      <li>
        On your turn, you can challenge the previous move before placing nodes. They have the proof time limit to add missing
        partners and prove a path for every color.
      </li>
      <li>
        A successful proof eliminates the challenger; a failed proof eliminates
        the defender. If more than one player remains, the next player
        after the challenger must remove four nodes (all if fewer remain),
        then place two nodes on the same clock. Last player standing wins.
      </li>
    </ol>
  </section>
</template>
