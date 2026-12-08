# Role model

Decided in FOR-21 and FOR-58. Describes what `supabase/migrations/` enforces.

## Roles and organizations

Each user has at most one membership (`public.memberships`): an organization
and a role, `admin`, `manager`, or `volunteer`. Nobody picks their own role or
organization at signup.

| Role | Can do, inside their own organization only |
| --- | --- |
| Admin | Everything a manager can, plus change roles, invite people, read the audit log, write internal notes on applications, edit other members' names, and edit organization settings and custom questions |
| Manager | Review applications, edit volunteer profiles, manage events, registrations, and attendance |
| Volunteer | Their own profile, applications, and registrations; browse published events |

Everyone can edit their own name; only admins can edit someone else's (FOR-65).

Memberships are read-only through the API. Admins change other users' roles with:

```ts
await supabase.rpc("set_user_role", { target_user_id: userId, new_role: "manager" })
```

Pages and route handlers check roles with `requireRole` and
`requireRoleForRoute` from `src/features/auth`, which treat a user with no
membership as a volunteer. To read the membership directly on the server, after
`supabase.auth.getUser()` (`null` means they haven't joined an organization yet):

```ts
const { data: membership } = await supabase
  .from("memberships")
  .select("organization_id, role")
  .eq("user_id", user.id)
  .maybeSingle()
```

Roles live in a table, not JWT claims or `app_metadata`, so a change applies on
the next request instead of after a token refresh. Route guards are UX only; the
database enforces access.

Volunteer profiles belong to an organization too, so a person's applications,
notes, and registrations stay with the organization they were made in. Someone
can fill in their profile before joining; it joins the organization with them,
as pending. They can't apply or register until then. A profile that already has
applications or registrations never moves to another organization.

One organization per user is enforced by the `memberships_one_org_per_user`
constraint. Allowing several means dropping it and replacing every
`current_org_id()` check, in the helpers and the policies, with a check against
the row's organization.

## Joining an organization

Each deployment runs in single-organization mode (FOR-90): it has exactly one
organization, and everyone who signs up joins it as a volunteer, with nobody
picking an organization or typing a code. `private.default_organization_id()`
finds it. If a project somehow has more than one organization, signups fail
with an error instead of guessing.

Invitations bring in staff. Admins invite an email address with a role:

```ts
const { data } = await supabase.rpc("create_invitation", { invitee_email, invitee_role: "manager" })
// data[0].token goes in the invite link. It's returned once; only its hash is stored.
```

The invitee signs up or signs in with that address, confirms it, and redeems the token:

```ts
const { data: organizationId } = await supabase.rpc("redeem_invitation", { invitation_token })
```

If they signed up first, redeeming raises their role to the invited one; it
never lowers a role. To change the role of someone already in the organization,
use `set_user_role` instead of an invitation.

Invitations expire after 7 days and work once. Inviting the same address again
replaces the open invitation. Admins list their organization's invitations
from `invitations` and cancel one with `revoke_invitation`. An invitation also
stops working if the admin who issued it is demoted or removed. Redeeming
fails, with its own fixed message for each case, when the invitation is
unknown, used, revoked, or expired, is for another address, the address isn't
confirmed, or the user belongs to another organization. The messages differ so
the person can tell what to do next; the token is 256 random bits, so only
someone already holding the link learns anything from them. Retrying after a success returns the same
organization.

The confirmed-address check only means something while email confirmation is
on in the hosted project (Authentication settings). Keep it on. Local dev has
it off, so local signups are confirmed automatically.

## Setting up a new project

1. Create the organization before anyone signs up:

   ```bash
   npm run db:bootstrap-admin -- --org "Org name"
   ```

   Anyone who signed up before this joins it as a volunteer.
2. Have the first admin sign up and confirm their email.
3. Make them the admin. Nobody can promote themselves and only admins can
   promote others, so this one is server-side:

   ```bash
   npm run db:bootstrap-admin -- --email person@example.com
   ```

The script uses the secret key in `.env.local` and is safe to re-run. The seed
sets up its demo organization the same way.

## Types

`src/lib/supabase/database.types.ts` is generated from the local database.
After adding a migration, rebuild the database from the migrations, then
regenerate and commit the file. CI fails if it's out of date.

```bash
npx supabase db reset
npm run db:types
```

The clients in `src/lib/supabase/` pass `Database`, so queries and RPCs are
typed. `src/lib/adapters/types.ts` adds the user with their membership, the
volunteer and event columns the API lets you write, and the volunteer and
event repository contracts.

## Applications and volunteer status

A volunteer submits an application (`public.applications`). Staff approve or
reject it with one call, never on their own application:

```ts
await supabase.rpc("decide_application", {
  target_application_id: applicationId,
  decision: "rejected", // or "approved"
  message: "Shown to the applicant", // optional
  note: "Admin-only internal note", // optional, admins only; replaces any earlier note
  expected_status: "pending", // optional; the status the reviewer saw
})
```

Server code can call `approveOrRejectApplication` from `src/features/crm/api/`,
which wraps this and returns typed errors.

A decision only applies if the application still has the status the reviewer
saw, pending by default, so nobody overturns a decision they haven't seen. To
change a decision, for example to fix a mistake, pass the current status as
`expected_status`. Only the volunteer's latest application can be decided, and
nothing goes back to pending.

| Code | Meaning |
| --- | --- |
| 42501 | Not staff in that organization, or their own application |
| P0002 | No such application in the caller's organization |
| 55000 | The volunteer has applied again since |
| 22023 | Already decided, or no longer in the expected status |

The database records who decided and when, and the decision and note are saved
together. Status can't be written directly. `volunteers.status` always mirrors
the latest application.

| Status | Volunteer can |
| --- | --- |
| No profile | Create a profile and apply |
| `pending` | Edit their profile, browse published events |
| `approved` | Also register for open events |
| `rejected` | Same as pending, and reapply |

A rejected volunteer applies again from their status screen, which reopens
the onboarding form with their profile filled in. That is a new application;
the earlier one keeps its answers, message and resume, and staff see it under
"Other applications". Only one application can be open at a time.

Each application has its own resume: a PDF of up to 5 MB in the private
`resumes` bucket, in the volunteer's own folder. Once an application names a
file, the volunteer can't replace or delete it. Staff of the organization open
it from the application or the volunteer's profile, through a link that is
checked and re-issued on every click.

The applicant sees `applicant_message` as soon as it's saved. A rejection with
a blank message gets the organization's `default_rejection_message`, which
admins set. Approval clears the message. To fix a rejection's message without
deciding again, staff call `supabase.rpc("edit_applicant_message", {
target_application_id, message })`, or `editApplicantMessage` from server code.

Answers to an organization's custom questions are covered in "Custom questions
and settings" below.

Admin-only notes go in `application_notes`. That's a separate table because a
column grant can't hide a column from applicants: admins and applicants are
the same database role. Nobody reads or writes notes on their own application.

An application is immutable once submitted: no RLS policy ever lets a
volunteer `UPDATE` their own application (not even a column grant exists for
`responses` on that table beyond the initial insert), and this is deliberate
- a volunteer who wants to change their answers rejects nothing and edits
nothing; they wait to be rejected and submit a new application instead. In
progress answers, before submission, live separately in
`application_drafts` - one per volunteer, owner-only (not even staff can read
a draft, since nobody reviews unsubmitted work), replaced wholesale on every
save.

## Custom questions and settings

Admins define questions in `custom_fields`, for applications or event
registrations: `text`, `textarea`, `number`, `date`, `select`, `multiselect`, or
`checkbox`, each optionally required. Select and multiselect questions need
options; the other types have none.

Questions are shown in `position` order, then by id. To reorder one kind of
question, admins call `supabase.rpc("reorder_custom_fields", {
target_entity_type, ordered_ids })` with every question of that kind in the new
order. It moves all of them or none: 22023 if the ids aren't exactly the current
questions (someone added or removed one), 42501 for anyone but an admin. Server
code can call `reorderCustomFields` from `src/features/settings`.

Answers go in `applications.responses` and `registrations.custom_responses`,
an object keyed by question id. The database applies the same rules as
`validateCustomFieldAnswers` in `src/lib/customFieldAnswers.ts`: every required
question has an answer, every answer matches its question's type (a select
answer is one of its options, a date is `YYYY-MM-DD`), and answers to questions
the organization didn't ask are dropped. Text that is empty or only spaces
and line breaks counts as no answer. A bad answer fails with
`<question> is required` or `<question> has an invalid value` (code 22023).

