alter table public.atlas_questionnaire_submissions
  alter column character_id drop not null,
  add column new_character boolean not null default false;

alter policy questionnaire_submit on public.atlas_questionnaire_submissions with check (
  actor_id=(select auth.uid()) and status='pending' and reviewer_id is null and reviewed_at is null and review_note=''
  and edited_text is null and edit_revision=0 and edited_by is null and edited_at is null
  and ((new_character and character_id is null) or (not new_character and exists (
    select 1 from public.character_owners co join public.atlas_character_catalog c on c.id=co.character_id and c.active
    where co.user_id=(select auth.uid()) and co.character_id=atlas_questionnaire_submissions.character_id)))
);

update storage.buckets set allowed_mime_types=array[
  'application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','text/plain',
  'image/webp','image/jpeg','image/png'
] where id='atlas-questionnaires';

create policy questionnaire_published_portrait on storage.objects for select to anon,authenticated using (
  bucket_id='atlas-questionnaires' and exists (
    select 1 from public.atlas_questionnaire_publications p where p.content->>'photoPath'=storage.objects.name
  )
);

create or replace function private.atlas_validate_questionnaire() returns trigger
language plpgsql security invoker set search_path='' as $$
declare allowed text[]:=array['fullName','faculty','faceclaim'];
begin
  if new.new_character then
    allowed:=allowed||array['originalName','nicknames','age','birthDate','placeOfBirth','course','department',
      'specialization','team','position','level','atlasNickname','socialNickname','kind','photoPath'];
    if coalesce(new.content->>'kind','') not in ('student_sport','student_academic','staff','trainer','outside','lyceum') then
      raise exception 'Выберите категорию персонажа';
    end if;
    if not exists(select 1 from storage.objects where bucket_id='atlas-questionnaires'
      and name=new.content->>'photoPath' and split_part(name,'/',1)=auth.uid()::text
      and metadata->>'mimetype' in ('image/webp','image/jpeg','image/png')) then
      raise exception 'Прикрепите свою фотографию персонажа';
    end if;
  end if;
  if exists(select 1 from jsonb_each(new.content) x where not (x.key=any(allowed)) or jsonb_typeof(x.value)<>'string') then
    raise exception 'Неверный формат шапки анкеты';
  end if;
  if btrim(coalesce(new.content->>'fullName',''))='' or btrim(coalesce(new.content->>'faculty',''))=''
    or btrim(coalesce(new.content->>'faceclaim',''))='' then raise exception 'Укажите имя, факультет и внешность'; end if;
  if not exists(select 1 from storage.objects where bucket_id='atlas-questionnaires' and name=new.file_path
    and split_part(name,'/',1)=auth.uid()::text and metadata->>'mimetype' in
    ('application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','text/plain')) then
    raise exception 'Прикрепите свой файл анкеты в формате PDF, DOCX или TXT';
  end if;
  new.created_at:=clock_timestamp();
  return new;
end $$;

create or replace function private.atlas_decide_questionnaire(p_id uuid,p_decision text,p_note text,p_text text,p_revision integer) returns void
language plpgsql security definer set search_path='' as $$
declare entry public.atlas_questionnaire_submissions; note text; final_text text;
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid() and role='superadmin') then raise exception 'Только суперадмин может проверять анкеты'; end if;
 if p_decision is null or p_decision not in ('approved','rejected') then raise exception 'Неверное решение'; end if;
 select * into entry from public.atlas_questionnaire_submissions where id=p_id for update;
 if not found or entry.status<>'pending' then raise exception 'Заявка уже рассмотрена или не найдена'; end if;
 if p_revision is not null and p_revision<>entry.edit_revision then raise exception 'Другой суперадмин уже изменил текст. Откройте заявку заново'; end if;
 note:=btrim(coalesce(p_note,''));final_text:=coalesce(p_text,entry.edited_text);
 if p_decision='rejected' and note='' then raise exception 'Перечислите необходимые исправления'; end if;
 if p_decision='approved' then
   if entry.new_character and entry.character_id is null then
     entry.character_id:='q-'||entry.id::text;
     insert into public.atlas_character_catalog(id,name,active)
       values(entry.character_id,entry.content->>'fullName',true);
     lock table public.character_owners in share row exclusive mode;
     insert into public.character_owners(user_id,character_id,display_order)
       select entry.actor_id,entry.character_id,coalesce(max(display_order),0)+1
       from public.character_owners where user_id=entry.actor_id;
   end if;
   perform 1 from public.character_owners where user_id=entry.actor_id and character_id=entry.character_id for update;
   if not found then raise exception 'Персонаж больше не принадлежит автору заявки'; end if;
   if not exists(select 1 from public.atlas_character_catalog where id=entry.character_id and active) then raise exception 'Персонаж неактивен'; end if;
   if note='' then note:='Анкета принята. Персонаж «'||coalesce(entry.content->>'fullName',entry.character_id)||'» успешно зарегистрирован в системе АТЛАС. Добро пожаловать в Кастельмару!'; end if;
   insert into public.atlas_questionnaire_publications(character_id,submission_id,content,file_path,file_name,document_text)
   values(entry.character_id,entry.id,entry.content,entry.file_path,entry.file_name,final_text)
   on conflict(character_id) do update set submission_id=excluded.submission_id,
   content=atlas_questionnaire_publications.content||excluded.content,file_path=excluded.file_path,file_name=excluded.file_name,
   document_text=excluded.document_text,published_at=clock_timestamp();
 end if;
 update public.atlas_questionnaire_submissions set character_id=entry.character_id,status=p_decision,review_note=note,reviewer_id=auth.uid(),reviewed_at=clock_timestamp(),
 edited_text=final_text,edit_revision=edit_revision+case when p_text is null then 0 else 1 end,
 edited_by=case when p_text is null then edited_by else auth.uid() end,
 edited_at=case when p_text is null then edited_at else clock_timestamp() end where id=p_id;
end $$;
