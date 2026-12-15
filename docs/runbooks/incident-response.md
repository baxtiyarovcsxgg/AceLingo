# Runbook: security incidents and personal-data breaches

Architecture section 9 (Uzbekistan data rules) and task 1.24. Use this for anything that may
have exposed, changed or destroyed personal data: a leaked key, a policy or function gap, a
lost device with access, a compromised account of a team member, or a provider's incident.

**Clock.** The 24-hour deadline below runs from the moment anyone on the team becomes aware
of a possible breach, not from when it is confirmed. Write that time down first.

## 0. Roles

- **Incident lead:** the platform owner, unless they hand it over in writing. Decides,
  notifies, and keeps the log.
- **Responder:** whoever has the access needed for containment (Supabase, Vercel, GitHub).

One person may hold both roles.

## 1. Open the incident log (minute 0)

Create a private document named `incident-YYYY-MM-DD-<short-name>` and record, as you go:

- when the team became aware, and how;
- what is known and what is suspected;
- every action, with time and who did it;
- every notification, with time, recipient and content.

Keep it for at least 3 years. It must contain no copies of the leaked personal data.

## 2. Contain (first hour)

Do what applies, in this order:

| Suspected cause                      | Action                                                                                                                 |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Supabase secret key leaked           | Supabase dashboard → Settings → API Keys: create a new secret key, then delete the leaked one                          |
| Database password leaked             | Supabase dashboard → Settings → Database: reset the password                                                           |
| Team member account compromised      | Remove them from Supabase, Vercel and GitHub organizations; rotate anything they could read                            |
| A user account taken over            | Authentication → Users: sign the user out of all sessions; reset their MFA after identity checks (see account support) |
| Data exposed by a policy or bug      | Turn on maintenance mode (`MAINTENANCE_MODE=on` in Vercel, then redeploy), fix, test with pgTAP, deploy, turn it off   |
| Provider incident (Supabase, Vercel) | Follow the provider's status page; ask the provider in writing which of our data was affected                          |

The publishable key is public by design; it does not need rotation on its own.

## 3. Assess (within 12 hours)

Answer in the log:

1. Which data: which tables or files, which fields, how many people, which countries.
2. Whether children (under 18) are among them.
3. Whether the data left the system (read by someone not allowed) or was changed or deleted.
4. Whether it happened during a cross-border transfer (all our data is processed in Germany,
   section 9, so assume yes for any leak at Supabase or Vercel).
5. Start and end time, and whether it is still going on.

Useful sources: Supabase logs (API, Auth, Postgres), `public.audit_logs`, Vercel logs,
Sentry, GitHub audit log.

## 4. Notify the authority (Uzbekistan)

As reported by Bond Stone Law (architecture section 9; to be confirmed by the legal opinion
required before launch), a leak of personal data during cross-border transfer must be
reported to the authorized body:

- **within 24 hours** of becoming aware: the fact of the leak, what is known, first measures;
- **within 72 hours**: the causes and the remedies.

The legal opinion must name the authorized body and its channel; until then, do not guess:
ask the lawyer on day 1 of any incident. Send in writing, keep proof of
delivery, and copy both messages into the log. When unsure whether the rule applies,
notify: a notice that turns out to be unnecessary costs nothing.

## 5. Notify affected people

Without undue delay once the affected accounts are known, tell each affected person by email
(and in the app once in-app notices exist): what happened, which of their data, what we have
done, and what they should do (for example, change their password). For a school's students,
also tell the school's organization admin. Plain language, in the person's interface language.

## 6. Recover and review (within 2 weeks)

- Fix the root cause, with a test that fails before the fix (pgTAP for database rules).
- Write an ADR if the fix changes a design decision.
- Add a short post-incident review to the log: timeline, cause, what worked, what to change.

## Contacts

Keep the current list (provider support links, the lawyer, the authority's channel) in the
team password manager, next to the purge list, not in this repository.
