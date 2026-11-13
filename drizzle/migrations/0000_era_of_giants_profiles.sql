CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL UNIQUE,
  coins integer NOT NULL DEFAULT 300,
  owned_dinos text[] NOT NULL DEFAULT ARRAY['psittacosaurus','velociraptor']::text[],
  growth jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_claim_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own profile" ON public.profiles
  FOR SELECT TO authenticated USING (auth.uid() = id);

-- Create profile on signup using the username from signup metadata
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uname text;
BEGIN
  uname := lower(coalesce(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)));
  INSERT INTO public.profiles (id, username) VALUES (NEW.id, uname);
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Price list (source of truth for purchases)
CREATE OR REPLACE FUNCTION public.dino_price(p_dino text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE p_dino
    WHEN 'psittacosaurus' THEN 0
    WHEN 'gallimimus' THEN 400
    WHEN 'parasaurolophus' THEN 1200
    WHEN 'edmontosaurus' THEN 1500
    WHEN 'stegosaurus' THEN 2000
    WHEN 'deinocheirus' THEN 2500
    WHEN 'triceratops' THEN 3000
    WHEN 'ankylosaurus' THEN 3000
    WHEN 'velociraptor' THEN 0
    WHEN 'deinonychus' THEN 500
    WHEN 'utahraptor' THEN 1200
    WHEN 'irritator' THEN 1300
    WHEN 'suchomimus' THEN 2000
    WHEN 'baryonyx' THEN 2000
    WHEN 'carnotaurus' THEN 2200
    WHEN 'allosaurus' THEN 3000
    WHEN 'sarcosuchus' THEN 3200
    WHEN 'deinosuchus' THEN 3500
    WHEN 'spinosaurus' THEN 5000
    ELSE NULL
  END
$$;

CREATE OR REPLACE FUNCTION public.buy_dino(p_dino text)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  price integer;
  prof public.profiles;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  price := public.dino_price(p_dino);
  IF price IS NULL THEN RAISE EXCEPTION 'unknown dinosaur'; END IF;
  SELECT * INTO prof FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF p_dino = ANY(prof.owned_dinos) THEN RETURN prof; END IF;
  IF prof.coins < price THEN RAISE EXCEPTION 'not enough coins'; END IF;
  UPDATE public.profiles
    SET coins = coins - price, owned_dinos = array_append(owned_dinos, p_dino)
    WHERE id = auth.uid()
    RETURNING * INTO prof;
  RETURN prof;
END;
$$;

-- Survival coins: 20 per minute alive, at most 90 seconds counted per claim
CREATE OR REPLACE FUNCTION public.claim_survival_coins()
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  prof public.profiles;
  secs double precision;
  earned integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  SELECT * INTO prof FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  secs := least(90, extract(epoch FROM (now() - prof.last_claim_at)));
  earned := floor(secs * 20 / 60);
  UPDATE public.profiles
    SET coins = coins + earned, last_claim_at = now()
    WHERE id = auth.uid()
    RETURNING * INTO prof;
  RETURN prof;
END;
$$;

-- Starts the survival clock without paying (called when a life begins)
CREATE OR REPLACE FUNCTION public.start_survival()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.profiles SET last_claim_at = now() WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.save_growth(p_dino text, p_growth double precision)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  UPDATE public.profiles
    SET growth = jsonb_set(growth, ARRAY[p_dino], to_jsonb(greatest(0, least(1, p_growth))))
    WHERE id = auth.uid() AND p_dino = ANY(owned_dinos);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.buy_dino(text) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.claim_survival_coins() FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.start_survival() FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.save_growth(text, double precision) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.buy_dino(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_survival_coins() TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_survival() TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_growth(text, double precision) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated, public;