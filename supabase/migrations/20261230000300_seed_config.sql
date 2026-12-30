-- SLASH — configuration seed (no fake news, users or transactions)

insert into public.languages(code,name,native_name,hreflang,dir,script,sort_order) values
('bho','Bhojpuri','भोजपुरी','bho','ltr','Deva',1),
('mai','Maithili','मैथिली','mai','ltr','Deva',2),
('mag','Magahi','मगही','mag','ltr','Deva',3),
('anp','Angika','अंगिका','anp','ltr','Deva',4),
('bajjika','Bajjika','बज्जिका','vjk','ltr','Deva',5),
('hi','Hindi','हिंदी','hi','ltr','Deva',6),
('en','English','English','en','ltr','Latn',7),
('ur','Urdu','اردو','ur','rtl','Arab',8)
on conflict (code) do nothing;

insert into public.categories(slug,names,sort_order) values
('bihar','{"hi": "बिहार", "en": "Bihar"}'::jsonb,10),
('jharkhand','{"hi": "झारखंड", "en": "Jharkhand"}'::jsonb,20),
('uttar-pradesh','{"hi": "उत्तर प्रदेश", "en": "Uttar Pradesh"}'::jsonb,30),
('india','{"hi": "देश", "en": "India"}'::jsonb,40),
('world','{"hi": "दुनिया", "en": "World"}'::jsonb,50),
('politics','{"hi": "राजनीति", "en": "Politics"}'::jsonb,60),
('elections','{"hi": "चुनाव", "en": "Elections"}'::jsonb,70),
('business','{"hi": "कारोबार", "en": "Business"}'::jsonb,80),
('economy','{"hi": "अर्थव्यवस्था", "en": "Economy"}'::jsonb,90),
('agriculture','{"hi": "खेती-किसानी", "en": "Agriculture"}'::jsonb,100),
('education','{"hi": "शिक्षा", "en": "Education"}'::jsonb,110),
('employment','{"hi": "रोज़गार", "en": "Employment"}'::jsonb,120),
('health','{"hi": "सेहत", "en": "Health"}'::jsonb,130),
('technology','{"hi": "टेक्नोलॉजी", "en": "Technology"}'::jsonb,140),
('sports','{"hi": "खेल", "en": "Sports"}'::jsonb,150),
('entertainment','{"hi": "मनोरंजन", "en": "Entertainment"}'::jsonb,160),
('crime','{"hi": "अपराध", "en": "Crime"}'::jsonb,170),
('environment','{"hi": "पर्यावरण", "en": "Environment"}'::jsonb,180),
('tourism','{"hi": "पर्यटन", "en": "Tourism"}'::jsonb,190),
('culture','{"hi": "संस्कृति", "en": "Culture"}'::jsonb,200),
('lifestyle','{"hi": "लाइफस्टाइल", "en": "Lifestyle"}'::jsonb,210),
('women','{"hi": "महिला", "en": "Women"}'::jsonb,220),
('youth','{"hi": "युवा", "en": "Youth"}'::jsonb,230),
('rural-development','{"hi": "ग्रामीण विकास", "en": "Rural Development"}'::jsonb,240),
('government-schemes','{"hi": "सरकारी योजनाएँ", "en": "Government Schemes"}'::jsonb,250),
('opinion','{"hi": "विचार", "en": "Opinion"}'::jsonb,260),
('fact-check','{"hi": "फ़ैक्ट चेक", "en": "Fact Check"}'::jsonb,270)
on conflict (slug) do nothing;

with india as (
  insert into public.geographic_locations(level,slug,names,sort_order) values ('country','india','{"hi":"भारत","en":"India"}',1)
  on conflict (level,slug) do update set slug = excluded.slug returning id)
insert into public.geographic_locations(parent_id,level,slug,names,sort_order)
select india.id, 'state', s.slug, s.names::jsonb, s.ord from india, (values
  ('bihar','{"hi":"बिहार","en":"Bihar"}',1),('jharkhand','{"hi":"झारखंड","en":"Jharkhand"}',2),
  ('uttar-pradesh','{"hi":"उत्तर प्रदेश","en":"Uttar Pradesh"}',3)) as s(slug,names,ord)
on conflict (level,slug) do nothing;

