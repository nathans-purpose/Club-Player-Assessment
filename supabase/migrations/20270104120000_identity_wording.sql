-- The club's playing idea is now called "Identitet" in the app. The season
-- evaluation's default area "Spelidé och formation" follows: new teams get the
-- new wording, and existing teams are updated only where the name or question
-- is still the untouched default (a club's own rewording is kept). Ratings and
-- comments point at the area's id, so saved answers are unaffected.

update public.evaluation_areas
set name = 'Identitet och formation'
where name = 'Spelidé och formation';

update public.evaluation_areas
set question = 'Har vi en tydlig identitet som passar truppen, och förstår spelarna den?'
where question = 'Har vi en tydlig spelidé som passar truppen, och förstår spelarna den?';

create or replace function public.insert_default_evaluation_areas(p_team_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.evaluation_areas (team_id, group_name, name, question, sort_order)
  select p_team_id, d.group_name, d.name, d.question, d.ord
  from (values
    (1, 'Med boll', 'Speluppbyggnad', 'Tar vi oss förbi motståndarens första press, från målvakt och backlinje?'),
    (2, 'Med boll', 'Etablerat anfallsspel', 'Skapar vi övertag, bredd och djup när vi har bollen på deras planhalva?'),
    (3, 'Med boll', 'Chansskapande och avslut', 'Skapar vi tillräckligt många bra lägen, och sätter vi dem?'),
    (4, 'Utan boll', 'Press och återerövring', 'Pressar vi tillsammans och vinner bollen där vi vill?'),
    (5, 'Utan boll', 'Försvar i block', 'Står vi kompakt med rätt avstånd när vi försvarar lågt eller på mitten?'),
    (6, 'Utan boll', 'Försvar av straffområdet', 'Stoppar vi inlägg och avslut i och runt boxen?'),
    (7, 'Omställningar', 'Omställning till anfall', 'Utnyttjar vi lägena direkt efter bollvinst?'),
    (8, 'Omställningar', 'Omställning till försvar', 'Reagerar vi snabbt efter bollförlust och stoppar kontringar?'),
    (9, 'Fasta situationer', 'Fasta situationer anfall', 'Gör vi mål på hörnor, frisparkar och inkast?'),
    (10, 'Fasta situationer', 'Fasta situationer försvar', 'Håller vi tätt på motståndarens fasta?'),
    (11, 'Matchplan och coachning', 'Identitet och formation', 'Har vi en tydlig identitet som passar truppen, och förstår spelarna den?'),
    (12, 'Matchplan och coachning', 'Matchförberedelse', 'Anpassar vi oss till motståndaren och vet spelarna sina uppgifter?'),
    (13, 'Matchplan och coachning', 'Coachning under match', 'Fungerar byten, omställningar i taktiken och besked från sidlinjen?'),
    (14, 'Träning', 'Röd tråd i träningen', 'Finns en plan över säsongen, och bygger passen på varandra?'),
    (15, 'Träning', 'Koppling träning – match', 'Tränar vi det vi vill se i matcherna, i matchlika situationer?'),
    (16, 'Träning', 'Tempo och kvalitet', 'Är intensiteten och kraven på träning tillräckligt höga?'),
    (17, 'Träning', 'Fysisk träning', 'Håller vi fysiskt hela matchen och säsongen ut? Få skador?'),
    (18, 'Träning', 'Träningsnärvaro', 'Kommer spelarna, hela säsongen?'),
    (19, 'Laget och ledarna', 'Mentalitet', 'Hur reagerar vi när vi ligger under? Vinner vi jämna matcher?'),
    (20, 'Laget och ledarna', 'Truppens nivå och bredd', 'Räcker nivån för serien? Har vi två alternativ per position?'),
    (21, 'Laget och ledarna', 'Kommunikation med spelarna', 'Vet spelarna vad som gäller: roller, uttagningar, besked?')
  ) as d (ord, group_name, name, question);
$$;

revoke execute on function public.insert_default_evaluation_areas(uuid) from public, anon, authenticated;
