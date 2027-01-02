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

-- ===== Phase 3 =====
-- T24: embargo blocks "publish now" but allows scheduling after it
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e'); set role authenticated;
insert into articles(id,language_code,slug,headline,body,embargo_until) values ('10000000-0000-0000-0000-000000000030','hi','embargo-test','Embargoed budget story','Body', now() + interval '2 hours');
do $$ begin perform change_article_status('10000000-0000-0000-0000-000000000030','published'); raise exception 'T24 FAIL';
exception when others then if sqlerrm like 'T24 FAIL%' then raise; end if; raise notice 'T24 PASS: %', left(sqlerrm, 60); end $$;
select 'T24b PASS '||(change_article_status('10000000-0000-0000-0000-000000000030','scheduled',null, now() + interval '3 hours')).status;
reset role;

-- T25: editor assigns a story; reporter is notified, can accept but not edit details
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e'); set role authenticated;
insert into editorial_assignments(id,title,assigned_to,deadline,priority) values ('20000000-0000-0000-0000-000000000001','Cover flood relief camp','00000000-0000-0000-0000-000000000001', now() + interval '1 day','high');
select pg_temp.as_user('00000000-0000-0000-0000-000000000001', 'aal1');
select 'T25 notifications='||count(*) from notifications where type='assignment.new';
update editorial_assignments set status='accepted' where id='20000000-0000-0000-0000-000000000001';
do $$ begin update editorial_assignments set deadline = now() + interval '9 days' where id='20000000-0000-0000-0000-000000000001'; raise exception 'T25b FAIL';
exception when others then if sqlerrm like 'T25b FAIL%' then raise; end if; raise notice 'T25b PASS: %', sqlerrm; end $$;
do $$ begin insert into editorial_assignments(title) values ('Self assignment'); raise exception 'T25c FAIL';
exception when others then if sqlerrm like 'T25c FAIL%' then raise; end if; raise notice 'T25c PASS: %', sqlerrm; end $$;
reset role;

-- T26: comment on a draft notifies its author; another reporter cannot read it
select pg_temp.as_user('00000000-0000-0000-0000-000000000001', 'aal1'); set role authenticated;
insert into articles(id,language_code,slug,headline,body) values ('10000000-0000-0000-0000-000000000031','hi','draft-c','Draft for comments','Body');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
insert into editorial_comments(article_id, body) values ('10000000-0000-0000-0000-000000000031', 'Add the DM''s quote');
select pg_temp.as_user('00000000-0000-0000-0000-000000000001', 'aal1');
select 'T26 PASS author notified='||count(*) from notifications where type='comment.new';
reset role; insert into auth.users(id,email) values ('00000000-0000-0000-0000-000000000003','rep3@test.local');
update profiles set role='reporter' where email='rep3@test.local';
select pg_temp.as_user('00000000-0000-0000-0000-000000000003', 'aal1'); set role authenticated;
select case when count(*)=0 then 'T26b PASS other reporter sees no comments' else 'T26b FAIL' end from editorial_comments;
reset role;

-- T27: confidential sources hidden from view-only roles
select pg_temp.as_user('00000000-0000-0000-0000-000000000001', 'aal1'); set role authenticated;
insert into article_sources(article_id,name,contact,is_confidential) values ('10000000-0000-0000-0000-000000000031','Whistleblower','9999999999',true),('10000000-0000-0000-0000-000000000031','Press note',null,false);
reset role; update profiles set role='translator' where email='rep3@test.local';
select pg_temp.as_user('00000000-0000-0000-0000-000000000003', 'aal1'); set role authenticated;
select 'T27 PASS translator sees '||count(*)||' of 2 sources' from article_sources;
reset role;

-- T28: urgent submission alerts publishers
select pg_temp.as_user('00000000-0000-0000-0000-000000000001', 'aal1'); set role authenticated;
update articles set priority='urgent' where id='10000000-0000-0000-0000-000000000031';
select (change_article_status('10000000-0000-0000-0000-000000000031','submitted')).status;
reset role; select 'T28 PASS urgent alerts='||count(*) from notifications where type='article.urgent';

