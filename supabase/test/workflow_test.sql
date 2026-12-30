-- Security & workflow tests. Run after stub.sql + migrations. Every block must print PASS.
\set ON_ERROR_STOP 1
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a','admin@test.local','{"full_name":"Admin"}'),
 ('00000000-0000-0000-0000-00000000000e','editor@test.local','{"full_name":"Editor"}'),
 ('00000000-0000-0000-0000-00000000000b','chief@test.local','{"full_name":"Bureau Chief"}'),
 ('00000000-0000-0000-0000-000000000001','rep1@test.local','{"full_name":"Reporter One"}'),
 ('00000000-0000-0000-0000-000000000002','rep2@test.local','{"full_name":"Reporter Two"}'),
 ('00000000-0000-0000-0000-000000000009','reader@test.local','{}');
-- bootstrap (as postgres, like the SQL editor)
update profiles set role='super_admin' where email='admin@test.local';

create or replace function pg_temp.as_user(p uuid, aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p::text,''), false);
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'aal', aal)::text, false);
end $$;

-- T1: admin promotes staff; editor scoped to Hindi
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a'); set role authenticated;
update profiles set role='news_editor', languages='{hi}' where email='editor@test.local';
update profiles set role='district_bureau_chief' where email='chief@test.local';
update profiles set role='reporter' where email in ('rep1@test.local','rep2@test.local');
reset role; select 'T1 PASS roles: '||string_agg(role,',' order by email) from profiles;

-- T2: reporter cannot self-promote
select pg_temp.as_user('00000000-0000-0000-0000-000000000001'); set role authenticated;
do $$ begin update profiles set role='super_admin' where id=auth.uid(); raise exception 'T2 FAIL';
exception when others then if sqlerrm like 'T2 FAIL%' then raise; end if; raise notice 'T2 PASS: %', sqlerrm; end $$;

-- T3: reader cannot create articles
select pg_temp.as_user('00000000-0000-0000-0000-000000000009');
do $$ begin insert into articles(language_code,slug,headline,body) values('hi','x','Reader article','b'); raise exception 'T3 FAIL';
exception when others then if sqlerrm like 'T3 FAIL%' then raise; end if; raise notice 'T3 PASS: %', sqlerrm; end $$;

-- T4: reporter drafts, cannot publish directly
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
insert into articles(id,language_code,slug,headline,body) values
 ('10000000-0000-0000-0000-000000000001','hi','test-story','Test headline for workflow','Body text');
do $$ begin perform change_article_status('10000000-0000-0000-0000-000000000001','published'); raise exception 'T4 FAIL';
exception when others then if sqlerrm like 'T4 FAIL%' then raise; end if; raise notice 'T4 PASS: %', sqlerrm; end $$;
select (change_article_status('10000000-0000-0000-0000-000000000001','submitted','Ready for review')).status as t4b_status;

-- T5: other reporter can neither see nor edit it
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
select case when count(*)=0 then 'T5 PASS invisible' else 'T5 FAIL' end from articles where id='10000000-0000-0000-0000-000000000001';

-- T6: anon cannot see unpublished; cannot insert tips directly
reset role; select pg_temp.as_user(null); set role anon;
select case when count(*)=0 then 'T6 PASS anon sees nothing' else 'T6 FAIL' end from live_articles;
do $$ begin insert into news_tips(title,details) values('hello tip','x'); raise exception 'T6b FAIL';
exception when others then if sqlerrm like 'T6b FAIL%' then raise; end if; raise notice 'T6b PASS: %', sqlerrm; end $$;

-- T7: bureau chief can approve but not publish
reset role; select pg_temp.as_user('00000000-0000-0000-0000-00000000000b'); set role authenticated;
select (change_article_status('10000000-0000-0000-0000-000000000001','approved','Facts checked')).status as t7_approved;
do $$ begin perform change_article_status('10000000-0000-0000-0000-000000000001','published'); raise exception 'T7 FAIL';
exception when others then if sqlerrm like 'T7 FAIL%' then raise; end if; raise notice 'T7 PASS: %', sqlerrm; end $$;

-- T8: reporter can no longer edit an approved article
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
update articles set headline='Sneaky change after approval' where id='10000000-0000-0000-0000-000000000001';
reset role; select case when headline='Test headline for workflow' then 'T8 PASS locked' else 'T8 FAIL' end from articles where id='10000000-0000-0000-0000-000000000001';

-- T9: Hindi editor edits + publishes; version + review logged
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e'); set role authenticated;
update articles set headline='Edited headline by editor' where id='10000000-0000-0000-0000-000000000001';
select (change_article_status('10000000-0000-0000-0000-000000000001','published','Go')).status as t9_status;
reset role;
select 'T9 PASS versions='||(select count(*) from article_versions)||' reviews='||(select count(*) from editorial_reviews)
       ||' notes='||(select string_agg(coalesce(note,'-'),'|' order by created_at) from editorial_reviews);

