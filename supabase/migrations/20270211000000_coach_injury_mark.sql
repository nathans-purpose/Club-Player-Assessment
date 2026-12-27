-- "Skada" on Hem (TJ, 2026-12-27): those who record absences (admins,
-- coaching staff, the sporting director) may also mark a player injured,
-- without any detail. It is stored as the status Ej spelbar ('unavailable'),
-- set_by_coach = true, so every other member sees exactly what they see when
-- the medical staff set it: a red name and no reason. No cause, no expected
-- return: those stay with the medical staff (player_injuries,
-- expected_back), who can take the status over; then it is locked for coaches.

drop policy player_availability_coach_insert on public.player_availability;
drop policy player_availability_coach_update on public.player_availability;

create policy player_availability_coach_insert on public.player_availability for insert to authenticated
  with check (
    coalesce(public.can_write_absence(public.player_club_id(player_id)), false)
    and set_by_coach and expected_back is null
  );

create policy player_availability_coach_update on public.player_availability for update to authenticated
  using (coalesce(public.can_write_absence(public.player_club_id(player_id)), false) and set_by_coach)
  with check (
    coalesce(public.can_write_absence(public.player_club_id(player_id)), false)
    and set_by_coach and expected_back is null
  );