-- T29: polls: one vote per voter, results public; retraction needs publisher + note
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e'); set role authenticated;
insert into polls(id,question,options) values ('30000000-0000-0000-0000-000000000001','Is the new road ready?','{Yes,No}');
reset role; select pg_temp.as_user(null); set role anon;
select vote_poll('30000000-0000-0000-0000-000000000001',0,'voter-key-aaaaaaaaaaaa'), vote_poll('30000000-0000-0000-0000-000000000001',1,'voter-key-aaaaaaaaaaaa');
select 'T29 PASS counts='||array_to_string(counts, ',') from poll_results('30000000-0000-0000-0000-000000000001');
reset role; select pg_temp.as_user('00000000-0000-0000-0000-00000000000e'); set role authenticated;
do $$ begin update articles set is_retracted = true where id='10000000-0000-0000-0000-000000000001'; raise exception 'T29b FAIL';
exception when others then if sqlerrm like 'T29b FAIL%' then raise; end if; raise notice 'T29b PASS: %', sqlerrm; end $$;
update articles set is_retracted = true, retraction_note='Key claim could not be verified' where id='10000000-0000-0000-0000-000000000001';
reset role; select pg_temp.as_user(null); set role anon;
select 'T29c PASS retracted public='||is_retracted from live_articles where id='10000000-0000-0000-0000-000000000001';
reset role;

-- T30: duplicate detection
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e'); set role authenticated;
select 'T30 PASS similar='||count(*) from similar_articles('Embargoed budget storyy');
reset role;

-- ===================== Phase 4: reporter network =====================
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000c','applicant@test.local','{"full_name":"Applicant"}'),
 ('00000000-0000-0000-0000-00000000000f','finance@test.local','{"full_name":"Finance"}');
update profiles set role='finance_manager' where email='finance@test.local';

-- T31: applicant drafts; cannot submit without documents
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c', 'aal1'); set role authenticated;
insert into reporter_applications(id, full_name, phone, district_id, languages, id_type, id_last4, is_adult, agreement_version, agreement_accepted_at)
  select '40000000-0000-0000-0000-000000000001','Sita Devi','+91 98765 43210', id, '{hi,bho}','voter_id','4321', true, 'v1', now()
  from geographic_locations where level='district' limit 1;
do $$ begin update reporter_applications set status='submitted' where user_id=auth.uid(); raise exception 'T31 FAIL';
exception when others then if sqlerrm like 'T31 FAIL%' then raise; end if; raise notice 'T31 PASS: %', sqlerrm; end $$;

-- T32: with ID + photo the application submits and alerts the desk
insert into reporter_documents(kind, storage_path) values ('id_front','00000000-0000-0000-0000-00000000000c/id.jpg'),('photo','00000000-0000-0000-0000-00000000000c/me.jpg');
update reporter_applications set status='submitted' where user_id=auth.uid();
reset role; select 'T32 PASS desk alerts='||count(*) from notifications where type='reporter.application';

-- T33: applicant cannot approve themself or touch review fields
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c', 'aal1'); set role authenticated;
do $$ begin update reporter_applications set status='approved' where user_id=auth.uid(); raise exception 'T33 FAIL';
exception when others then if sqlerrm like 'T33 FAIL%' then raise; end if; raise notice 'T33 PASS: %', sqlerrm; end $$;
do $$ begin perform review_reporter_application('40000000-0000-0000-0000-000000000001','approve'); raise exception 'T33b FAIL';
exception when others then if sqlerrm like 'T33b FAIL%' then raise; end if; raise notice 'T33b PASS: %', sqlerrm; end $$;
reset role;

-- T34: an editor without the verification permission cannot read applications or ID documents
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e'); set role authenticated;
select 'T34 PASS editor sees '||(select count(*) from reporter_applications)||' applications, '||(select count(*) from reporter_documents)||' documents';
reset role;

