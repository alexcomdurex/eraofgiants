CREATE OR REPLACE FUNCTION public.dino_price(p_dino text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE p_dino
    WHEN 'psittacosaurus' THEN 0
    WHEN 'gallimimus' THEN 400
    WHEN 'plateosaurus' THEN 900
    WHEN 'parasaurolophus' THEN 1200
    WHEN 'euskelosaurus' THEN 1400
    WHEN 'edmontosaurus' THEN 1500
    WHEN 'stegosaurus' THEN 2000
    WHEN 'styracosaurus' THEN 2200
    WHEN 'deinocheirus' THEN 2500
    WHEN 'triceratops' THEN 3000
    WHEN 'ankylosaurus' THEN 3000
    WHEN 'therizinosaurus' THEN 3500
    WHEN 'brachiosaurus' THEN 6000
    WHEN 'patagotitan' THEN 8000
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
    WHEN 'pteranodon' THEN 1800
    WHEN 'quetzalcoatlus' THEN 4000
    ELSE NULL
  END
$$;