-- T10: Hindi editor cannot act on English
select pg_temp.as_user('00000000-0000-0000-0000-000000000001'); set role authenticated;
insert into articles(id,language_code,slug,headline,body,status) values
 ('10000000-0000-0000-0000-000000000002','en','english-story','English story headline','Body','submitted');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
select case when count(*)=0 then 'T10 PASS language scope' else 'T10 FAIL' end from articles where id='10000000-0000-0000-0000-000000000002';

-- T11: anon sees live article, records views, searches, submits & tracks a tip
reset role; select pg_temp.as_user(null); set role anon;
select 'T11 live='||count(*) from live_articles;
select record_view('10000000-0000-0000-0000-000000000001'); select record_view('10000000-0000-0000-0000-000000000001');
select record_view('10000000-0000-0000-0000-000000000002'); -- not live: ignored
select 'T11 views='||view_count from live_articles;
select 'T11 search hits='||count(*) from search_articles('Edited','hi');
select 'T11 fuzzy hits='||count(*) from search_articles('Editd headlin',null);
select submit_news_tip('Road broken in Bettiah','The main road near the station has been broken for three weeks.',null,null,true,'hi',null,'Bettiah') as tip_ref \gset
select 'T11 tip status='||status from get_tip_status(:'tip_ref');
do $$ begin perform record_view('10000000-0000-0000-0000-000000000001'); update article_stats set view_count=999999; raise exception 'T11b FAIL';
exception when others then if sqlerrm like 'T11b FAIL%' then raise; end if; raise notice 'T11b PASS: %', sqlerrm; end $$;
select case when count(*)=0 then 'T11c PASS anon cannot read tips' else 'T11c FAIL' end from news_tips;

-- T12: scheduled article goes live only after its time
reset role; select pg_temp.as_user('00000000-0000-0000-0000-00000000000a'); set role authenticated;
insert into articles(id,language_code,slug,headline,body) values ('10000000-0000-0000-0000-000000000003','hi','sched','Scheduled story here','Body');
select (change_article_status('10000000-0000-0000-0000-000000000003','scheduled',null, now() + interval '1 hour')).status as t12;
reset role; set role anon;
select case when count(*)=0 then 'T12 PASS not live yet' else 'T12 FAIL' end from live_articles where id='10000000-0000-0000-0000-000000000003';
reset role; set session_replication_role = replica; update articles set scheduled_for = now() - interval '1 minute' where id='10000000-0000-0000-0000-000000000003'; set session_replication_role = origin;
-- editing a scheduled story after it went live must still work
update articles set summary='Typo fix after going live' where id='10000000-0000-0000-0000-000000000003';
set role anon;
select case when count(*)=1 then 'T12b PASS live after time' else 'T12b FAIL' end from live_articles where id='10000000-0000-0000-0000-000000000003';

-- T13: admin cannot demote themself; audit has rows
reset role; select pg_temp.as_user('00000000-0000-0000-0000-00000000000a'); set role authenticated;
do $$ begin update profiles set role='reader' where id=auth.uid(); raise exception 'T13 FAIL';
exception when others then if sqlerrm like 'T13 FAIL%' then raise; end if; raise notice 'T13 PASS: %', sqlerrm; end $$;
select 'T13 audit rows='||count(*) from audit_logs;
reset role;

-- T14: bureau chief (no publish rights) cannot edit a live story
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b'); set role authenticated;
do $$ begin update articles set headline='Chief edits live story' where id='10000000-0000-0000-0000-000000000001'; raise exception 'T14 FAIL';
exception when others then if sqlerrm like 'T14 FAIL%' then raise; end if; raise notice 'T14 PASS: %', sqlerrm; end $$;
reset role;

-- T15: privileged role without MFA (aal1) has no permissions
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'aal1'); set role authenticated;
select case when public.has_permission('users.manage') then 'T15 FAIL' else 'T15 PASS admin needs MFA' end;
do $$ begin update profiles set role='reporter' where email='rep2@test.local'; if found then raise exception 'T15b FAIL'; end if; raise notice 'T15b PASS: no rows changed without MFA';
exception when others then if sqlerrm like 'T15b FAIL%' then raise; end if; raise notice 'T15b PASS: %', sqlerrm; end $$;
reset role;

-- T16: reporter (non-privileged) works at aal1; cannot edit the permission matrix
select pg_temp.as_user('00000000-0000-0000-0000-000000000001', 'aal1'); set role authenticated;
select case when public.has_permission('articles.create') then 'T16 PASS reporter can create at aal1' else 'T16 FAIL' end;
do $$ begin insert into role_permissions(role_code, permission_code) values ('reporter','articles.publish'); raise exception 'T16b FAIL';
exception when others then if sqlerrm like 'T16b FAIL%' then raise; end if; raise notice 'T16b PASS: %', sqlerrm; end $$;
reset role;