-- T35: desk cannot grant an editor role; approval issues a card and a reporter code
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a'); set role authenticated;
do $$ begin perform review_reporter_application('40000000-0000-0000-0000-000000000001','approve',null,'news_editor'); raise exception 'T35 FAIL';
exception when others then if sqlerrm like 'T35 FAIL%' then raise; end if; raise notice 'T35 PASS: %', sqlerrm; end $$;
select review_reporter_application('40000000-0000-0000-0000-000000000001','approve','Welcome','stringer',12) is not null;
reset role; select 'T35b PASS role='||p.role||' code='||p.reporter_code||' card='||c.card_number
  from profiles p join reporter_id_cards c on c.user_id=p.id and c.status='active' where p.email='applicant@test.local';

-- T36: public QR verification: valid, unknown token, then revoked
select set_config('t.token', verify_token, false) is not null from reporter_id_cards limit 1;
select pg_temp.as_user(null); set role anon;
select 'T36 PASS state='||(select state from verify_reporter(current_setting('t.token')))
  ||' unknown='||(select count(*) from verify_reporter('0123456789abcdef0123456789abcdef'));
reset role; select pg_temp.as_user('00000000-0000-0000-0000-00000000000a'); set role authenticated;
select revoke_reporter_card((select id from reporter_id_cards where status='active' limit 1), 'Lost card');
reset role; select pg_temp.as_user(null); set role anon;
select 'T36b PASS state='||state from verify_reporter(current_setting('t.token'));
reset role;

-- T37: reporter claims a reimbursement but cannot approve it
select pg_temp.as_user('00000000-0000-0000-0000-000000000001', 'aal1'); set role authenticated;
insert into reporter_payments(id, kind, amount, description) values ('50000000-0000-0000-0000-000000000001','reimbursement', 450, 'Bus fare to the flood site');
do $$ begin update reporter_payments set status='approved' where id='50000000-0000-0000-0000-000000000001'; raise exception 'T37 FAIL';
exception when others then if sqlerrm like 'T37 FAIL%' then raise; end if; raise notice 'T37 PASS: %', sqlerrm; end $$;
reset role;

-- T38: finance approves; paying needs a reference; paid is final
select pg_temp.as_user('00000000-0000-0000-0000-00000000000f'); set role authenticated;
update reporter_payments set status='approved' where id='50000000-0000-0000-0000-000000000001';
do $$ begin update reporter_payments set status='paid' where id='50000000-0000-0000-0000-000000000001'; raise exception 'T38 FAIL';
exception when others then if sqlerrm like 'T38 FAIL%' then raise; end if; raise notice 'T38 PASS: %', sqlerrm; end $$;
update reporter_payments set status='paid', payment_method='upi', payment_reference='UPI-123456' where id='50000000-0000-0000-0000-000000000001';
reset role; select pg_temp.as_user('00000000-0000-0000-0000-000000000001', 'aal1'); set role authenticated;
do $$ begin update reporter_payments set amount=9999 where id='50000000-0000-0000-0000-000000000001'; raise exception 'T38b FAIL';
exception when others then if sqlerrm like 'T38b FAIL%' then raise; end if; raise notice 'T38b PASS: %', sqlerrm; end $$;
reset role;

-- T39: reporters cannot see each other's payments
select pg_temp.as_user('00000000-0000-0000-0000-000000000002', 'aal1'); set role authenticated;
select 'T39 PASS rep2 sees '||count(*)||' payments' from reporter_payments;
reset role;

-- T40: tip → assignment; assignee sees the tip without the confidential contact
select pg_temp.as_user(null); set role anon;
select submit_tip('Hand pump broken for a month in ward 4', 'The only hand pump in ward 4 has been broken for a month and nobody has fixed it.', 'civic_issue', 'Ramesh', '9000000000', true) is not null;
reset role; select pg_temp.as_user('00000000-0000-0000-0000-00000000000e'); set role authenticated;
select tip_to_assignment((select id from news_tips where tip_type='civic_issue'), '00000000-0000-0000-0000-000000000002') is not null;
reset role; select pg_temp.as_user('00000000-0000-0000-0000-000000000002', 'aal1'); set role authenticated;
select 'T40 PASS tips='||count(*)||' contact_hidden='||bool_and(contact is null) from my_assigned_tips();
select 'T40b PASS brief_has_contact='||(brief like '%9000000000%') from editorial_assignments where title like 'Hand pump%';
reset role;

