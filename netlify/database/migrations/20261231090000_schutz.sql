-- Schutz der Registrierung. Der Schlüssel entsteht zufällig in der Datenbank und verlässt sie nur in Form von Prüfsummen.
create table schluessel (
  einzig boolean primary key default true check (einzig),
  wert text not null
);
insert into schluessel (wert) values (gen_random_uuid()::text || gen_random_uuid()::text);

-- Eintrittskarten, die schon benutzt sind. Jede gilt nur einmal.
create table karten (
  id uuid primary key,
  benutzt timestamptz not null default now()
);