-- T17: Super Admin grants publish to reporters via the matrix -> reporter can publish; super_admin rows are fixed
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a'); set role authenticated;
insert into role_permissions(role_code, permission_code) values ('reporter','articles.publish');
do $$ begin delete from role_permissions where role_code='super_admin' and permission_code='roles.manage'; raise exception 'T17b FAIL';
exception when others then if sqlerrm like 'T17b FAIL%' then raise; end if; raise notice 'T17b PASS: %', sqlerrm; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-000000000001', 'aal1');
insert into articles(id,language_code,slug,headline,body) values ('10000000-0000-0000-0000-000000000009','hi','matrix-test','Matrix driven publish','Body');
select 'T17 PASS status='||(change_article_status('10000000-0000-0000-0000-000000000009','published')).status;
reset role; select pg_temp.as_user('00000000-0000-0000-0000-00000000000a'); set role authenticated;
delete from role_permissions where role_code='reporter' and permission_code='articles.publish';
select 'T17c audit permission rows='||count(*) from audit_logs where action like 'permission.%';
reset role;

-- T18: fact checker can read all but cannot approve
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a'); set role authenticated;
update profiles set role='fact_checker' where email='rep2@test.local';
select pg_temp.as_user('00000000-0000-0000-0000-000000000002', 'aal1');
select 'T18 visible drafts='||count(*) from articles where status <> 'published';
do $$ begin perform change_article_status('10000000-0000-0000-0000-000000000002','approved'); raise exception 'T18b FAIL';
exception when others then if sqlerrm like 'T18b FAIL%' then raise; end if; raise notice 'T18b PASS: %', sqlerrm; end $$;
reset role;

-- ===== Phase 2 =====
-- T19: homepage sections and verticals readable by the public, not writable
select pg_temp.as_user(null); set role anon;
select 'T19 sections='||count(*)||' verticals='||(select count(*) from verticals) from homepage_sections;
do $$ begin insert into homepage_sections(section_type) values ('latest'); raise exception 'T19b FAIL';
exception when others then if sqlerrm like 'T19b FAIL%' then raise; end if; raise notice 'T19b PASS: %', sqlerrm; end $$;
reset role;

-- T20: reporter cannot set Editor's Pick; publisher can
select pg_temp.as_user('00000000-0000-0000-0000-000000000001', 'aal1'); set role authenticated;
insert into articles(id,language_code,slug,headline,body,is_editors_pick) values ('10000000-0000-0000-0000-000000000020','hi','pick-test','Pick test headline','Body',true);
reset role; select case when is_editors_pick then 'T20 FAIL' else 'T20 PASS reporter pick ignored' end from articles where id='10000000-0000-0000-0000-000000000020';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e'); set role authenticated;
update articles set is_editors_pick = true where id='10000000-0000-0000-0000-000000000001';
reset role; select case when is_editors_pick then 'T20b PASS editor pick saved' else 'T20b FAIL' end from articles where id='10000000-0000-0000-0000-000000000001';

-- T21: renaming a published story leaves a redirect
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e'); set role authenticated;
update articles set slug='renamed-story' where id='10000000-0000-0000-0000-000000000001';
reset role; select pg_temp.as_user(null); set role anon;
select 'T21 PASS redirect -> '||to_path from resolve_redirect('/hi/news/test-story');
reset role;

-- T22: newsletter: subscribe twice is fine; public cannot read the list
select pg_temp.as_user(null); set role anon;
select subscribe_newsletter('Reader@Example.com','hi'), subscribe_newsletter('reader@example.com','hi');
do $$ begin perform subscribe_newsletter('not-an-email'); raise exception 'T22b FAIL';
exception when others then if sqlerrm like 'T22b FAIL%' then raise; end if; raise notice 'T22b PASS: %', sqlerrm; end $$;
do $$ declare n int; begin select count(*) into n from newsletter_subscribers; if n > 0 then raise exception 'T22 FAIL'; end if; raise notice 'T22 PASS: list hidden from public';
exception when others then if sqlerrm like 'T22 FAIL%' then raise; end if; raise notice 'T22 PASS: %', sqlerrm; end $$;
reset role; select 'T22c subscribers='||count(*) from newsletter_subscribers;

-- T23: author card exposes no email; location tree; trending; filtered search
select pg_temp.as_user(null); set role anon;
select 'T23 PASS author='||name||' slug='||slug from author_card(p_id => '00000000-0000-0000-0000-00000000000a');
select case when (select count(*) from location_descendants((select id from geographic_locations where slug='bihar' and level='state'))) = 39 then 'T23b PASS bihar tree=39' else 'T23b FAIL' end;
select 'T23c PASS filtered search rows='||count(*) from search_articles_filtered('', 'hi', null, null, current_date - 1, current_date);
reset role;