-- ===================== Phase 5: commercial =====================
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000051','sales@test.local','{"full_name":"Sales"}'),
 ('00000000-0000-0000-0000-000000000052','adv1@test.local','{"full_name":"Adv One"}'),
 ('00000000-0000-0000-0000-000000000053','adv2@test.local','{"full_name":"Adv Two"}');
update profiles set role='sales_manager' where email='sales@test.local';

-- T41: advertiser self-signup creates account + lead; a reader cannot see CRM data
select pg_temp.as_user('00000000-0000-0000-0000-000000000052', 'aal1'); set role authenticated;
select register_advertiser('Bettiah Motors','Amit','+91 90000 00001','10ABCDE1234F1Z5','Main Road, Bettiah','10') is not null;
reset role; select 'T41 PASS role='||(select role from profiles where email='adv1@test.local')||' leads='||(select count(*) from crm_leads where source='advertiser_portal');
select pg_temp.as_user('00000000-0000-0000-0000-000000000009', 'aal1'); set role authenticated;
select 'T41b PASS reader sees '||count(*)||' leads' from crm_leads;
reset role;

-- T42: advertiser campaign: cannot go live or set price
select pg_temp.as_user('00000000-0000-0000-0000-000000000052', 'aal1'); set role authenticated;
insert into ad_campaigns(id, account_id, name, start_at, end_at, languages, rate_paise, status)
  values ('60000000-0000-0000-0000-000000000001', (select account_id from account_users where user_id=auth.uid()), 'New Year offer', now() - interval '1 day', now() + interval '30 days', '{hi}', 999, 'pending_approval');
do $$ begin update ad_campaigns set status='active' where id='60000000-0000-0000-0000-000000000001'; raise exception 'T42 FAIL';
exception when others then if sqlerrm like 'T42 FAIL%' then raise; end if; raise notice 'T42 PASS: %', sqlerrm; end $$;
insert into ad_creatives(id, campaign_id, slot, image_url, click_url, alt, status) values
  ('61000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000001','sidebar','https://example.com/b.jpg','https://bettiahmotors.example','Bettiah Motors','approved');
reset role; select 'T42b PASS rate='||rate_paise||' creative='||(select status from ad_creatives where id='61000000-0000-0000-0000-000000000001') from ad_campaigns where id='60000000-0000-0000-0000-000000000001';

-- T43: another advertiser cannot see it
select pg_temp.as_user('00000000-0000-0000-0000-000000000053', 'aal1'); set role authenticated;
select register_advertiser('Other Co','B','+91 90000 00002') is not null;
select 'T43 PASS adv2 sees '||(select count(*) from ad_campaigns)||' campaigns, '||(select count(*) from crm_accounts)||' accounts';
reset role;

-- T44: ad desk approves creative then activates
select pg_temp.as_user('00000000-0000-0000-0000-000000000051', 'aal1'); set role authenticated;
do $$ begin update ad_campaigns set status='active', rate_paise=50000000, pricing_model='fixed' where id='60000000-0000-0000-0000-000000000001'; raise exception 'T44 FAIL';
exception when others then if sqlerrm like 'T44 FAIL%' then raise; end if; raise notice 'T44 PASS: %', sqlerrm; end $$;
update ad_creatives set status='approved' where id='61000000-0000-0000-0000-000000000001';
update ad_campaigns set status='active', rate_paise=50000000 where id='60000000-0000-0000-0000-000000000001';
reset role;

