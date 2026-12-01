-- 015: com o prefixo L-B1 (piloto Centur), "LB100011" poderia virar L-B1-0011 em vez de L-B10-0011.
-- A leitura passa a preferir a divisão que deixa quatro dígitos no número da pessoa.
create or replace function private.match_typed_urn(p_typed text) returns table(student_id uuid, class_id uuid)
language plpgsql stable security definer set search_path='' as $$
declare d text; k int; hits int;
begin
  d := regexp_replace(upper(coalesce(substring(upper(p_typed) from 'B(.*)$'),'')),'[^0-9]','','g');
  if length(d) < 3 then return; end if;
  for k in select x from unnest(array[1,2]) x where length(d) > x order by abs((length(d)-x)-4), x loop
    return query
      select e.student_id, e.class_id
      from public.students s join public.enrollments e on e.student_id=s.id and not e.excluded
      where s.urn ~ '^L-B[0-9]+-[0-9]+$'
        and (regexp_match(s.urn,'^L-B([0-9]+)-([0-9]+)$'))[1]::int = left(d,k)::int
        and (regexp_match(s.urn,'^L-B([0-9]+)-([0-9]+)$'))[2]::int = substr(d,k+1)::int;
    get diagnostics hits = row_count;
    if hits > 0 then return; end if;
  end loop;
end;$$;
revoke execute on function private.match_typed_urn(text) from public, anon, authenticated;
