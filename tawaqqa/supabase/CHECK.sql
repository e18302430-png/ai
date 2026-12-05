-- فحص قاعدة بيانات توقّع — بيقرا بس ومبيغيّرش أي حاجة.
-- Supabase ← SQL Editor ← New query ← الصق الملف كله ← Run.
-- أي سطر قدامه ❌ → شغّل الملف المكتوب جنبه (من فولدر supabase/migrations) وبعدين شغّل الفحص ده تاني.

with need(part, obj, kind, file) as (values
  ('الحسابات والتحليلات والدفع والدعم', 'public.profiles',          'table', '0001_init.sql'),
  ('التحليلات',                        'public.analyses',          'table', '0001_init.sql'),
  ('الدفع',                            'public.payments',          'table', '0001_init.sql'),
  ('رسائل الدعم',                      'public.tickets',           'table', '0001_init.sql'),
  ('الجدول والتذكيرات',                'public.lectures',          'table', '0002_single_plan_tutor_schedule.sql'),
  ('الامتحانات في الجدول',             'public.exams',             'table', '0002_single_plan_tutor_schedule.sql'),
  ('عدّاد الاستخدام',                   'public.usage_counters',    'table', '0002_single_plan_tutor_schedule.sql'),
  ('التذكيرات اللي اتبعتت',            'public.reminders_sent',    'table', '0002_single_plan_tutor_schedule.sql'),
  ('الاقتراحات',                       'public.suggestions',       'table', '0003_suggestions_focus.sql'),
  ('بنك الأسئلة',                       'public.exam_bank',         'table', '0004_bank_qbank_book_grade.sql'),
  ('سجل النشاط والأجهزة',              'public.user_devices',      'table', '0011_admin_control.sql'),
  ('الكتب',                            'public.book_jobs',         'table', '0013_book_jobs.sql'),
  ('محادثات المدرّس',                  'public.academic_conversations', 'table', '0014_agent_whatsapp.sql'),
  ('أكواد ربط البوت',                  'public.whatsapp_link_codes','table', '0014_agent_whatsapp.sql'),
  ('محاولات التعلّم',                  'public.learning_attempts', 'table', '0015_learning_attempts.sql'),
  ('مصادر المعرفة',                    'public.knowledge_sources', 'table', '0017_knowledge_source_registry.sql'),
  ('قوائم القراءة',                    'public.reading_lists',     'table', '0022_reading_lists.sql'),
  ('ربط تيليجرام',                     'public.telegram_links',    'table', '0024_telegram.sql'),
  ('رسايل تيليجرام',                   'public.telegram_events',   'table', '0024_telegram.sql'),
  ('رصيد التحليل الآمن',               'public.analysis_jobs',     'table', '0025_jobs_settings_automation.sql'),
  ('إعدادات اللوحة (رقم فودافون كاش)', 'public.app_settings',      'table', '0025_jobs_settings_automation.sql'),
  ('حدود المحاولات',                   'public.rate_hits',         'table', '0025_jobs_settings_automation.sql'),
  ('الزيارات ومشاكل الطلاب',          'public.app_events',        'table', '0026_app_events.sql'),
  ('دالة الأدمن',                      'is_admin',                 'func',  '0001_init.sql'),
  ('تفعيل من اللوحة',                  'approve_term_payment',     'func',  '0002_single_plan_tutor_schedule.sql'),
  ('حفظ إجابات التعلّم',               'record_learning_answer',   'func',  '0016_atomic_learning_answers.sql'),
  ('حفظ أجزاء الكتاب',                 'save_book_part',           'func',  '0020_save_book_part.sql'),
  ('التفعيل من تيليجرام',              'review_payment_as',        'func',  '0025_jobs_settings_automation.sql'),
  ('مكان الملفات المرفوعة',            'uploads',                  'bucket','0001_init.sql'),
  ('مكان الإيصالات',                   'receipts',                 'bucket','0001_init.sql')
)
select part as "الجزء",
  case
    when kind = 'table'  and to_regclass(obj) is not null then '✅'
    when kind = 'func'   and exists (select 1 from pg_proc where proname = obj and pronamespace = 'public'::regnamespace) then '✅'
    when kind = 'bucket' and exists (select 1 from storage.buckets where id = obj) then '✅'
    else '❌ شغّل ' || file
  end as "الحالة"
from need
union all
select 'حسابات الأدمن',
  case when to_regclass('public.profiles') is null then '❌ شغّل 0001_init.sql'
       else coalesce(nullif((xpath('/row/v/text()', query_to_xml($q$select string_agg(coalesce(email, id::text), '، ') as v from public.profiles where role = 'admin'$q$, false, true, '')))[1]::text, ''), '❌ مفيش أدمن — شوف التعليمات') end
union all
select 'نسخة قاعدة البيانات',
  case when to_regclass('public.app_meta') is null then '❌ أقل من 14 — شغّل 0014_agent_whatsapp.sql'
       else coalesce((xpath('/row/v/text()', query_to_xml($q$select value as v from public.app_meta where key = 'schema_version'$q$, false, true, '')))[1]::text, '؟') || ' (المطلوب 25)' end;