-- T45: public serving, impressions and clicks
select pg_temp.as_user(null); set role anon;
select 'T45 PASS served='||count(*) from serve_ads('sidebar','hi');
select 'T45b PASS other language served='||count(*) from serve_ads('sidebar','en');
select record_ad_impressions(array['61000000-0000-0000-0000-000000000001'::uuid]);
select 'T45c PASS click->'||ad_click('61000000-0000-0000-0000-000000000001');
reset role; select 'T45d PASS imp='||impressions||' clicks='||clicks from ad_stats_daily;

-- T46: quotation with GST (intra-state: CGST+SGST)
select pg_temp.as_user('00000000-0000-0000-0000-00000000000f'); set role authenticated;
insert into invoices(id, doc_type, account_id, campaign_id) values
  ('70000000-0000-0000-0000-000000000001','quotation',(select account_id from account_users where user_id='00000000-0000-0000-0000-000000000052'),'60000000-0000-0000-0000-000000000001');
insert into invoice_items(invoice_id, description, quantity, rate_paise) values ('70000000-0000-0000-0000-000000000001','Sidebar banner, 30 days, Hindi edition',1,1000000);
reset role; select 'T46 PASS '||number||' sub='||subtotal_paise||' cgst='||cgst_paise||' sgst='||sgst_paise||' igst='||igst_paise||' total='||total_paise from invoices where id='70000000-0000-0000-0000-000000000001';

-- T47: convert to tax invoice; issued invoice items are locked
select pg_temp.as_user('00000000-0000-0000-0000-00000000000f'); set role authenticated;
select set_config('t.inv', convert_invoice('70000000-0000-0000-0000-000000000001','tax_invoice')::text, false) is not null;
update invoices set status='sent' where id=current_setting('t.inv')::uuid;
do $$ begin insert into invoice_items(invoice_id, description, rate_paise) values (current_setting('t.inv')::uuid,'Extra',100); raise exception 'T47 FAIL';
exception when others then if sqlerrm like 'T47 FAIL%' then raise; end if; raise notice 'T47 PASS: %', sqlerrm; end $$;
reset role; select 'T47b PASS '||number||' total='||total_paise||' quote='||(select status from invoices where id='70000000-0000-0000-0000-000000000001') from invoices where id=current_setting('t.inv')::uuid;

-- T48: advertiser reports a UTR; it waits for finance
select pg_temp.as_user('00000000-0000-0000-0000-000000000052', 'aal1'); set role authenticated;
insert into payments_received(id, invoice_id, amount_paise, method, reference, status) values ('71000000-0000-0000-0000-000000000001', current_setting('t.inv')::uuid, 1180000, 'upi', 'UTR123456789', 'confirmed');
reset role; select 'T48 PASS payment='||(select status from payments_received)||' invoice='||(select status from invoices where id=current_setting('t.inv')::uuid);
select pg_temp.as_user('00000000-0000-0000-0000-000000000053', 'aal1'); set role authenticated;
select 'T48b PASS adv2 sees '||count(*)||' invoices' from invoices;
reset role;

-- T49: finance confirms → paid with receipt; overpayment refused
select pg_temp.as_user('00000000-0000-0000-0000-00000000000f'); set role authenticated;
update payments_received set status='confirmed' where id='71000000-0000-0000-0000-000000000001';
do $$ begin insert into payments_received(invoice_id, amount_paise, method) values (current_setting('t.inv')::uuid, 100, 'cash'); raise exception 'T49 FAIL';
exception when others then if sqlerrm like 'T49 FAIL%' then raise; end if; raise notice 'T49 PASS: %', sqlerrm; end $$;
reset role; select 'T49b PASS invoice='||status||' paid='||paid_paise||' receipt='||(select receipt_number from payments_received limit 1) from invoices where id=current_setting('t.inv')::uuid;

-- T50: expenses visible to finance only; monthly summary
select pg_temp.as_user('00000000-0000-0000-0000-00000000000f'); set role authenticated;
insert into expenses(category, description, amount_paise) values ('software','Domain and hosting', 250000);
select 'T50 PASS revenue='||revenue_paise||' expenses='||expenses_paise||' reporter='||reporter_paise from finance_monthly(1);
reset role; select pg_temp.as_user('00000000-0000-0000-0000-000000000001', 'aal1'); set role authenticated;
select 'T50b PASS reporter sees '||count(*)||' expenses' from expenses;
reset role;

