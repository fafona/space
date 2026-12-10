-- Synthetic-only PostgreSQL fixture. `snapshot_fixture` is not served by PostgREST.
create role snapshot_backup_reader nologin;
create role snapshot_backup_gateway login password 'faolla-synthetic-postgrest-only';
grant snapshot_backup_reader to snapshot_backup_gateway;
grant usage on schema public to snapshot_backup_reader;

create table public.pages (
  id bigint generated always as identity primary key,
  merchant_id bigint,
  slug text not null,
  updated_at timestamptz not null,
  blocks jsonb not null
);
grant select on public.pages to snapshot_backup_reader;

create schema snapshot_fixture;
create function snapshot_fixture.populate(scenario text) returns void language plpgsql as $$
declare
  primary_slug constant text := '__platform_admin_data_backup__';
  secondary_slug constant text := '__platform_admin_data_backup_backup__';
  entry jsonb := '{
    "id":"synthetic-backup-1", "at":"2026-07-27T06:00:00.000Z", "source":"auto",
    "operator":"synthetic-operator", "scheduleDateKey":null, "summary":"synthetic-rehearsal",
    "userManageCounts":{"siteCount":1,"userCount":0,"roleCount":0,"merchantAccountCount":1,"merchantSnapshotCount":0,"merchantConfigBackupCount":0},
    "supportCounts":{"threadCount":0,"messageCount":0},
    "snapshot":{
      "platformState":{"tenants":[],"sites":[{"id":"synthetic-site"}],"planTemplates":[],"industryCategories":[],"roles":[],"users":[],"pageAssets":[],"publishRecords":[],"approvals":[],"alerts":[],"audits":[]},
      "merchantSnapshot":null,"merchantConfigArchive":{"audits":[],"backups":[]},
      "supportInbox":{"threads":[]},"merchantAccounts":[{"merchantId":"99000001"}]
    }
  }';
  fixture_blocks jsonb;
begin
  if scenario not in ('match','content','metadata','duplicate_id','duplicate_destination','missing_json_member','json_null_second_block','over_limit') then
    raise exception 'unsupported_fixture_scenario';
  end if;
  fixture_blocks := jsonb_build_array(jsonb_build_object('type','common','props',jsonb_build_object(
    'isPlatformAdminDataBackup',true,'version',1,'payload',jsonb_build_object('backups',jsonb_build_array(entry)))));
  truncate public.pages restart identity;
  insert into public.pages (merchant_id,slug,updated_at,blocks) values
    (null,primary_slug,'2026-07-27 07:00:00+00',fixture_blocks), (null,secondary_slug,'2026-07-27 07:00:00+00',fixture_blocks),
    (99000001,primary_slug,'2026-07-27 07:00:00+00','[]'), (null,'unrelated-global','2026-07-27 07:00:00+00','[]');

  case scenario
    when 'match' then null;
    when 'content' then
      update public.pages set blocks = jsonb_set(public.pages.blocks,'{0,props,payload,backups,0,snapshot,merchantAccounts,0,merchantId}','"99000002"') where slug=secondary_slug;
    when 'metadata' then
      update public.pages set blocks = jsonb_set(public.pages.blocks,'{0,props,payload,backups,0,source}','"manual"') where slug=secondary_slug;
    when 'duplicate_id' then
      update public.pages set blocks = jsonb_set(public.pages.blocks,'{0,props,payload,backups}',jsonb_build_array(entry,entry)) where slug=secondary_slug;
    when 'duplicate_destination' then
      insert into public.pages (slug,updated_at,blocks) values (secondary_slug,'2026-07-27 07:00:00+00',fixture_blocks);
    when 'missing_json_member' then
      update public.pages set blocks = public.pages.blocks #- '{0,props,payload,backups,0,snapshot,merchantSnapshot}' where slug=secondary_slug;
    when 'json_null_second_block' then
      update public.pages set blocks = public.pages.blocks || '[null]'::jsonb where slug=secondary_slug;
    when 'over_limit' then
      update public.pages set blocks = jsonb_set(public.pages.blocks,'{0,props,payload,backups}',
        (select jsonb_agg(jsonb_set(entry,'{id}',to_jsonb('synthetic-backup-' || n)) order by n) from generate_series(1,9) n)) where slug=secondary_slug;
  end case;
end;
$$;
