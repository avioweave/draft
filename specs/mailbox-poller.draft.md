# mailbox-poller.draft.md

## Intent
A mailbox object that periodically checks for new mail, and cooperates with the host
when the host signals it's under load by polling much less often than usual.

## Behaviors
1. On a normal tick, the mailbox checks whether there is new mail waiting for it, by
   asking the same-sim mail service/object whether anything new has arrived since the
   last check.
2. The mailbox polls at whatever interval the host's own time-dilation model currently
   gives it under normal conditions — it does not try to run faster or slower than that
   on its own.
3. The mailbox opts in to the host's cooperative low-power signal: while that signal is
   active, it widens its own poll interval by a multiplier of 8 on top of whatever the
   time-dilation-adjusted interval already is.
4. The moment the low-power signal clears, the mailbox goes back to polling at whatever
   interval time-dilation alone gives it — the widening is only in effect while the
   signal is actively being sent, never stays "stuck" wide afterward.
5. A script that never opted into low-power mode would not be affected by any of this;
   this mailbox deliberately does opt in, because checking for mail only slightly less
   often during a host overload is an easy, harmless thing to cooperate on.

## Features needed
- Needs to talk to another object in the same sim (the mail service) to find out if new
  mail has arrived — this is the whole point of the script, so it's required.
- Does not need to reach another sim, talk client-to-client with no server involved,
  make outbound HTTP requests, or write to physics — none of that is part of checking a
  mailbox.
- Optionally benefits from remembering, across restarts, what the last-checked mail item
  was (so it doesn't re-report mail it already saw right after a restart) — but the
  mailbox still works correctly without that, just by treating everything found on its
  first post-restart check as "new," so this is optional, not required.
- This is a low-power-cooperative script: it declares the host's opt-in low-power signal
  handling with a poll-interval multiplier of 8 while the signal is active.

## Acceptance criteria
- The compiled script declares `object-messaging-same-sim` as a `required` feature and
  declares no other feature id as required.
- `persistent-storage` is either absent or declared `optional`, never `required`.
- The compiled script declares a top-level low-power opt-in with `pollMultiplier: 8`.
- Given a time-dilation-adjusted interval of 100ms and the low-power signal active, the
  mailbox's effective poll interval is 800ms (100 * 8).
- Given the same 100ms interval and the low-power signal inactive, the effective poll
  interval stays 100ms, unaffected.
- A mailbox object that had NOT opted into low-power mode would see no interval change
  at all under the same active signal — the opt-in is what makes the difference, not the
  signal alone.