Each row also keeps `questions`, a snapshot of the questions as they were
asked. Edits to answers are checked against that snapshot, so renaming,
changing, or deleting a question later never changes or drops an old answer.

Each organization types its own event categories and skill options into
`organizations.settings` as `event_categories` and `skills`: lists of free text,
not fixed choices. Sherry decides the starting lists. `default_rejection_message`
holds a placeholder until she approves the wording.

## Events and registrations

- An event is open while it's published, hasn't started, and is before its
  `registration_deadline`, if it has one.
- Capacity is checked after access rules, with the event row locked, so two
  people can't both take the last spot. It applies to staff and server-side
  writes too; raise the capacity to add more. A full event fails with
  `This event is full` (code 23514).
- "Full" and "closed" are derived, not stored. Read spots taken with
  `from("events").select("*, registration_count")`. It counts only events the
  caller can see and doesn't reveal who registered.
- Volunteers can cancel until attendance is recorded or the event is completed.
  They still see events they registered for after those are cancelled or
  completed. Drafts are staff-only.
- An event with any registrations, cancelled ones included, can't be deleted;
  cancel it instead, which keeps attendance history. Staff can delete a
  registration until attendance is recorded or the event is completed.
- Event status moves only one way: a draft can be published or cancelled; a
  published event can go back to draft, be cancelled, or be completed.
  Cancelled and completed are final. Publishing needs the event not to have
  started, completing needs it to have started, and going back to draft needs
  that nobody has ever signed up (a cancelled signup counts). A new event
  starts as a draft, or as published if it hasn't started yet. The database
  enforces this, the same rules as `EVENT_TRANSITIONS` in
  `src/features/events/utils/eventState.ts`, and refuses anything else with
  code 55000. The app checks first so it can say why.
