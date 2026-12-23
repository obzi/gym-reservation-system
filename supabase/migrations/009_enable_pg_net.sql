-- Rozšíření, přes které databáze volá Edge Function s e-maily.
-- Bez něj se rezervace zruší, ale e-mail neodejde.
create extension if not exists pg_net;
