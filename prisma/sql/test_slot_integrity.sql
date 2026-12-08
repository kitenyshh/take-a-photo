\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE
 p text := 'qa-' || gen_random_uuid(); q text := 'qa-' || gen_random_uuid();
 t timestamp := '2099-01-01 10:00:00';
 item record; actual text;
BEGIN
 INSERT INTO public."User" (id,email,password,name,role) VALUES (p,p||'@example.invalid','disabled-test-login','QA','PHOTOGRAPHER'),(q,q||'@example.invalid','disabled-test-login','QA','PHOTOGRAPHER');
 INSERT INTO public."Profile" (id,"userId") VALUES (p,p),(q,q);
 INSERT INTO public."Slot" (id,"profileId","start","end") VALUES (p||'-base',p,t,t+interval '2 hours');
 RAISE NOTICE 'PASS baseline';
 FOR item IN SELECT * FROM (VALUES
 ('partial',1,3,'23P01'),('identical',0,2,'23P01'),('contained',0.5,1.5,'23P01'),('contains',-1,3,'23P01'),('zero',4,4,'23514'),('reversed',5,4,'23514')) AS v(label,s,e,expected)
 LOOP
  BEGIN
   INSERT INTO public."Slot" (id,"profileId","start","end") VALUES (p||item.label,p,t+item.s*interval '1 hour',t+item.e*interval '1 hour');
   RAISE EXCEPTION 'Expected rejection: %',item.label;
  EXCEPTION WHEN exclusion_violation OR check_violation THEN
   GET STACKED DIAGNOSTICS actual = RETURNED_SQLSTATE;
   IF actual<>item.expected THEN RAISE EXCEPTION 'Wrong SQLSTATE for %: %',item.label,actual; END IF;
  END;
  RAISE NOTICE 'PASS %',item.label;
 END LOOP;
 INSERT INTO public."Slot" (id,"profileId","start","end") VALUES (p||'-right',p,t+interval '2 hours',t+interval '3 hours'),(p||'-left',p,t-interval '1 hour',t);
 RAISE NOTICE 'PASS adjacent right'; RAISE NOTICE 'PASS adjacent left';
 INSERT INTO public."Slot" (id,"profileId","start","end") VALUES (q||'-other',q,t,t+interval '2 hours');
 RAISE NOTICE 'PASS different profile';
 UPDATE public."Slot" SET "archivedAt"=now() WHERE id=p||'-base';
 INSERT INTO public."Slot" (id,"profileId","start","end") VALUES (p||'-replacement',p,t,t+interval '2 hours');
 RAISE NOTICE 'PASS archived replacement';
 BEGIN
 UPDATE public."Slot" SET "archivedAt"=NULL WHERE id=p||'-base';
 RAISE EXCEPTION 'Expected rejection: unarchive';
 EXCEPTION WHEN exclusion_violation THEN NULL; END;
 RAISE NOTICE 'PASS unarchive conflict';
 BEGIN
 UPDATE public."Slot" SET "start"=t+interval '1 hour' WHERE id=p||'-right';
 RAISE EXCEPTION 'Expected rejection: update';
 EXCEPTION WHEN exclusion_violation THEN NULL; END;
 RAISE NOTICE 'PASS update conflict';
 RAISE NOTICE '13/13 passed';
END $$;
ROLLBACK;