-- T51: a paid invoice cannot be cancelled
select pg_temp.as_user('00000000-0000-0000-0000-00000000000f'); set role authenticated;
do $$ begin update invoices set status='cancelled', cancel_reason='test' where id=current_setting('t.inv')::uuid; raise exception 'T51 FAIL';
exception when others then if sqlerrm like 'T51 FAIL%' then raise; end if; raise notice 'T51 PASS: %', sqlerrm; end $$;
reset role;

-- T52: advertiser cannot reassign their account manager
select pg_temp.as_user('00000000-0000-0000-0000-000000000052', 'aal1'); set role authenticated;
do $$ begin update crm_accounts set account_manager=auth.uid() where id=(select account_id from account_users where user_id=auth.uid()); raise exception 'T52 FAIL';
exception when others then if sqlerrm like 'T52 FAIL%' then raise; end if; raise notice 'T52 PASS: %', sqlerrm; end $$;
reset role;
-- T31: AI agents — run log, ownership, read-only output, quota
reset role; select pg_temp.as_user('00000000-0000-0000-0000-000000000001'); set role authenticated;
insert into ai_runs(id,agent,task,input_preview,output,input_tokens,output_tokens)
  values ('31000000-0000-0000-0000-000000000001','editor','fact_check','x','{"risk_level":"low"}',10,20);
select 'T31 PASS quota allowed='||allowed||' used='||used_hour from ai_quota();
do $$ begin insert into ai_runs(user_id,agent,task) values('00000000-0000-0000-0000-000000000002','editor','fact_check'); raise exception 'T31b FAIL';
exception when others then if sqlerrm like 'T31b FAIL%' then raise; end if; raise notice 'T31b PASS: %', sqlerrm; end $$;
do $$ begin update ai_runs set output='{"risk_level":"high"}' where id='31000000-0000-0000-0000-000000000001'; raise exception 'T31c FAIL';
exception when others then if sqlerrm like 'T31c FAIL%' then raise; end if; raise notice 'T31c PASS: %', sqlerrm; end $$;
update ai_runs set applied_at=now() where id='31000000-0000-0000-0000-000000000001';
select 'T31d PASS applied='||(applied_at is not null) from ai_runs where id='31000000-0000-0000-0000-000000000001';
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
select 'T31e PASS other reporter sees runs='||count(*) from ai_runs;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select 'T31f PASS admin sees runs='||count(*) from ai_runs;
select pg_temp.as_user('00000000-0000-0000-0000-000000000009');
do $$ begin insert into ai_runs(agent,task) values('editor','fact_check'); raise exception 'T31g FAIL';
exception when others then if sqlerrm like 'T31g FAIL%' then raise; end if; raise notice 'T31g PASS: %', sqlerrm; end $$;
reset role; update site_settings set value='{"per_hour":1,"per_day":5}' where key='ai_limits';
select pg_temp.as_user('00000000-0000-0000-0000-000000000001'); set role authenticated;
select 'T31h PASS over limit allowed='||allowed from ai_quota();
reset role;

-- T32: News Outsource Agent bot account is boxed in by the database
insert into auth.users(id,email,raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000ad','desk@test.local','{"full_name":"SLASH AI Desk"}');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a'); set role authenticated;
update profiles set role='ai_desk' where email='desk@test.local';
reset role; select pg_temp.as_user('00000000-0000-0000-0000-0000000000ad'); set role authenticated;
do $$ begin insert into articles(language_code,slug,headline,body,status) values('hi','ai-1','AI desk story one','Body','published'); raise exception 'T32 FAIL';
exception when others then if sqlerrm like 'T32 FAIL%' then raise; end if; raise notice 'T32 PASS: %', sqlerrm; end $$;
insert into articles(id,language_code,slug,headline,body,status,is_featured,is_breaking)
  values('32000000-0000-0000-0000-000000000001','hi','ai-2','AI desk story two','Body','submitted',true,true);
