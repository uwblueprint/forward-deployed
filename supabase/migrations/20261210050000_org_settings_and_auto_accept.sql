-- Values the organization sets (S10) and auto-accepting applications (S11).
--
-- Onboarding shows several things the designers' notes say the organization
-- supplies: the "Contact Us" address, the "Estimated review time" ("a pre-set
-- number given by the organization"), the left panel's tagline and its one
-- photo (which the app shows desaturated). Each is a typed column rather than
-- a key in settings, so the generated types name it and the database checks
-- it. Admins edit them, like the name and the default rejection message: the
-- organizations update policy is admin-only, so a column grant is all they
-- need. Every member reads them.
--
-- Auto-accept is the designs' "Case 2: Auto-accepted": submitting lands on
-- "You're in!". With organizations.auto_accept_applications on, the database
-- approves a new application in the same transaction it is inserted, through
-- the same update a staff decision makes, so volunteers.status follows and
-- the audit log records it. reviewed_by stays null; the audit row has no actor
-- and reason 'auto_accept'.
-- Rule chosen where the designs are silent: only a volunteer's first
-- application is accepted automatically. Someone staff have turned down
-- (rejected, or approval revoked) waits for review when they reapply, so
-- turning auto-accept on never undoes a decision.

-------------------------------------------------------------------------------
-- Organization-set values
-------------------------------------------------------------------------------

alter table public.organizations
  add column contact_email text,
  add column estimated_review_time text, -- shown as typed, e.g. "3-10 days"
  add column onboarding_tagline text,
  add column onboarding_image_path text,
  add column auto_accept_applications boolean not null default false,
  add constraint organizations_contact_email_format
    check (contact_email ~ '^[^@\s]+@[^@\s]+$' and char_length(contact_email) <= 320),
  add constraint organizations_estimated_review_time_length check (char_length(estimated_review_time) <= 50),
  add constraint organizations_onboarding_tagline_length check (char_length(onboarding_tagline) <= 300),
  -- The photo is a file directly inside the organization's own folder.
  add constraint organizations_onboarding_image_path_own_folder
    check (onboarding_image_path is null or onboarding_image_path ~ ('^' || id::text || '/[^/]{1,100}$'));

grant update (contact_email, estimated_review_time, onboarding_tagline, onboarding_image_path, auto_accept_applications)
  on table public.organizations to authenticated;

-- Shown on onboarding before anyone is approved, so the bucket is public to
-- read, like event covers. Path: org-assets/{organization_id}/{filename}.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('org-assets', 'org-assets', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

-- Admins add and remove files in their organization's folder. No update
-- policy, so a file can't be overwritten in place. Removing a file reads it
-- first, so members get a read policy too (the bucket is public anyway).
create policy "org assets: members read own org"
  on storage.objects for select to authenticated
  using (bucket_id = 'org-assets' and (storage.foldername(name))[1] = (select private.current_org_id())::text);

create policy "org assets: admins upload in own org"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'org-assets'
    and (select private.is_admin())
    and (storage.foldername(name))[1] = (select private.current_org_id())::text
  );

create policy "org assets: admins remove in own org"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'org-assets'
    and (select private.is_admin())
    and (storage.foldername(name))[1] = (select private.current_org_id())::text
  );

-------------------------------------------------------------------------------
-- Auto-accept
-------------------------------------------------------------------------------

-- Why an audit row happened, when the actor alone doesn't say. Null for
-- everything recorded so far.
alter table public.audit_log
  add column reason text,
  add constraint audit_log_reason_check check (reason in ('auto_accept'));

-- Same as before, except that an application decision made by auto-accept
-- has no actor and reason 'auto_accept'. auto_accept_application below sets
-- app.automatic_decision for the length of its update.
create or replace function private.record_audit() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  automatic boolean := current_setting('app.automatic_decision', true) = 'on';
begin
  if tg_table_name = 'applications' then
    insert into public.audit_log (organization_id, actor_id, action, entity_id, old_value, new_value, reason)
    select organization_id, case when automatic then null else actor end, 'application_status', new.id,
      old.status::text, new.status::text, case when automatic then 'auto_accept' end
    from public.volunteers where id = new.volunteer_id and organization_id is not null;
  elsif tg_table_name = 'events' then
    if tg_op = 'DELETE' then
      insert into public.audit_log (organization_id, actor_id, action, entity_id, old_value, new_value)
      values (old.organization_id, actor, 'event_status', old.id, old.status::text, null);
    else
      insert into public.audit_log (organization_id, actor_id, action, entity_id, old_value, new_value)
      values (new.organization_id, actor, 'event_status', new.id, case when tg_op = 'UPDATE' then old.status::text end, new.status::text);
    end if;
  elsif tg_table_name = 'invitations' then
    -- Issued: null to the invited role. Then the role to 'revoked' or 'redeemed'.
    insert into public.audit_log (organization_id, actor_id, action, entity_id, old_value, new_value)
    values (new.organization_id, actor, 'invitation', new.id,
      case when tg_op = 'UPDATE' then new.role::text end,
      case when tg_op = 'INSERT' then new.role::text when new.redeemed_at is not null then 'redeemed' else 'revoked' end);
  elsif tg_op = 'UPDATE' and old.organization_id = new.organization_id then
    insert into public.audit_log (organization_id, actor_id, action, entity_id, old_value, new_value)
    values (new.organization_id, actor, 'role', new.user_id, old.role::text, new.role::text);
  else
    -- A membership ending (deleted, or moved to another organization) ...
    if tg_op <> 'INSERT' then
      insert into public.audit_log (organization_id, actor_id, action, entity_id, old_value, new_value)
      values (old.organization_id, actor, 'role', old.user_id, old.role::text, null);
    end if;
    -- ... and one starting (created, or moved in).
    if tg_op <> 'DELETE' then
      insert into public.audit_log (organization_id, actor_id, action, entity_id, old_value, new_value)
      values (new.organization_id, actor, 'role', new.user_id, null, new.role::text);
    end if;
  end if;
  return null;
end;
$$;

-- Definer, so the update runs as a trusted role: the applicant is the
-- caller, and review_application refuses anyone reviewing their own
-- application. The update itself is the one decide_application makes, so
-- review_application clears the message, sync_volunteer_status approves the
-- volunteer and record_audit logs it.
create function private.auto_accept_application() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.volunteers v join public.organizations o on o.id = v.organization_id
    where v.id = new.volunteer_id and o.auto_accept_applications
  ) then
    return null;
  end if;
  -- Only a first application: any earlier one was decided by staff.
  if exists (select 1 from public.applications where volunteer_id = new.volunteer_id and id <> new.id) then
    return null;
  end if;
  perform set_config('app.automatic_decision', 'on', true);
  update public.applications set status = 'approved', reviewed_at = now() where id = new.id;
  perform set_config('app.automatic_decision', '', true);
  return null;
end;
$$;

create trigger auto_accept_application
  after insert on public.applications
  for each row when (new.status = 'pending')
  execute function private.auto_accept_application();

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
