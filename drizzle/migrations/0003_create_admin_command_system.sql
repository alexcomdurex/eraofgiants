CREATE TABLE public.admin_commands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL,
  target_user_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('kick', 'mute', 'clear', 'growth', 'coins', 'notice')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.admin_commands TO authenticated;
GRANT ALL ON public.admin_commands TO service_role;

ALTER TABLE public.admin_commands ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Players read commands sent to them"
ON public.admin_commands
FOR SELECT
TO authenticated
USING (auth.uid() = target_user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Only admins issue commands as themselves"
ON public.admin_commands
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = actor_id AND public.has_role(auth.uid(), 'admin'));

CREATE INDEX admin_commands_target_created_idx
ON public.admin_commands (target_user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.admin_command_doorbell()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM realtime.send(
    jsonb_build_object('id', NEW.id),
    'admin_command',
    'eog:admin:' || NEW.target_user_id::text,
    true
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER admin_command_doorbell_trigger
AFTER INSERT ON public.admin_commands
FOR EACH ROW
EXECUTE FUNCTION public.admin_command_doorbell();

CREATE POLICY "Players receive only their own admin commands"
ON realtime.messages
FOR SELECT
TO authenticated
USING (realtime.topic() = 'eog:admin:' || auth.uid()::text);

CREATE OR REPLACE FUNCTION public.admin_grant_coins(p_target uuid, p_amount integer)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  result public.profiles;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Somente um ADM pode dar moedas.';
  END IF;
  IF p_amount < 1 OR p_amount > 100000 THEN
    RAISE EXCEPTION 'A quantidade deve ficar entre 1 e 100000 moedas.';
  END IF;
  UPDATE public.profiles
  SET coins = coins + p_amount
  WHERE id = p_target
  RETURNING * INTO result;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Jogador não encontrado.';
  END IF;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_grant_coins(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_grant_coins(uuid, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_growth(p_target uuid, p_dino text, p_growth double precision)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Somente um ADM pode alterar o crescimento.';
  END IF;
  IF p_growth < 0 OR p_growth > 1 OR p_growth = 'NaN'::double precision THEN
    RAISE EXCEPTION 'O crescimento deve ficar entre 0 e 1.';
  END IF;
  IF length(p_dino) < 1 OR length(p_dino) > 60 THEN
    RAISE EXCEPTION 'Dinossauro inválido.';
  END IF;
  UPDATE public.profiles
  SET growth = jsonb_set(COALESCE(growth, '{}'::jsonb), ARRAY[p_dino], to_jsonb(p_growth), true)
  WHERE id = p_target;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Jogador não encontrado.';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_growth(uuid, text, double precision) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_set_growth(uuid, text, double precision) TO authenticated;