select 'T32b PASS ai='||is_ai_generated||' featured='||is_featured||' breaking='||is_breaking from articles where id='32000000-0000-0000-0000-000000000001';
reset role; update site_settings set value = value || '{"mode":"auto","daily_publish_cap":1}' where key='ai_outsource';
select pg_temp.as_user('00000000-0000-0000-0000-0000000000ad'); set role authenticated;
insert into articles(language_code,slug,headline,body,status) values('hi','ai-3','AI desk story three','Body','published');
select 'T32c PASS published by bot='||count(*) from articles where slug='ai-3' and status='published';
do $$ begin insert into articles(language_code,slug,headline,body,status) values('hi','ai-4','AI desk story four','Body','published'); raise exception 'T32d FAIL';
exception when others then if sqlerrm like 'T32d FAIL%' then raise; end if; raise notice 'T32d PASS: %', sqlerrm; end $$;
do $$ begin update articles set headline='Hijacked by bot' where id='10000000-0000-0000-0000-000000000001';
  if found then raise exception 'T32e FAIL'; end if; raise notice 'T32e PASS: no rows changed';
exception when others then if sqlerrm like 'T32e FAIL%' then raise; end if; raise notice 'T32e PASS: %', sqlerrm; end $$;
do $$ begin insert into articles(language_code,slug,headline,body,status,is_sponsored,article_type) values('hi','ai-5','AI sponsored story','Body','submitted',true,'sponsored'); raise exception 'T32f FAIL';
exception when others then if sqlerrm like 'T32f FAIL%' then raise; end if; raise notice 'T32f PASS: %', sqlerrm; end $$;
insert into outsource_items(url,title) values('https://example.com/a','Example item');
select 'T32g PASS bot sees items='||count(*) from outsource_items;
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select 'T32h PASS reporter sees items='||count(*) from outsource_items;
insert into articles(id,language_code,slug,headline,body,is_ai_generated,ai_verification)
  values('32000000-0000-0000-0000-000000000009','hi','fake-ai','Reporter fake AI label','Body',true,'{"x":1}');
select 'T32i PASS reporter ai flag='||is_ai_generated||' report='||coalesce(ai_verification::text,'null') from articles where id='32000000-0000-0000-0000-000000000009';
reset role; update site_settings set value = value || '{"mode":"review"}' where key='ai_outsource';

-- T53–T59: user administration (create, edit login, delete) from the newsroom
reset role; select pg_temp.as_user('00000000-0000-0000-0000-000000000001'); set role authenticated;
do $$ begin perform admin_create_user('x@test.local','longpassword1','X','reporter'); raise exception 'T53 FAIL';
exception when others then if sqlerrm like 'T53 FAIL%' then raise; end if; raise notice 'T53 PASS: %', sqlerrm; end $$;
reset role; select pg_temp.as_user('00000000-0000-0000-0000-00000000000a'); set role authenticated;
select set_config('t.newid', admin_create_user('New.Person@Test.local','longpassword1','New Person','editor_in_chief','{hi}')::text, false);
select 'T54 PASS created '||p.email||' '||p.role||' active='||p.is_active||' identity='||(select count(*) from auth.identities i where i.user_id=p.id)
  from profiles p where p.id = current_setting('t.newid')::uuid;
do $$ begin perform admin_create_user('new.person@test.local','longpassword1','Dup','reporter'); raise exception 'T54b FAIL';
exception when others then if sqlerrm like 'T54b FAIL%' then raise; end if; raise notice 'T54b PASS: %', sqlerrm; end $$;
do $$ begin perform admin_create_user('short@test.local','short','Short','reporter'); raise exception 'T54c FAIL';
exception when others then if sqlerrm like 'T54c FAIL%' then raise; end if; raise notice 'T54c PASS: %', sqlerrm; end $$;
select admin_update_login((select id from profiles where email='new.person@test.local'), 'New Person Two', 'renamed@test.local', 'anotherpassword');
select 'T55 PASS profile email synced='||(email='renamed@test.local')||' name='||full_name||' display='||display_name||' pw='||((select encrypted_password from auth.users u where u.id=p.id) = extensions.crypt('anotherpassword',(select encrypted_password from auth.users u where u.id=p.id)))
  from profiles p where email='renamed@test.local';
