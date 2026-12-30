-- Rückmeldungen nach dem Testen und daraus gelernte Gewichte

-- Je Konto, Belag und Schlägerseite eine Rückmeldung.
create table rueckmeldungen (
  nutzer text not null references nutzer (id) on delete cascade,
  belag integer not null references belaege (id),
  seite text not null check (seite in ('v', 'r')),
  zufrieden smallint not null check (zufrieden between 0 and 10),
  urteil jsonb not null default '{}', -- je Eigenschaft -1 zu wenig, 0 passt, 1 zu viel
  antworten jsonb not null, -- Fragebogen für diese Seite: Frage und Nummer der Antwort
  vorher integer references belaege (id), -- Belag, der vorher drauf war
  vorher_name text check (char_length(vorher_name) <= 80), -- falls er nicht im Register steht
  erstellt timestamptz not null default now(),
  geaendert timestamptz not null default now(),
  primary key (nutzer, belag, seite)
);
create index rueckmeldungen_belag on rueckmeldungen (belag);

-- Jede Fassung der gelernten Gewichte bleibt stehen, die jüngste gilt.
create table gewichte (
  fassung integer generated always as identity primary key,
  faktor jsonb not null, -- je Eigenschaft ein Faktor auf die Wichtigkeit
  start jsonb not null, -- je Eigenschaft der verschobene Startwert
  rueckmeldungen integer not null, -- so viele lagen zugrunde
  bericht text not null default '',
  erstellt timestamptz not null default now()
);
