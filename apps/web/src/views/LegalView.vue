<script setup lang="ts">
import {
  LEGAL_CONTACT_LABEL,
  LEGAL_CONTACT_URL,
  LEGAL_UPDATED,
  type LegalPage,
} from "../services/legal";
defineProps<{ page: LegalPage }>();
</script>
<template>
  <article class="legal-page">
    <a class="legal-back" href="/">← All games</a>
    <h1>{{ page === "privacy" ? "Privacy policy" : "Terms of use" }}</h1>
    <p class="muted small">
      Games ByAidan · Updated {{ LEGAL_UPDATED }}
    </p>

    <template v-if="page === 'privacy'">
      <section>
        <h2>Who runs the game</h2>
        <p>
          Games ByAidan is operated by Aidan, also known as ByAidan.
          Contact
          <a :href="LEGAL_CONTACT_URL">{{ LEGAL_CONTACT_LABEL }}</a> with
          privacy questions or requests about your game data.
        </p>
      </section>
      <section>
        <h2>Information used to run a room</h2>
        <p>
          One profile works across all games on this site. Guests choose a nickname. The game does not require an account or
          email address. Do not include your real name or sensitive personal
          information in nicknames or arena names.
        </p>
        <p>
          The server stores player and room identifiers, room codes, settings,
          membership and readiness, submitted arenas, turn order, moves, proof
          attempts, results and replay history. These records let people play
          across devices, reconnect and review the game.
        </p>
        <p>
          Participants in a room can see its players, arenas, game activity,
          results and replay. Share room codes and links only with people you
          want to invite.
        </p>
      </section>
      <section>
        <h2>Optional accounts</h2>
        <p>
          To remember your name, we store your nickname, unique username,
          email, acceptance of the terms and account identifiers. Everyone in
          a room, including viewers, can see your nickname and username.
          Short room codes are easy to guess. Keep personal details out of both names.
        </p>
        <p>
          Signed-in players can search by username and see your nickname and selected token icon.
          We store friend requests and friendships until removed or an account is deleted.
          Accepted friends can see your lobby and active game codes, join or watch.
        </p>
        <p>
          Email sign-up uses a password hash. Resend processes the account email
          address and message contents to deliver verification and password
          reset links. If you choose Google, we receive account
          identifiers, email and available profile details, and may store
          provider tokens. These services may process information outside
          your country under their own privacy policies.
        </p>
        <p>
          Better Auth uses an essential cookie and a server session in D1
          that can include IP address and browser information. Account sessions
          normally last seven days and can renew with use. When you join while signed in, we link your seat to your account.
          Room expiry leaves your account signed in. Signing out leaves saved
          seats accessible on this browser until you leave or the room expires. Sign out on shared devices. We retain your
          profile and per-game totals for online rounds played and won while your account exists. Contact us below for deletion.
        </p>
      </section>
      <section>
        <h2>Storage on your device</h2>
        <p>
          Essential browser storage keeps your room session and reconnect token
          so you can return to your seat. The token is stored in your browser's
          localStorage; the server stores a hash of it. Keep access to your
          browser and session private.
        </p>
        <p>
          Unsubmitted arena drafts are also saved in localStorage on that
          device. Browser drafts remain until you clear the site's browser data.
          Clearing browser data also removes your reconnect credentials and may
          prevent you from returning to an existing seat.
        </p>
        <p>
          The game has no advertising or analytics scripts and does not sell
          your personal information. Its own persistent device storage is for
          game functionality, not advertising.
        </p>
      </section>
      <section>
        <h2>Hosting and security</h2>
        <p>
          Cloudflare provides hosting, the D1 database and live WebSocket
          infrastructure. IP addresses and request metadata may be processed for
          delivery, operational logging and abuse prevention. A short-lived hash
          derived from your IP address and a time window is used to limit
          request rates.
        </p>
        <p>
          Cloudflare may process information internationally, including in the
          United States. Its infrastructure logs and backups may have retention
          periods different from the live game database. See
          <a
            href="https://www.cloudflare.com/privacypolicy/"
            rel="noopener noreferrer"
            target="_blank"
            >Cloudflare's privacy policy</a
          >
          for information about its practices.
        </p>
      </section>
      <section>
        <h2>How long information is kept</h2>
        <p>
          Rooms close after 20 minutes of inactivity before the first game
          starts and 10 minutes of inactivity thereafter. Daily cleanup
          removes expired rooms and associated game records. Short-lived
          connection tickets and rate-limit records expire sooner.
        </p>
        <p>
          Removal from the live database is not a promise of immediate deletion
          from provider logs or backups. Browser drafts remain on your device
          until you clear them.
        </p>
      </section>
      <section>
        <h2>Your choices and questions</h2>
        <p>
          You can stop playing and clear the site's browser data at any time.
          For questions, corrections or deletion requests, contact
          <a :href="LEGAL_CONTACT_URL">{{ LEGAL_CONTACT_LABEL }}</a>. Include
          the room code and relevant nickname if known; never send your session
          token. We may need enough information to identify the relevant room
          and verify your request.
        </p>
      </section>
    </template>

    <template v-else>
      <section>
        <h2>Playing the game</h2>
        <p>
          Games ByAidan is a collection of free multiplayer games operated by
          Aidan (ByAidan). By using it, you agree to these terms. There are no
          bets, payments, cash prizes or purchase obligations in the game.
        </p>
        <p>
          Use a nickname and do not submit sensitive personal information. The
          <a href="/privacy">privacy policy</a> explains what the game stores
          and shares.
        </p>
      </section>
      <section>
        <h2>Accounts and names</h2>
        <p>
          Play as a guest or create an account using an email address you control
          or your Google account. By registering you agree to these terms and
          acknowledge the privacy policy. We use Resend for verification
          and password recovery. Keep credentials and email links private
          and contact us if someone else uses your account.
        </p>
        <p>
          Choose a nickname and a unique username suitable for display to
          other players and spectators. Do not impersonate others. We may
          restrict accounts that violate these rules. Email us to request
          account deletion. Existing game records expire separately.
        </p>
        <p>
          Rooms close for everyone after 20 minutes without player activity,
          or 10 minutes once a game has started, including between games.
          Watching or reconnecting does not extend this time. Closing a
          room leaves your account signed in.
        </p>
      </section>
      <section>
        <h2>Rooms and fair play</h2>
        <p>
          Join rooms you created or were invited to. Room codes are meant for
          invited players; do not guess codes to enter other people's games or
          share a room's code without permission.
        </p>
        <p>
          Play fairly. Do not automate spam, impersonate other players, exploit
          bugs, bypass limits, disrupt the service or attempt to access someone
          else's session or private data. Do not use the game to harass people
          or submit unlawful content.
        </p>
      </section>
      <section>
        <h2>Rules and results</h2>
        <p>
          The server validates moves, deadlines, proofs, eliminations and
          results. Invalid commands are rejected. Disconnecting does not pause a
          running deadline, and losing access to your reconnect credentials may
          prevent you from returning to your seat.
        </p>
        <p>
          The game is experimental. Bugs, outages, updates or resets may
          interrupt play or make rooms and results unavailable. Results are for
          casual play; no prize or financial entitlement depends on them.
        </p>
      </section>
      <section>
        <h2>Availability and changes</h2>
        <p>
          Features and rules may change as the game develops. Access may be
          limited to address abuse or technical problems. If these terms change,
          this page will be updated with a new date.
        </p>
      </section>
      <section>
        <h2>Independent project</h2>
        <p>
          This is an independent fan project inspired by Color Link. It is not
          affiliated with, sponsored by or endorsed by Netflix or the producers
          of The Devil's Plan.
        </p>
      </section>
      <section>
        <h2>Contact</h2>
        <p>
          For questions about these terms or the service, email
          <a :href="LEGAL_CONTACT_URL">{{ LEGAL_CONTACT_LABEL }}</a>.
        </p>
      </section>
    </template>
  </article>
</template>
