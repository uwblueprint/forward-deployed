-- Two more states for a signup: waiting for staff, and turned down. In their
-- own migration because a new enum value can't be used in the transaction
-- that adds it.
alter type public.registration_status add value 'pending';
alter type public.registration_status add value 'rejected';
