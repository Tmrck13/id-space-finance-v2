DO $$
BEGIN
  CREATE TYPE public.app_role AS ENUM ('user', 'merchant', 'admin');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;