insert into public.geographic_locations(parent_id,level,slug,names,sort_order)
select (select id from public.geographic_locations where level='state' and slug='bihar'), 'district', d.slug, d.names::jsonb, d.ord from (values
  ('west-champaran','{"hi": "पश्चिमी चंपारण", "en": "West Champaran"}',1),
  ('east-champaran','{"hi": "पूर्वी चंपारण", "en": "East Champaran"}',2),
  ('muzaffarpur','{"hi": "मुजफ्फरपुर", "en": "Muzaffarpur"}',3),
  ('patna','{"hi": "पटना", "en": "Patna"}',4),
  ('gopalganj','{"hi": "गोपालगंज", "en": "Gopalganj"}',5),
  ('siwan','{"hi": "सीवान", "en": "Siwan"}',6),
  ('saran','{"hi": "सारण", "en": "Saran"}',7),
  ('araria','{"hi": "अररिया", "en": "Araria"}',8),
  ('arwal','{"hi": "अरवल", "en": "Arwal"}',9),
  ('aurangabad','{"hi": "औरंगाबाद", "en": "Aurangabad"}',10),
  ('banka','{"hi": "बांका", "en": "Banka"}',11),
  ('begusarai','{"hi": "बेगूसराय", "en": "Begusarai"}',12),
  ('bhagalpur','{"hi": "भागलपुर", "en": "Bhagalpur"}',13),
  ('bhojpur','{"hi": "भोजपुर", "en": "Bhojpur"}',14),
  ('buxar','{"hi": "बक्सर", "en": "Buxar"}',15),
  ('darbhanga','{"hi": "दरभंगा", "en": "Darbhanga"}',16),
  ('gaya','{"hi": "गयाजी", "en": "Gaya Ji"}',17),
  ('jamui','{"hi": "जमुई", "en": "Jamui"}',18),
  ('jehanabad','{"hi": "जहानाबाद", "en": "Jehanabad"}',19),
  ('kaimur','{"hi": "कैमूर", "en": "Kaimur"}',20),
  ('katihar','{"hi": "कटिहार", "en": "Katihar"}',21),
  ('khagaria','{"hi": "खगड़िया", "en": "Khagaria"}',22),
  ('kishanganj','{"hi": "किशनगंज", "en": "Kishanganj"}',23),
  ('lakhisarai','{"hi": "लखीसराय", "en": "Lakhisarai"}',24),
  ('madhepura','{"hi": "मधेपुरा", "en": "Madhepura"}',25),
  ('madhubani','{"hi": "मधुबनी", "en": "Madhubani"}',26),
  ('munger','{"hi": "मुंगेर", "en": "Munger"}',27),
  ('nalanda','{"hi": "नालंदा", "en": "Nalanda"}',28),
  ('nawada','{"hi": "नवादा", "en": "Nawada"}',29),
  ('purnia','{"hi": "पूर्णिया", "en": "Purnia"}',30),
  ('rohtas','{"hi": "रोहतास", "en": "Rohtas"}',31),
  ('saharsa','{"hi": "सहरसा", "en": "Saharsa"}',32),
  ('samastipur','{"hi": "समस्तीपुर", "en": "Samastipur"}',33),
  ('sheikhpura','{"hi": "शेखपुरा", "en": "Sheikhpura"}',34),
  ('sheohar','{"hi": "शिवहर", "en": "Sheohar"}',35),
  ('sitamarhi','{"hi": "सीतामढ़ी", "en": "Sitamarhi"}',36),
  ('supaul','{"hi": "सुपौल", "en": "Supaul"}',37),
  ('vaishali','{"hi": "वैशाली", "en": "Vaishali"}',38)
) as d(slug,names,ord)
on conflict (level,slug) do nothing;

insert into public.site_settings(key,value) values
  ('site', '{"name":"SLASH","network":"SLASH Media Network","tagline":{"en":"Many Languages. One Voice.","hi":"भाषाएँ अनेक, आवाज़ एक।"},"technology_partner":"Zenithpath Business Consulting Pvt. Ltd."}'),
  ('breaking_ticker', '{"enabled":true,"max_items":8}'),
  ('social_links', '{"facebook":"","instagram":"","x":"","youtube":"","whatsapp":"","telegram":""}'),
  ('grievance_officer', '{"name":"","email":"","phone":"","address":""}')
on conflict (key) do nothing;

-- Urdu category names
update public.categories c set names = c.names || jsonb_build_object('ur', v.ur)
from (values
  ('bihar','بہار'),
  ('jharkhand','جھارکھنڈ'),
  ('uttar-pradesh','اتر پردیش'),
  ('india','ملک'),
  ('world','دنیا'),
  ('politics','سیاست'),
  ('elections','انتخابات'),
  ('business','کاروبار'),
  ('economy','معیشت'),
  ('agriculture','زراعت'),
  ('education','تعلیم'),
  ('employment','روزگار'),
  ('health','صحت'),
  ('technology','ٹیکنالوجی'),
  ('sports','کھیل'),
  ('entertainment','تفریح'),
  ('crime','جرائم'),
  ('environment','ماحولیات'),
  ('tourism','سیاحت'),
  ('culture','ثقافت'),
  ('lifestyle','طرز زندگی'),
  ('women','خواتین'),
  ('youth','نوجوان'),
  ('rural-development','دیہی ترقی'),
  ('government-schemes','سرکاری اسکیمیں'),
  ('opinion','رائے'),
  ('fact-check','فیکٹ چیک')
) as v(slug, ur) where c.slug = v.slug;
