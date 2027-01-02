CREATE EXTENSION IF NOT EXISTS citext;
--> statement-breakpoint
DO $$
BEGIN
  ALTER TABLE "users" ALTER COLUMN "email" SET DATA TYPE citext USING "email"::citext;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'В users есть повторяющиеся email без учёта регистра'
    USING ERRCODE = '23505', HINT = 'Устраните дубликаты вручную и повторите миграцию.';
END
$$;
