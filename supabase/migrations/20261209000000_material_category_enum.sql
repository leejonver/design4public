-- Add 'material' value to tag_type enum so categories can classify materials.
-- Must run in its own migration because Postgres forbids referencing a newly
-- added enum value in the same transaction.
alter type public.tag_type add value if not exists 'material';