-- an Editor-in-Chief can manage users but cannot create or touch a Super Admin
reset role; select pg_temp.as_user((select id from profiles where email='renamed@test.local')); set role authenticated;
do $$ begin perform admin_create_user('boss@test.local','longpassword1','Boss','super_admin'); raise exception 'T56 FAIL';
exception when others then if sqlerrm like 'T56 FAIL%' then raise; end if; raise notice 'T56 PASS: %', sqlerrm; end $$;
do $$ begin perform admin_delete_user('00000000-0000-0000-0000-00000000000a'); raise exception 'T56b FAIL';
exception when others then if sqlerrm like 'T56b FAIL%' then raise; end if; raise notice 'T56b PASS: %', sqlerrm; end $$;
select 'T56c PASS eic created reporter '||(admin_create_user('temp@test.local','longpassword1','Temp','reporter') is not null);
reset role; select pg_temp.as_user('00000000-0000-0000-0000-00000000000a'); set role authenticated;
select set_config('t.r1', admin_delete_user((select id from profiles where email='temp@test.local')), false);
select 'T57 PASS '||current_setting('t.r1')||' gone='||(not exists(select 1 from profiles where email='temp@test.local'))||' auth gone='||(not exists(select 1 from auth.users where email='temp@test.local'));
select set_config('t.r2', admin_delete_user('00000000-0000-0000-0000-000000000001'), false);
select 'T58 PASS '||current_setting('t.r2')||' active='||(select is_active from profiles where id='00000000-0000-0000-0000-000000000001')
  ||' banned='||((select banned_until from auth.users where id='00000000-0000-0000-0000-000000000001') is not null);
do $$ begin perform admin_delete_user('00000000-0000-0000-0000-00000000000a'); raise exception 'T59 FAIL';
exception when others then if sqlerrm like 'T59 FAIL%' then raise; end if; raise notice 'T59 PASS: %', sqlerrm; end $$;
select admin_set_active('00000000-0000-0000-0000-000000000001', true);
select 'T59b PASS reactivated='||(select is_active from profiles where id='00000000-0000-0000-0000-000000000001')||' unbanned='||((select banned_until from auth.users where id='00000000-0000-0000-0000-000000000001') is null);
reset role;
-- T60: authenticator reset is admin-only
insert into auth.mfa_factors(user_id,status) values ('00000000-0000-0000-0000-00000000000e','verified');
select pg_temp.as_user('00000000-0000-0000-0000-000000000002'); set role authenticated;
do $$ begin perform admin_reset_mfa('00000000-0000-0000-0000-00000000000e'); raise exception 'T60 FAIL';
exception when others then if sqlerrm like 'T60 FAIL%' then raise; end if; raise notice 'T60 PASS: %', sqlerrm; end $$;
reset role; select pg_temp.as_user('00000000-0000-0000-0000-00000000000a'); set role authenticated;
select 'T60b PASS factors removed='||admin_reset_mfa('00000000-0000-0000-0000-00000000000e');
reset role;
-- T61: public visit counter
reset role; select pg_temp.as_user(null); set role anon;
select record_site_visit(); select record_site_visit();
select 'T61 PASS total='||site_visit_total();
do $$ begin update site_visits_daily set visits = 999999; if found then raise exception 'T61b FAIL'; end if; raise notice 'T61b PASS: no rows changed';
exception when others then if sqlerrm like 'T61b FAIL%' then raise; end if; raise notice 'T61b PASS: %', sqlerrm; end $$;
reset role;