- Staff can cancel or restore a volunteer's signup for them; volunteers often
  ask a coordinator to drop them. Those changes go in the audit log.
- Attendance is recorded only for someone still registered, and only once the
  event has started (code 55000 otherwise). It can be corrected but not
  cleared, and a signup with attendance can't be cancelled afterwards, so a
  cancelled signup never has attendance.
- Hours aren't stored. Derive them from `ends_at - starts_at` for registrations
  that are still registered and marked attended.

## Audit log

`audit_log` records application decisions, role changes (joining and leaving
included), invitations issued, revoked, and redeemed, event status changes
(creation and deletion included), and signups cancelled or restored by someone
other than the volunteer, with who made each one and when. A null actor means a server-side change. Admins read
their organization's history. Nobody can change, delete, or truncate entries
through the API or with the secret key, and a trigger refuses it for the
database owner too, even in replica mode. Deleting a user or organization
leaves its history in place.

## Signup

A trigger creates the `public.users` row on signup, with the name from signup
metadata, and makes them a volunteer in the organization. It works without an
email (e.g. phone signups). It never reads role or organization from signup
data. A user who signed up before the organization existed sees only their own
rows until it's created.

## Locked fields

- `users.email` mirrors `auth.users`; change it with `supabase.auth.updateUser({ email })`.
- Memberships are created at signup and change only through `set_user_role`, invitations, and server-side scripts.
- `volunteers.organization_id` comes from the owner's membership, or is filled in when they join, and never changes after that.
- `volunteers.status` changes only through applications.
- `applications.status` and `applicant_message` change only through `decide_application` and `edit_applicant_message`.
- Only the volunteer records their consent; the database sets the time.
- Only staff record attendance.
- The database sets `applications.reviewed_by`, `reviewed_at`, and
  `application_notes.updated_by`, and the `questions` snapshot on applications
  and registrations.
- Ids, `user_id`, `event_id`, `volunteer_id`, and event `organization_id` never change after insert.

Tests: `supabase/tests/database/`.

## Known gaps

- Sherry still has to approve the rejection wording and provide the event
  category and skill lists; the seed uses placeholders.
- No `registration_count` column yet. Add a trigger-maintained one if counting gets slow.
- No screens for invitations or the audit log yet.
