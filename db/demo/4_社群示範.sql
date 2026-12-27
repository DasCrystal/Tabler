-- 示範的帳號、公告、留言、訊息、教材、表單與課表。人物和內容都是虛構的。
-- 帳號沒有密碼，不能登入；到「帳號與身分 → 批次新增」下載範本、填密碼就能登入。
-- 要先打開過網站一次（建好資料表和單位）。課表用 2 的 115-1 課程；已經匯入 115-2 課表的網站會自動改用 115-2 的課號。
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('im','資訊管理系','管','--d4','unit',NULL,'校內',NULL,NULL,NULL,'[]','{}','[]','{}',NULL,NULL,1,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('nursing','護理系','護','--cP','unit',NULL,'校內',NULL,NULL,NULL,'[]','{}','[]','{}',NULL,NULL,1,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('an.lin','林小安','安','--cT','student',NULL,NULL,'11',2,'大學部','[["系所","護理系四技"],["入學","114 學年度"],["班級","護四二Ａ"],["學號","11432001"]]','{}','[]','{}',NULL,NULL,1,'2026-12-01T00:00:00.000Z',NULL,'["ntunhs.dance"]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('ntunhs.dance','熱舞社','舞','--cO','club',NULL,'社團',NULL,NULL,NULL,'[["類別","社團"],["成立","96 學年度"],["追蹤者","418 人"]]','{}','[]','{}',NULL,NULL,1,'2026-12-01T00:00:00.000Z','2027-07-31','[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('fang','方老師','方','--cT','teacher',NULL,NULL,NULL,NULL,NULL,'[["系所","護理系"],["授課","病理學三班"]]','{}','["111400049012A0","111400049012B0","111400049012C0"]','{}',NULL,NULL,1,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('wu.t','吳助教','吳','--d4','ta',NULL,NULL,NULL,NULL,NULL,'[["系所","護理系"],["協助","病理學"]]','{}','["111400049012A0"]','{}',NULL,NULL,1,'2026-12-01T00:00:00.000Z','2027-07-31','[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('ntunhs.nsa','護理系學會','會','--cP','club',NULL,'社團',NULL,NULL,NULL,'[["類別","社團"]]','{}','[]','{}',NULL,NULL,1,'2026-12-01T00:00:00.000Z','2027-07-31','[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('ntunhs.guitar','吉他社','吉','--cY','club',NULL,'社團',NULL,NULL,NULL,'[["類別","社團"]]','{}','[]','{}',NULL,NULL,1,'2026-12-01T00:00:00.000Z','2027-07-31','[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('ntunhs.hike','登山社','山','--cG2','club',NULL,'社團',NULL,NULL,NULL,'[["類別","社團"]]','{}','[]','{}',NULL,NULL,1,'2026-12-01T00:00:00.000Z','2027-07-31','[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('ntunhs.service','社會服務隊','服','--cT','club',NULL,'社團',NULL,NULL,NULL,'[["類別","社團"]]','{}','[]','{}',NULL,NULL,1,'2026-12-01T00:00:00.000Z','2027-07-31','[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('ntunhs.union','學生會','生','--cO','club',NULL,'社團',NULL,NULL,NULL,'[["類別","社團"]]','{}','[]','{}',NULL,NULL,1,'2026-12-01T00:00:00.000Z','2027-07-31','[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('ntunhs.hospital','關渡示範醫院','關','--cT','coop',NULL,'合作單位',NULL,NULL,NULL,'[["類別","合作單位"]]','{}','[]','{}',NULL,NULL,1,'2026-12-01T00:00:00.000Z','2027-12-31','[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('ntunhs.care','石牌示範長照站','石','--cY','coop',NULL,'合作單位',NULL,NULL,NULL,'[["類別","合作單位"]]','{}','[]','{}',NULL,NULL,1,'2026-12-01T00:00:00.000Z','2027-12-31','[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.1','陳沛晴','晴','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","護理系二年級"],["學號","11432007"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.2','周允恩','恩','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","護理系二年級"],["學號","11432015"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.3','王子瑜','瑜','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","護理系二年級"],["學號","11432022"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.4','黃柏睿','睿','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","資訊管理系二年級"],["學號","11422017"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.5','許語彤','彤','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","長期照護系二年級"],["學號","11424009"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.6','吳冠廷','廷','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","運動保健系三年級"],["學號","11332044"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.7','張以寧','寧','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","護理系二年級"],["學號","11432031"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.8','李承翰','翰','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","護理系三年級"],["學號","11332012"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.9','蔡昀蓁','蓁','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","嬰幼兒保育系一年級"],["學號","11531008"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.10','鄭宇恩','恩','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","休閒產業與健康促進系二年級"],["學號","11423026"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.11','劉品妤','妤','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","護理系二年級"],["學號","11432040"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.12','林柏宇','宇','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","資訊管理系三年級"],["學號","11322031"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.13','郭芷涵','涵','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","健康事業管理系二年級"],["學號","11421019"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.14','謝宗佑','佑','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","語言治療與聽力學系二年級"],["學號","11425003"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.15','曾子芸','芸','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","護理系一年級"],["學號","11532055"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.16','洪千惠','惠','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","生死與健康心理諮商系三年級"],["學號","11333010"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.17','賴冠宇','宇','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","護理系二年級"],["學號","11432046"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.18','葉思妤','妤','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","長期照護系二年級"],["學號","11424018"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.19','高子晴','晴','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","護理系一年級"],["學號","11532061"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.20','徐浩恩','恩','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","護理系三年級"],["學號","11332050"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.21','何佩珊','珊','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","健康事業管理系二年級"],["學號","11421030"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.22','阮氏香','香','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","護理系二年級"],["學號","11432090"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.23','羅允安','安','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","資訊管理系二年級"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.24','蘇映潔','潔','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","嬰幼兒保育系二年級"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.25','小夏','夏','--d4','student',NULL,NULL,NULL,NULL,NULL,'[]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.26','基護小組','組','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","4 位成員"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.27','護四二Ａ 班代','代','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","病理學修課學生"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('demo.28','護理系辦','辦','--d4','student',NULL,NULL,NULL,NULL,NULL,'[["系所","系所承辦人"]]','{}','[]','{}',NULL,NULL,0,'2026-12-01T00:00:00.000Z',NULL,'[]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('lin.staff','林雅雯','林','--d4','staff','reg',NULL,NULL,NULL,NULL,'[["單位","教務處註冊組"]]','{}','[]','{}',NULL,NULL,1,'2026-12-01T00:00:00.000Z',NULL,'["reg"]',0,NULL);
INSERT OR IGNORE INTO accounts("id","name","ini","color","role","unit","kind","dept","grade","track","meta","perms","classes","prefs","pw_hash","pw_salt","active","created_at","until","acts","fails","locked") VALUES('hsu.staff','許志明','許','--d4','staff','affairsv',NULL,NULL,NULL,NULL,'[["單位","總務處事務組"]]','{}','[]','{}',NULL,NULL,1,'2026-12-01T00:00:00.000Z',NULL,'["affairsv"]',0,NULL);
INSERT OR IGNORE INTO forms("id","owner","title","spec","aud","open_from","open_to","status","limit_one","created_at","updated_at","opts") VALUES('f-dance','ntunhs.dance','期末成果展報名','{"desc":"01/07（四）18:30，活動中心。Solo 限 90 秒，團體限 4 分鐘。","art":"dance","ok":"收到你的報名了！彩排是 01/06（三）19:00，活動中心見。","notice":"","flow":["待確認","已錄取","候補","取消"],"idn":["name","sid","dept"],"quota":20,"wait":true,"anon":false,"sv":"","cols":[],"q":[{"id":"q1","k":"short","t":"組別或舞台名稱","req":1},{"id":"q2","k":"radio","t":"參加方式","req":1,"opts":["個人","團體"],"go":{"個人":"q6"}},{"id":"q3","k":"sec","t":"團體資料","help":"只有團體需要填。"},{"id":"q4","k":"select","t":"人數","req":1,"opts":["2","3","4","5","6","7","8 人以上"]},{"id":"q5","k":"para","t":"團員姓名與學號","help":"一行一位"},{"id":"q6","k":"sec","t":"曲目"},{"id":"q7","k":"short","t":"歌名與歌手","req":1},{"id":"q8","k":"file","t":"音樂檔","help":"還沒剪好可以之後再補"}]}',NULL,NULL,'2026-12-31T23:59','open',1,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z','{}');
INSERT OR IGNORE INTO forms("id","owner","title","spec","aud","open_from","open_to","status","limit_one","created_at","updated_at","opts") VALUES('f-hospital','ntunhs.hospital','寒假護理見習報名','{"desc":"01/25（一）到 01/29（五），關渡示範醫院，名額 20 名。","art":"stet","ok":"錄取名單 01/08（五）公布，也會傳訊息通知。","notice":"姓名、學號與健康資料只用於本次見習報到，結束後三個月刪除。","flow":["待審核","錄取","備取","未錄取"],"idn":["name","sid","dept"],"quota":20,"wait":true,"anon":false,"sv":"","cols":[],"q":[{"id":"q9","k":"radio","t":"想去的單位","req":1,"opts":["內科病房","復健病房","都可以"]},{"id":"q10","k":"radio","t":"基本護理學與實作","req":1,"opts":["正在修","已修畢","還沒修"]},{"id":"q11","k":"file","t":"胸部 X 光報告","help":"可以之後補，報到前要完成"},{"id":"q12","k":"para","t":"想學到什麼"},{"id":"q13","k":"agree","t":"我同意以上個人資料的使用方式","req":1}]}','{"g":["生"],"dept":"11"}',NULL,'2027-01-05T17:00','open',1,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z','{}');
INSERT OR IGNORE INTO forms("id","owner","title","spec","aud","open_from","open_to","status","limit_one","created_at","updated_at","opts") VALUES('f-health','health','流感疫苗預約','{"desc":"12/29（二）中午，健康中心 A104。學生免費，請帶健保卡和學生證。","art":"syr","ok":"預約成功，請準時到健康中心 A104。","notice":"健康資料只有健康中心看得到，接種後依規定保存。","flow":["已預約","已到場","沒有到"],"idn":["name","sid","dept"],"quota":0,"wait":false,"anon":false,"sv":"","cols":[],"q":[{"id":"q14","k":"slot","t":"時段","req":1,"date":"2026-12-29","opts":["12:00|12","12:30|12","13:00|12","13:30|10"]},{"id":"q15","k":"radio","t":"對雞蛋或疫苗過敏","req":1,"opts":["沒有","有","不確定"]},{"id":"q16","k":"para","t":"目前的疾病或用藥","help":"沒有可以空白"},{"id":"q17","k":"agree","t":"我已閱讀接種注意事項","req":1}]}',NULL,NULL,'2026-12-29T10:00','open',1,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z','{}');
INSERT OR IGNORE INTO forms("id","owner","title","spec","aud","open_from","open_to","status","limit_one","created_at","updated_at","opts") VALUES('f-dorm','dorm','寒假住宿申請','{"desc":"寒假統一住第二宿舍，每週 700 元，實習生優先。01/06（三）公布結果。","art":"room","ok":"01/06（三）公布結果，會用訊息通知。","notice":"","flow":["待審核","需補件","核准","不核准"],"idn":["name","sid","dept"],"quota":0,"wait":false,"anon":false,"sv":"寒暑假與學期住宿","cols":[],"q":[{"id":"q18","k":"radio","t":"留宿原因","req":1,"opts":["實習","打工","國際學生","準備考試","其他"]},{"id":"q19","k":"date","t":"開始日期","req":1},{"id":"q20","k":"date","t":"結束日期","req":1},{"id":"q21","k":"file","t":"家長同意書","help":"未滿 18 歲或第一次申請要附"},{"id":"q22","k":"para","t":"特殊需求","help":"例如行動不便、需要冰箱放藥"}]}','{"g":["生"]}',NULL,'2026-12-31T17:00','open',1,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z','{}');
INSERT OR IGNORE INTO forms("id","owner","title","spec","aud","open_from","open_to","status","limit_one","created_at","updated_at","opts") VALUES('f-repair','general','校園報修','{"desc":"寫下地點和狀況，總務處會分派給負責的組。漏電、受困電梯等緊急狀況請直接打分機 2540。","art":"tools","ok":"已收到，分派後會在這裡顯示進度。","notice":"","flow":["待分派","處理中","已完成","退回"],"idn":["name","sid","dept"],"quota":0,"wait":false,"anon":false,"sv":"校園報修","cols":[{"id":"c1","t":"預計完成"}],"q":[{"id":"q23","k":"place","t":"地點","req":1},{"id":"q24","k":"check","t":"狀況","req":1,"opts":["漏水","燈不亮","冷氣或電扇","門窗或鎖","桌椅","電梯","其他"]},{"id":"q25","k":"para","t":"說明","req":1,"help":"例如：靠窗第三支燈管閃爍"},{"id":"q26","k":"file","t":"照片"},{"id":"q27","k":"select","t":"方便進入的時間","opts":["隨時都可以","平日上午","平日下午","請先聯絡我"]}]}','{"g":["生","職"]}',NULL,NULL,'open',0,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z','{}');
INSERT OR IGNORE INTO forms("id","owner","title","spec","aud","open_from","open_to","status","limit_one","created_at","updated_at","opts") VALUES('f-course','curri','課程資料更正申請','{"desc":"系所承辦人提出，確認後由教學業務組更新，學生課表會自動改變。","art":"folder","ok":"收到了，結果會在這裡和訊息通知。","notice":"","flow":["待處理","已更新","退回"],"idn":["name","sid","dept"],"quota":0,"wait":false,"anon":false,"sv":"課程資料更正","cols":[],"q":[{"id":"q28","k":"course","t":"哪一門課","req":1},{"id":"q29","k":"check","t":"要更正的欄位","req":1,"opts":["教室","上課時間","授課教師","課表備註","人數上限"]},{"id":"q30","k":"short","t":"更正後的內容","req":1},{"id":"q31","k":"para","t":"原因"}]}','{"g":["職"]}',NULL,NULL,'open',0,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z','{}');
INSERT OR IGNORE INTO forms("id","owner","title","spec","aud","open_from","open_to","status","limit_one","created_at","updated_at","opts") VALUES('f-train','teachdev','教師研習報名','{"desc":"寒假前三場研習，全程參加可以登錄時數。","art":"screen","ok":"收到了，結果會在這裡和訊息通知。","notice":"","flow":["已報名","已出席","未出席"],"idn":["name","sid","dept"],"quota":0,"wait":false,"anon":false,"sv":"","cols":[],"q":[{"id":"q32","k":"slot","t":"場次","req":1,"opts":["01/05 12:10 生成式 AI 與作業設計|30","01/06 12:10 iClass 題庫|40","01/07 14:00 臨床教學回饋|24"]},{"id":"q33","k":"radio","t":"午餐","req":1,"opts":["葷食","素食","不用"]},{"id":"q34","k":"para","t":"想請講者回答的問題"}]}','{"g":["職"]}',NULL,'2027-01-04T12:00','open',1,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z','{}');
INSERT OR IGNORE INTO forms("id","owner","title","spec","aud","open_from","open_to","status","limit_one","created_at","updated_at","opts") VALUES('f-visit','acad','招生參觀日報名','{"desc":"01/16（六）09:30，行政大樓 1 樓報到。高中職學生、家長與老師都歡迎，不用帳號也能報名。","art":"gate","ok":"報名完成，活動前一天會傳提醒給你。","notice":"聯絡資料只用於這次活動通知，活動後一個月刪除。","flow":["已報名","已到場"],"idn":["name","tel"],"quota":120,"wait":false,"anon":false,"sv":"","cols":[],"q":[{"id":"q35","k":"short","t":"就讀學校","req":1},{"id":"q36","k":"select","t":"身分","req":1,"opts":["高三或職三","高二以下","家長","老師"]},{"id":"q37","k":"select","t":"同行人數（含自己）","req":1,"opts":["1","2","3","4","5 人以上"]},{"id":"q38","k":"check","t":"想了解的學系","opts":["護理系","長期照護系","語言治療與聽力學系","資訊管理系","嬰幼兒保育系","運動保健系"]},{"id":"q39","k":"agree","t":"我同意以上個人資料的使用方式","req":1}]}','{"g":["生","職","外"]}',NULL,'2027-01-12T17:00','open',1,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z','{}');
INSERT OR IGNORE INTO forms("id","owner","title","spec","aud","open_from","open_to","status","limit_one","created_at","updated_at","opts") VALUES('f-counsel','counsel','初談預約','{"desc":"第一次來也沒關係。寫多少都可以，輔導老師會先和你聯絡。","art":"cup","ok":"收到了。兩個工作天內會有輔導老師傳訊息給你。如果現在很難受，可以先打 02-2822-7101 轉 2470，夜間請打安心專線 1925。","notice":"只有輔導中心的老師看得到，不會告訴導師或家長，法律規定的緊急狀況除外。","flow":["待聯絡","已安排","已結束"],"idn":["name","sid","dept"],"quota":0,"wait":false,"anon":false,"sv":"心理諮商","cols":[],"q":[{"id":"q40","k":"check","t":"方便的時段","req":1,"opts":["週一上午","週二下午","週三下午","週四上午","週五下午"]},{"id":"q41","k":"radio","t":"想怎麼談","req":1,"opts":["面對面","視訊","電話"]},{"id":"q42","k":"para","t":"想談的事","help":"可以空白"}]}','{"g":["生"]}',NULL,NULL,'open',0,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z','{}');
INSERT OR IGNORE INTO forms("id","owner","title","spec","aud","open_from","open_to","status","limit_one","created_at","updated_at","opts") VALUES('f-meal','affairs','餐廳用餐問卷','{"desc":"12 題以內，約 1 分鐘。不記名，結果 01/05（二）帶進餐廳會議。","art":"cup","ok":"謝謝你的意見，統計結果會公布在動態。","notice":"","flow":["已收到"],"idn":[],"quota":0,"wait":false,"anon":true,"sv":"","cols":[],"q":[{"id":"q43","k":"radio","t":"一週在學校吃幾次晚餐","req":1,"opts":["幾乎沒有","1 到 2 次","3 到 4 次","5 次以上"]},{"id":"q44","k":"scale","t":"對現在的餐廳滿意嗎","req":1,"lo":"很不滿意","hi":"很滿意"},{"id":"q45","k":"check","t":"最想增加什麼","opts":["自助餐","素食","麵食","輕食沙拉","週末營業"]},{"id":"q46","k":"para","t":"其他想說的"}]}',NULL,NULL,'2027-01-04T12:00','open',1,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z','{}');
INSERT OR IGNORE INTO forms("id","owner","title","spec","aud","open_from","open_to","status","limit_one","created_at","updated_at","opts") VALUES('f-leave','life','請假申請','{"desc":"送出後由導師核准。病假三天以上要附證明。","art":"board","ok":"已送給導師，核准後會通知你。","notice":"","flow":["待導師核准","待生輔組確認","已核准","退回"],"idn":["name","sid","dept"],"quota":0,"wait":false,"anon":false,"sv":"請假","cols":[],"q":[{"id":"q47","k":"radio","t":"假別","req":1,"opts":["病假","事假","公假","喪假","生理假"]},{"id":"q48","k":"date","t":"開始日期","req":1},{"id":"q49","k":"date","t":"結束日期","req":1},{"id":"q50","k":"short","t":"節次","help":"整天可以空白"},{"id":"q51","k":"para","t":"事由","req":1},{"id":"q52","k":"file","t":"證明文件"}]}','{"g":["生"]}',NULL,NULL,'open',0,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z','{}');
INSERT OR IGNORE INTO forms("id","owner","title","spec","aud","open_from","open_to","status","limit_one","created_at","updated_at","opts") VALUES('u-group','an.lin','營養學期末報告分工','{"desc":"選你想做的部分和可以討論的時間，12/30 前填完。","art":"board","ok":"收到了，分工排好會傳訊息給大家。","notice":"","flow":["已收到"],"idn":["name","sid"],"quota":0,"wait":false,"anon":false,"sv":"","cols":[],"q":[{"id":"z1","k":"radio","t":"想做哪一部分","req":1,"opts":["熱量計算","菜單設計","簡報"],"go":{"簡報":"z5"}},{"id":"z2","k":"sec","t":"計算與設計","nx":"z7"},{"id":"z3","k":"check","t":"會用的工具","opts":["Excel","食品營養成分資料庫","都還不會"]},{"id":"z4","k":"para","t":"想用的食材"},{"id":"z5","k":"sec","t":"簡報"},{"id":"z6","k":"radio","t":"用哪個軟體做","req":1,"opts":["Canva","PowerPoint","Google 簡報"]},{"id":"z7","k":"sec","t":"討論時間"},{"id":"z8","k":"select","t":"可以的時間","req":1,"opts":["1/2（六）14:00","1/3（日）10:00","都可以"]}]}','{"g":["生"]}',NULL,'2026-12-30T23:59','open',1,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z','{}');
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p1','curri','2026-12-25T01:00:00.000Z','### 115-2 初選時程
初選 **12/28（一）09:00** 開始，請先排好預選課表，開放後貼上課號就能送出。

| 階段 | 時間 |
| --- | --- |
| 初選 | 12/28（一）09:00 到 12/30（三）17:00 |
| 公布結果 | 01/04（一）12:00 |
| 第一次加退選 | 01/05（二）到 01/07（四） |

- 每學期最多 25 學分
- 必修課由系統帶入，不用自己加',NULL,'{"at":"2026-12-28T09:00","end":null,"t":"初選開始"}',NULL,'115-2 初選 12/28（一）09:00 開始','2026-12-28',NULL,NULL,'[{"t":"初選三步驟","d":"排課表、複製課號、送出","c":"--cY","art":"cal"}]',127,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p2','ntunhs.dance','2026-12-24T10:20:00.000Z','**期末成果展**　01/07（四）18:30　活動中心

想上台的同學在 12/31（四）前傳訊息給我們報名，附上組別和曲目。

- [x] 場地已借好
- [x] 主持人確定
- [ ] 音響彩排 01/06（三）19:00',NULL,'{"at":"2027-01-07T18:30","end":"20:30","t":"成果展"}',NULL,NULL,NULL,NULL,'f-dance','[{"t":"成果展","d":"01/07（四）18:30","c":"--cP","art":"dance"},{"t":"排練片段","v":"0:42","c":"--cO","art":"dance"}]',342,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p3','library','2026-12-24T02:00:00.000Z','### 期末考期間延長開放
**01/04（一）到 01/15（五）**，平日開到 23:00，週末 09:00 到 17:00。

二樓討論室改成安靜自習區，座位要先在門口機台登記，離開超過 30 分鐘會釋出。',NULL,'{"at":"2027-01-04T08:00","end":null,"t":"延長開放"}',NULL,'期末考期間圖書館開到 23:00','2027-01-04',NULL,NULL,'[{"t":"開到 23:00","d":"01/04 到 01/15","c":"--cT","art":"books"}]',206,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p4','nursing','2026-12-23T06:30:00.000Z','### 二年級基護技術考
考試時間 **01/08（五）13:40**，地點在 S401、S408，梯次表已貼在系辦公佈欄。

1. 無菌技術與換藥
2. 靜脈注射前準備
3. 生命徵象測量

請穿實驗服、綁好頭髮，學生證放在左胸口袋。','{"g":["生","職"],"dept":"11","grade":2}','{"at":"2027-01-08T13:40","end":"17:30","t":"基護技術考"}',NULL,NULL,NULL,NULL,NULL,'[]',97,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p5','ntunhs.hospital','2026-12-23T01:30:00.000Z','寒假護理見習開放報名，名額 **20 名**。

- 日期：01/25（一）到 01/29（五）
- 單位：內科病房、復健病房
- 條件：修畢或正在修 `基本護理學與實作`

報到當天要帶胸部 X 光報告與疫苗紀錄。','{"g":["生","職"],"dept":"11","grade":""}','{"at":"2027-01-25T08:00","end":null,"t":"見習開始"}',NULL,NULL,NULL,NULL,'f-hospital','[{"t":"寒假見習","d":"5 天，20 名","c":"--cG2","art":"stet"}]',76,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p6','dorm','2026-12-22T03:00:00.000Z','### 寒假住宿申請
要留宿的同學請在 **12/31（四）17:00** 前送出申請，結果 01/06（三）公布。

寒假期間統一住第二宿舍，每週 700 元，實習生優先。',NULL,'{"at":"2026-12-31T17:00","end":null,"t":"住宿申請截止"}',NULL,'寒假住宿申請到 12/31（四）17:00','2026-12-31',NULL,'f-dorm','[]',88,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p7','ntunhs.nsa','2026-12-24T13:10:00.000Z','病理和藥理的考古題整理好了，**12/28（一）12:10** 在 G302 門口發，每人一份。

沒空來的傳訊息登記，會幫你留到週三。','{"g":["生","職"],"dept":"11","grade":""}','{"at":"2026-12-28T12:10","end":"13:00","t":"考前整理發放"}',NULL,NULL,NULL,NULL,NULL,'[{"t":"考前整理","d":"病理、藥理各一份","c":"--cY","art":"books"}]',154,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p8','itnet','2026-12-22T08:00:00.000Z','### 校園網路維護
**01/02（六）08:00 到 12:00** 更換核心交換器，這段時間校內 Wi-Fi、單一簽入與信箱會中斷。

請先把要用的檔案下載下來。',NULL,'{"at":"2027-01-02T08:00","end":"12:00","t":"網路維護"}',NULL,'01/02（六）08:00 到 12:00 校園網路維護','2027-01-02',NULL,NULL,'[]',41,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p9','health','2026-12-21T02:10:00.000Z','校園流感疫苗還有 **46 劑**，學生免費。

- 時間：12/29（二）12:00 到 14:00
- 地點：健康中心 A104
- 攜帶：健保卡、學生證',NULL,'{"at":"2026-12-29T12:00","end":"14:00","t":"疫苗接種"}',NULL,NULL,NULL,NULL,'f-health','[]',63,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p10','career','2026-12-21T07:00:00.000Z','### 護理師履歷健檢
**12/30（三）12:10 到 13:30**，三位學姊一對一看履歷，每人 15 分鐘。帶紙本或平板都可以。

大二也歡迎，先知道實習經驗要怎麼寫。',NULL,'{"at":"2026-12-30T12:10","end":"13:30","t":"履歷健檢"}',NULL,NULL,NULL,NULL,NULL,'[{"t":"履歷健檢","d":"12/30（三）12:10","c":"--d4","art":"cert"}]',52,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p11','ntunhs.guitar','2026-12-23T12:00:00.000Z','週三夜唱改到 **12/30（三）19:00**，地點一樣在司令台旁。歌單由留言決定，點最多的前五首會練。',NULL,'{"at":"2026-12-30T19:00","end":null,"t":"夜唱"}',NULL,NULL,NULL,NULL,NULL,'[{"t":"夜唱","d":"12/30（三）19:00","c":"--cO","art":"guitar"}]',119,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p12','ntunhs.union','2026-12-20T04:00:00.000Z','### 餐廳問卷結果
收到 **1,042** 份回覆，前三名是：

1. 晚餐多一家自助餐（61%）
2. 週末至少開一攤（54%）
3. 可以用學生證付款（38%）

01/05（二）會和總務處開會，會議紀錄當天公布。',NULL,'{"at":"2027-01-05T12:10","end":"13:00","t":"餐廳會議"}',NULL,NULL,NULL,NULL,NULL,'[]',233,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p13','general','2026-12-21T00:30:00.000Z','親仁樓 2 號電梯 **12/28（一）到 12/30（三）** 更換鋼索，請改搭 1 號電梯或走樓梯。

行動不便的同學可以撥分機 2310，我們會派人協助。',NULL,'{"at":"2026-12-28T08:00","end":"12:00","t":"電梯更換鋼索"}',NULL,NULL,NULL,NULL,NULL,'[]',35,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p14','pevenue','2026-12-19T01:00:00.000Z','重訓室期末時段：平日 07:00 到 21:00。第一次使用要先上 30 分鐘的安全講習，每週二、四 12:10 開課。',NULL,NULL,NULL,NULL,NULL,NULL,NULL,'[]',47,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p15','ntunhs.care','2026-12-22T01:00:00.000Z','徵求寒假陪伴志工 **12 名**，每週二、四下午陪長輩做健康操和量血壓。

服務滿 16 小時會開證明，需要先參加 01/12（二）的行前說明。','{"g":["生","職"],"dept":"11","grade":""}','{"at":"2027-01-12T14:00","end":"16:00","t":"志工行前說明"}',NULL,NULL,NULL,NULL,NULL,'[{"t":"陪伴志工","d":"每週二、四下午","c":"--cP","art":"hands"}]',58,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p16','ntunhs.hike','2026-12-20T11:30:00.000Z','考完去爬**七星山**！01/16（六）07:30 在石牌捷運站集合，全程約 4 小時，新手可以。

- [x] 保險
- [x] 嚮導兩位
- [ ] 分組名單 01/13（三）公布',NULL,'{"at":"2027-01-16T07:30","end":"15:00","t":"七星山"}',NULL,NULL,NULL,NULL,NULL,'[{"t":"七星山","d":"01/16（六）07:30","c":"--cG2","art":"mount"}]',91,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p17','intl','2026-12-18T06:00:00.000Z','### 暑期短期研修說明會
**01/06（三）12:10** 在 F401，介紹三間姊妹校的兩週課程、費用和獎學金，現場提供輕食。',NULL,'{"at":"2027-01-06T12:10","end":"13:00","t":"研修說明會"}',NULL,NULL,NULL,NULL,NULL,'[]',44,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p18','im','2026-12-22T05:00:00.000Z','系統分析期末展示 **01/06（三）13:40** 在 F602，每組 10 分鐘。歡迎其他系來看，現場可以試用作品。',NULL,'{"at":"2027-01-06T13:40","end":"17:00","t":"期末展示"}',NULL,NULL,NULL,NULL,NULL,'[{"t":"期末展示","d":"01/06（三）13:40","c":"--d4","art":"screen"}]',69,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p19','ntunhs.service','2026-12-17T10:00:00.000Z','寒假營隊「小小護理師」還缺 **6 位隊輔**。01/20（三）到 01/22（五），服務對象是國小三、四年級。

籌備會每週二 18:35，在學生活動中心 203。',NULL,'{"at":"2027-01-20T08:00","end":null,"t":"營隊開始"}',NULL,NULL,NULL,NULL,NULL,'[]',82,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p20','library','2026-12-16T02:00:00.000Z','新書上架：基護技術圖解、藥理學重點整理、臨床溝通各 5 本。期末考前每人限借一本，借期 7 天。',NULL,NULL,NULL,NULL,NULL,NULL,NULL,'[]',73,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p21','life','2026-12-15T01:00:00.000Z','### 115-2 就學貸款與減免
申請期間 **01/04（一）到 01/22（五）**，先在系統填資料，再把文件交到生活輔導組窗口。

去年辦過的同學也要重新申請。',NULL,'{"at":"2027-01-22T17:00","end":null,"t":"就學貸款截止"}',NULL,NULL,NULL,NULL,NULL,'[]',112,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('p22','registrar','2026-12-14T01:00:00.000Z','教學評量開放到 **01/08（五）**，填完全部課程就能提早一天看到期末成績。填答不記名。',NULL,'{"at":"2027-01-08T17:00","end":null,"t":"教學評量截止"}',NULL,NULL,NULL,NULL,NULL,'[]',95,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('q1','hr','2026-12-24T07:00:00.000Z','### 年度休假請在月底前補登
115 年的休假要在 **12/31（四）** 前完成補登，逾期就無法保留。

兼任助理的差勤也在同一天截止。','{"g":["職"]}','{"at":"2026-12-31T17:00","end":null,"t":"休假補登截止"}',NULL,NULL,NULL,NULL,NULL,'[]',12,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('q2','acct','2026-12-23T02:00:00.000Z','### 年度關帳
115 年度經費報支收件到 **12/30（三）17:00**。

- 發票日期要在 12/31 以前
- 跨年度的計畫請先和主計室確認','{"g":["職"]}','{"at":"2026-12-30T17:00","end":null,"t":"經費報支收件截止"}',NULL,'年度經費報支收件到 12/30（三）17:00','2026-12-30',NULL,NULL,'[]',9,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('q3','counsel','2026-12-23T08:00:00.000Z','### 期末壓力大，可以來坐坐
**12/28（一）到 01/08（五）**，每天 12:10 到 13:20，學生活動中心 3 樓有熱茶、著色本和安靜的角落。

不用預約，想找人聊聊也可以傳訊息約初談。',NULL,'{"at":"2026-12-28T12:10","end":null,"t":"期末喘口氣開始"}',NULL,NULL,NULL,NULL,NULL,'[{"t":"期末喘口氣","d":"每天 12:10","c":"--cT","art":"cup"}]',134,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('q4','military','2026-12-22T01:30:00.000Z','### 寒假出國的役男請先申請
年滿 19 歲的役男，出國前要先完成申請。寒假要出國的同學請在 **01/08（五）** 前傳訊息，附上學號和出國日期。',NULL,'{"at":"2027-01-08T17:00","end":null,"t":"役男出國申請截止"}',NULL,NULL,NULL,NULL,NULL,'[]',21,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('q5','esho','2026-12-21T05:00:00.000Z','本學期最後一次實驗室廢液收運是 **01/12（二）10:00**，地點在親仁樓地下 1 樓。請先貼好標籤，寫上成分與系所。','{"g":["職"]}','{"at":"2027-01-12T10:00","end":null,"t":"實驗室廢液收運"}',NULL,NULL,NULL,NULL,NULL,'[]',8,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('q6','extcont','2026-12-20T02:00:00.000Z','### 春季學分班開放報名
護理、長照與健康管理共 **8 門課**，平日晚上和週六上課，報名到 **01/20（三）**。

沒有學生身分也可以報名，修畢後入學可以申請抵免。','{"g":["生","職","外"]}','{"at":"2027-01-20T17:00","end":null,"t":"學分班報名截止"}',NULL,NULL,NULL,NULL,NULL,'[{"t":"春季學分班","d":"報名到 01/20（三）","c":"--cY","art":"books"}]',37,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('q7','alumni','2026-12-19T02:00:00.000Z','### 校友回娘家，3/20 見
訂在 **03/20（六）10:00**，當天開放參觀技術教室，也有各屆同學會的場地。歡迎畢業的學長姐先登記。','{"g":["生","職","外"]}','{"at":"2027-03-20T10:00","end":null,"t":"校友回娘家"}',NULL,NULL,NULL,NULL,NULL,'[]',64,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('q8','acad','2026-12-18T01:00:00.000Z','### 來北護看看：招生參觀日
**01/16（六）09:30** 開放高中職學生與家長參觀，會介紹各學系、技術教室和宿舍。

1. 09:30 報到，行政大樓 1 樓
2. 10:00 學系介紹
3. 11:00 分組參觀','{"g":["生","職","外"]}','{"at":"2027-01-16T09:30","end":null,"t":"招生參觀日"}',NULL,NULL,NULL,NULL,'f-visit','[{"t":"招生參觀日","d":"01/16（六）09:30","c":"--cG2","art":"gate"}]',71,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('q9','plan','2026-12-17T03:00:00.000Z','國科會大專學生研究計畫，校內收件到 **01/25（一）17:00**。請指導老師先確認學生已完成線上資料。','{"g":["職"]}','{"at":"2027-01-25T17:00","end":null,"t":"大專生計畫收件截止"}',NULL,NULL,NULL,NULL,NULL,'[]',6,NULL,0);
INSERT OR IGNORE INTO posts("id","author","at","md","aud","ev","dl","pin","pin_end","link","form_id","att","likes0","fixed_at","pulled") VALUES('q10','pecexam','2026-12-21T01:00:00.000Z','### 四年級 OSCE 梯次公布
**01/13（三）** 上午與下午共四梯，請提早 20 分鐘到科技大樓 1 樓報到，穿實驗服並帶學生證。','{"g":["生","職"],"dept":"11","grade":4}','{"at":"2027-01-13T08:30","end":null,"t":"OSCE 測驗"}',NULL,NULL,NULL,NULL,NULL,'[]',55,NULL,0);
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00001','p1','demo.1','體育也要自己選嗎？','2026-12-25T01:14:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00002','p1','curri','二年級體育在初選第一天一起選，記得填三個志願。','2026-12-25T01:31:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00003','p1','demo.2','謝謝，去年第一天系統塞車，今年會分流嗎？','2026-12-25T02:02:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00004','p1','curri','會，二、三年級 09:00，一、四年級 13:00。','2026-12-25T02:20:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00005','p2','demo.25','去年超好看，今年一定去！','2026-12-24T10:41:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00006','p2','demo.4','可以一個人報名嗎？','2026-12-24T11:05:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00007','p2','ntunhs.dance','可以，Solo 限 90 秒。','2026-12-24T11:12:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00008','p3','demo.5','可以帶便當進去嗎？','2026-12-24T03:20:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00009','p3','library','一樓輕食區可以，自習區只能喝有蓋的飲料。','2026-12-24T03:35:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00010','p4','demo.3','可以借技術教室練習嗎？','2026-12-23T07:02:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00011','p4','nursing','可以，12/28 到 01/07 每天 17:40 到 20:20 開放，當天現場登記。','2026-12-23T07:40:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00012','p4','an.lin','感謝！','2026-12-23T08:11:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00013','p5','demo.2','二年級可以報名嗎？','2026-12-23T02:44:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00014','p5','ntunhs.hospital','可以，這學期正在修基護就符合條件。','2026-12-23T03:15:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00015','p6','demo.6','國際生也是同一個表單嗎？','2026-12-22T04:30:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00016','p6','dorm','同一個，備註填「國際生」就好。','2026-12-22T05:20:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00017','p7','demo.1','救星！','2026-12-24T13:15:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00018','p7','demo.3','可以幫室友拿嗎？','2026-12-24T13:40:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00019','p7','ntunhs.nsa','可以，報室友的學號就行。','2026-12-24T13:52:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00020','p8','demo.5','宿舍網路也會斷嗎？','2026-12-22T08:45:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00021','p8','itnet','會，預計 10:00 前先恢復宿舍。','2026-12-22T09:01:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00022','p9','demo.4','打完可以上體育課嗎？','2026-12-21T03:00:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00023','p9','health','當天建議休息，隔天沒有不舒服就可以。','2026-12-21T03:18:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00024','p10','demo.2','還有名額嗎？','2026-12-21T08:10:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00025','p10','career','還有 5 個。','2026-12-21T08:22:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00026','p11','demo.25','孤勇者！','2026-12-23T12:14:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00027','p11','demo.6','想聽慢歌','2026-12-23T12:33:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00028','p11','ntunhs.guitar','收到，慢歌會排在最後一段。','2026-12-23T13:00:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00029','p12','demo.3','週末真的沒東西吃','2026-12-20T04:30:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00030','p12','demo.4','希望素食多一點','2026-12-20T05:12:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00031','p12','ntunhs.union','兩點都會帶進會議。','2026-12-20T06:00:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00032','p13','demo.5','早八會大排長龍吧','2026-12-21T01:10:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00033','p13','general','08:00 到 08:20 會有人在一樓引導分流。','2026-12-21T01:40:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00034','p14','demo.6','講習要預約嗎？','2026-12-19T02:00:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00035','p14','pevenue','不用，直接到現場。','2026-12-19T02:12:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00036','p15','demo.1','可以只去週四嗎？','2026-12-22T02:25:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00037','p15','ntunhs.care','可以，報名時註明就好。','2026-12-22T03:00:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00038','p16','demo.2','下雨會取消嗎？','2026-12-20T12:00:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00039','p16','ntunhs.hike','前一天 20:00 會在這裡公布。','2026-12-20T12:16:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00040','p17','demo.4','英文成績要多少？','2026-12-18T07:00:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00041','p17','intl','各校不同，說明會會發比較表。','2026-12-18T07:20:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00042','p18','demo.25','會有校園論壇的組別嗎？','2026-12-22T05:50:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00043','p18','im','有，第三組。','2026-12-22T06:10:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00044','p19','demo.3','有經驗限制嗎？','2026-12-17T10:40:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00045','p19','ntunhs.service','沒有，會先一起受訓。','2026-12-17T11:00:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00046','p20','demo.1','可以線上預約嗎？','2026-12-16T02:30:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00047','p20','library','可以，到館會傳訊息通知。','2026-12-16T02:41:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00048','p21','demo.6','戶籍謄本要幾個月內的？','2026-12-15T01:30:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00049','p21','life','三個月內。','2026-12-15T01:48:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00050','p22','demo.2','實習課也要填嗎？','2026-12-14T02:10:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00051','p22','registrar','要，實習課的題目比較少。','2026-12-14T02:24:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00052','q2','fang','計畫結束日在 01/31 的呢？','2026-12-23T03:20:00.000Z');
INSERT OR IGNORE INTO comments("id","post_id","author","body","at") VALUES('c00053','q2','acct','照計畫期程報支，不受這次關帳影響。','2026-12-23T03:45:00.000Z');
INSERT OR IGNORE INTO likes("post_id","account_id") VALUES('p1','an.lin');
INSERT OR IGNORE INTO saves("post_id","account_id") VALUES('p2','an.lin');
INSERT OR IGNORE INTO marks("post_id","account_id") VALUES('p1','an.lin');
INSERT OR IGNORE INTO marks("post_id","account_id") VALUES('p4','an.lin');
INSERT OR IGNORE INTO marks("post_id","account_id") VALUES('p6','an.lin');
INSERT OR IGNORE INTO marks("post_id","account_id") VALUES('p9','an.lin');
INSERT OR IGNORE INTO follows("account_id","source") VALUES('an.lin','registrar');
INSERT OR IGNORE INTO follows("account_id","source") VALUES('an.lin','curri');
INSERT OR IGNORE INTO follows("account_id","source") VALUES('an.lin','library');
INSERT OR IGNORE INTO follows("account_id","source") VALUES('an.lin','nursing');
INSERT OR IGNORE INTO follows("account_id","source") VALUES('an.lin','ntunhs.nsa');
INSERT OR IGNORE INTO follows("account_id","source") VALUES('an.lin','ntunhs.dance');
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('t00054','an.lin','ntunhs.dance','p2','2026-12-25T01:20:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('t00059','an.lin','demo.1',NULL,'2026-12-25T13:10:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('t00066','an.lin','reg',NULL,'2026-12-24T01:15:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('t00071','an.lin','library',NULL,'2026-12-23T08:31:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('t00075','an.lin','ntunhs.nsa','p7','2026-12-24T13:56:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('t00079','an.lin','demo.26',NULL,'2026-12-22T12:05:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('t00084','an.lin','health','p9','2026-12-21T04:02:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('t00087','an.lin','ntunhs.hospital','p5','2026-12-23T06:05:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('t00091','an.lin','itnet',NULL,'2026-12-19T01:40:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('t00095','curri','fang',NULL,'2026-12-23T07:02:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('t00098','demo.27','fang',NULL,'2026-12-25T02:15:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('t00100','fang','wu.t',NULL,'2026-12-24T08:45:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('t00103','demo.4','ntunhs.dance',NULL,'2026-12-25T02:40:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('t00107','demo.25','ntunhs.dance',NULL,'2026-12-24T12:15:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('t00110','demo.5','reg',NULL,'2026-12-22T03:05:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('t00113','curri','demo.6',NULL,'2026-12-25T01:50:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('t00115','curri','demo.28',NULL,'2026-12-25T01:40:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-registrar-0','demo.28','registrar',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-acad-0','acad','demo.2',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-acad-1','acad','demo.28',NULL,'2026-12-23T05:52:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-teachdev-0','demo.28','teachdev',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-teachdev-1','demo.5','teachdev',NULL,'2026-12-23T05:52:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-affairs-0','affairs','demo.5',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-life-0','demo.4','life',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-life-1','demo.2','life',NULL,'2026-12-23T05:52:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-club-0','club','demo.2',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-career-0','career','demo.6',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-evening-0','demo.5','evening',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-dorm-0','demo.4','dorm',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-health-0','demo.2','health',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-health-1','demo.6','health',NULL,'2026-12-23T05:52:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-counsel-0','counsel','demo.6',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-counsel-1','counsel','demo.5',NULL,'2026-12-23T05:52:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-general-0','demo.5','general',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-docs-0','demo.28','docs',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-affairsv-0','affairsv','demo.28',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-cashier-0','cashier','demo.6',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-build-0','build','demo.28',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-asset-0','asset','demo.28',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-rnd-0','demo.28','rnd',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-plan-0','demo.28','plan',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-coop-0','coop','demo.28',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-intl-0','demo.4','intl',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-intl-1','demo.2','intl',NULL,'2026-12-23T05:52:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-ifp-0','demo.2','ifp',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-hcare-0','demo.28','hcare',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-incub-0','demo.5','incub',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-cc-0','cc','demo.4',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-itteach-0','demo.2','itteach',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-itsys-0','demo.28','itsys',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-itnet-0','demo.5','itnet',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-library-0','demo.4','library',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-libacq-0','demo.2','libacq',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-libcirc-0','demo.6','libcirc',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-libinfo-0','demo.5','libinfo',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-sec-0','demo.28','sec',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-alumni-0','alumni','demo.28',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-hr-0','demo.28','hr',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-acct-0','acct','demo.28',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-pe-0','demo.4','pe',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-peact-0','demo.2','peact',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-pevenue-0','demo.6','pevenue',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-military-0','demo.5','military',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-esho-0','demo.4','esho',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-ext-0','demo.28','ext',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-extcont-0','demo.28','extcont',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-extserv-0','demo.28','extserv',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-pec-0','demo.4','pec',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-pecexam-0','demo.2','pecexam',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-pecadm-0','demo.6','pecadm',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-ir-0','demo.28','ir',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-president-0','demo.4','president',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO threads("id","a","b","post_id","last_at","moved_to") VALUES('td-vp-0','demo.28','vp',NULL,'2026-12-25T01:30:00.000Z',NULL);
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00055','t00054','ntunhs.dance','哈囉！想上台的話，填下面的報名卡就好。','[]',NULL,'2026-12-24T10:52:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00056','t00054','an.lin','','[]','f-dance','2026-12-24T10:52:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00057','t00054','an.lin','請問彩排要自備音源嗎？','[]',NULL,'2026-12-25T01:12:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00058','t00054','ntunhs.dance','不用，音控會統一準備。報名時寫清楚歌名就可以。','[]',NULL,'2026-12-25T01:20:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00060','t00059','an.lin','你下學期想怎麼排？','[]',NULL,'2026-12-24T12:10:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00061','t00059','demo.1','115-2 的課還沒公布，我先用這學期的課排了一版，早八都避開了','[]',NULL,'2026-12-24T12:18:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00062','t00059','demo.1','課表的連結我開好分享了，打開可以先預覽，不會動到你的課表','[]',NULL,'2026-12-24T12:20:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00063','t00059','an.lin','週二空一整天也太爽','[]',NULL,'2026-12-24T12:25:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00064','t00059','demo.1','對啊，你存一份去改，我們湊同一班','[]',NULL,'2026-12-24T12:27:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00065','t00059','demo.1','我把營養學報告整理好了，你看一下：

- [x] 熱量計算
- [x] 菜單設計
- [ ] 簡報

**1/3（日）**前給我意見就好','[]',NULL,'2026-12-25T13:10:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00067','t00066','an.lin','您好，我想抵免一年級的資訊素養，要準備什麼？','[]',NULL,'2026-12-23T02:05:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00068','t00066','reg','您好，請準備原校成績單正本和課程大綱，01/05（二）前交到註冊組窗口。','[]',NULL,'2026-12-23T03:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00069','t00066','an.lin','大綱可以用網頁印出來的嗎？','[]',NULL,'2026-12-23T03:42:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00070','t00066','reg','可以，請讓原校系辦蓋章。','[]',NULL,'2026-12-24T01:15:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00072','t00071','library','你預約的《基護技術圖解》已到館，保留到 12/30（三）。','[]',NULL,'2026-12-23T08:00:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00073','t00071','an.lin','可以請同學代領嗎？','[]',NULL,'2026-12-23T08:20:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00074','t00071','library','可以，請同學帶你的學生證到一樓櫃台。','[]',NULL,'2026-12-23T08:31:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00076','t00075','an.lin','想登記一份考前整理，週一中午有課拿不到','[]',NULL,'2026-12-24T13:33:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00077','t00075','ntunhs.nsa','幫你留了！週三 12:10 前到系學會辦公室拿。','[]',NULL,'2026-12-24T13:55:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00078','t00075','an.lin','太好了，謝謝','[]',NULL,'2026-12-24T13:56:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00080','t00079','demo.26','周允恩：換藥影片我拍好了，大家看一下順序','[]',NULL,'2026-12-22T11:40:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00081','t00079','demo.26','王子瑜：我覺得第三步太快','[]',NULL,'2026-12-22T11:52:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00082','t00079','an.lin','我週二晚上可以借技術教室重練','[]',NULL,'2026-12-22T12:03:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00083','t00079','demo.26','周允恩：好，17:40 S401 見','[]',NULL,'2026-12-22T12:05:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00085','t00084','health','這是流感疫苗的預約卡，填完就完成預約。','[]',NULL,'2026-12-21T04:02:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00086','t00084','an.lin','','[]','f-health','2026-12-21T04:02:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00088','t00087','an.lin','想請問見習會排大夜班嗎？','[]',NULL,'2026-12-23T05:10:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00089','t00087','ntunhs.hospital','不會，見習時間都是 08:00 到 16:00。','[]',NULL,'2026-12-23T06:05:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00090','t00087','an.lin','','[]','f-hospital','2026-12-23T06:05:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00092','t00091','an.lin','宿舍 302 的無線網路一直斷線','[]',NULL,'2026-12-18T13:15:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00093','t00091','itnet','已重新啟動該樓層的基地台，請再試一次。','[]',NULL,'2026-12-19T01:05:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00094','t00091','an.lin','恢復了，謝謝','[]',NULL,'2026-12-19T01:40:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00096','t00095','fang','病理學 1/11 想調到 1/13，怎麼送？','[]',NULL,'2026-12-23T06:10:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00097','t00095','curri','請送調課單，核准後系統會通知修課學生。','[]',NULL,'2026-12-23T07:02:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00099','t00098','demo.27','老師好，期末考範圍包含腫瘤那一章嗎？','[]',NULL,'2026-12-25T02:15:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00101','t00100','fang','第 16 週的講義麻煩放到教材，**週一早上**公開。','[]',NULL,'2026-12-24T08:20:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00102','t00100','wu.t','好，也會一起放練習題：

1. 心肌梗塞
2. 動脈粥狀硬化','[]',NULL,'2026-12-24T08:45:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00104','t00103','demo.4','想報 Solo，歌還沒決定可以先報名嗎？','[]',NULL,'2026-12-24T11:20:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00105','t00103','ntunhs.dance','可以，歌單 12/31 前補給我們就好。','[]',NULL,'2026-12-24T11:26:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00106','t00103','demo.4','好，我這週決定','[]',NULL,'2026-12-25T02:40:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00108','t00107','demo.25','成果展要買票嗎？','[]',NULL,'2026-12-24T12:02:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00109','t00107','ntunhs.dance','免費入場，18:10 開放進場。','[]',NULL,'2026-12-24T12:15:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00111','t00110','demo.5','在學證明英文版要等多久？','[]',NULL,'2026-12-22T02:12:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00112','t00110','reg','申請後兩個工作天，可以到一樓自動繳費機列印。','[]',NULL,'2026-12-22T03:05:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00114','t00113','demo.6','輔系的課初選選得到嗎？','[]',NULL,'2026-12-25T01:50:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00116','t00115','demo.28','病理學護四二Ａ 的教室要從 G302 改到 G305，麻煩更新。','[]',NULL,'2026-12-25T01:40:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00118','t00100','fang','第 16 週的講義麻煩放到教材，**週一早上**公開。','[]',NULL,'2026-12-24T08:20:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00119','t00100','wu.t','好，也會一起放練習題。','[]',NULL,'2026-12-24T08:45:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('g00120','t00100','fang','謝謝！','[]',NULL,'2026-12-24T09:02:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gplan1','t00059','demo.1','demoshare115peiqing','[]',NULL,'2026-12-23T12:10:00.000Z','plan','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-registrar-00','td-registrar-0','demo.28','您好，想問教務規章與教務會議，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-acad-00','td-acad-0','demo.2','您好，想問學位論文與學位考試，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-acad-10','td-acad-1','demo.28','請問招生考試試務要準備什麼？','[]',NULL,'2026-12-23T03:20:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-acad-11','td-acad-1','acad','要準備簡章規定的文件，各管道簡章與日期公布在招生公告。','[]',NULL,'2026-12-23T05:40:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-acad-12','td-acad-1','demo.28','了解，謝謝！','[]',NULL,'2026-12-23T05:52:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-teachdev-00','td-teachdev-0','demo.28','您好，想問教師研習與教學助理，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-teachdev-10','td-teachdev-1','demo.5','請問學習輔導與自主學習要準備什麼？','[]',NULL,'2026-12-23T03:20:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-teachdev-11','td-teachdev-1','teachdev','要準備學生證，選科目後登記課業輔導時段。','[]',NULL,'2026-12-23T05:40:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-teachdev-12','td-teachdev-1','demo.5','了解，謝謝！','[]',NULL,'2026-12-23T05:52:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-affairs-00','td-affairs-0','demo.5','您好，想問校園生活意見反映，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-life-00','td-life-0','demo.4','您好，想問請假，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-life-10','td-life-1','demo.2','請問獎助學金與就學貸款要準備什麼？','[]',NULL,'2026-12-23T03:20:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-life-11','td-life-1','life','要準備戶籍謄本、成績單，線上填資料後，把文件交到窗口。','[]',NULL,'2026-12-23T05:40:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-life-12','td-life-1','demo.2','了解，謝謝！','[]',NULL,'2026-12-23T05:52:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-club-00','td-club-0','demo.2','您好，想問社團活動與場地借用，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-career-00','td-career-0','demo.6','您好，想問實習、履歷與徵才，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-evening-00','td-evening-0','demo.5','您好，想問進修部學生夜間服務，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-dorm-00','td-dorm-0','demo.4','您好，想問寒暑假與學期住宿，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-health-00','td-health-0','demo.2','您好，想問看病、受傷與疫苗，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-health-10','td-health-1','demo.6','請問新生健康檢查要準備什麼？','[]',NULL,'2026-12-23T03:20:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-health-11','td-health-1','health','要準備三個月內的體檢報告，依系所梯次受檢，也可以交醫院報告。','[]',NULL,'2026-12-23T05:40:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-health-12','td-health-1','demo.6','了解，謝謝！','[]',NULL,'2026-12-23T05:52:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-counsel-00','td-counsel-0','demo.6','您好，想問心理諮商，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-counsel-10','td-counsel-1','demo.5','請問資源教室要準備什麼？','[]',NULL,'2026-12-23T03:20:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-counsel-11','td-counsel-1','counsel','要準備鑑定證明，身心障礙學生可申請課業與考試協助。','[]',NULL,'2026-12-23T05:40:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-counsel-12','td-counsel-1','demo.5','了解，謝謝！','[]',NULL,'2026-12-23T05:52:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-general-00','td-general-0','demo.5','您好，想問校園報修，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-docs-00','td-docs-0','demo.28','您好，想問公文收發與用印，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-affairsv-00','td-affairsv-0','demo.28','您好，想問場地、車輛與採購，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-cashier-00','td-cashier-0','demo.6','您好，想問繳費、退費與領款，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-build-00','td-build-0','demo.28','您好，想問房舍水電修繕與工程，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-asset-00','td-asset-0','demo.28','您好，想問財產與場館租借，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-rnd-00','td-rnd-0','demo.28','您好，想問研究獎勵與校內補助，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-plan-00','td-plan-0','demo.28','您好，想問國科會與政府計畫申請，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-coop-00','td-coop-0','demo.28','您好，想問產學合作與專利，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-intl-00','td-intl-0','demo.4','您好，想問交換與短期研修，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-intl-10','td-intl-1','demo.2','請問境外學生生活協助要準備什麼？','[]',NULL,'2026-12-23T03:20:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-intl-11','td-intl-1','intl','要準備護照、居留證，居留證、工作證、保險都可以傳訊息預約。','[]',NULL,'2026-12-23T05:40:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-intl-12','td-intl-1','demo.2','了解，謝謝！','[]',NULL,'2026-12-23T05:52:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-ifp-00','td-ifp-0','demo.2','您好，想問華語先修課程，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-hcare-00','td-hcare-0','demo.28','您好，想問健康照護產品試用與驗證，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-incub-00','td-incub-0','demo.5','您好，想問創業輔導與進駐，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-cc-00','td-cc-0','demo.4','您好，想問資訊服務總窗口，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-itteach-00','td-itteach-0','demo.2','您好，想問電腦教室、iClass 與教學軟體，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-itsys-00','td-itsys-0','demo.28','您好，想問校務系統問題與需求，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-itnet-00','td-itnet-0','demo.5','您好，想問網路、信箱與單一登入，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-library-00','td-library-0','demo.4','您好，想問館內空間與開放時間，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-libacq-00','td-libacq-0','demo.2','您好，想問推薦購書與期刊，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-libcirc-00','td-libcirc-0','demo.6','您好，想問借書、續借與預約，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-libinfo-00','td-libinfo-0','demo.5','您好，想問電子資源與論文利用課程，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-sec-00','td-sec-0','demo.28','您好，想問校務會議、公關與個資，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-alumni-00','td-alumni-0','demo.28','您好，想問校友證與校友活動，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-hr-00','td-hr-0','demo.28','您好，想問差勤、聘任與教職員福利，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-acct-00','td-acct-0','demo.28','您好，想問經費報支與預算，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-pe-00','td-pe-0','demo.4','您好，想問體育課與運動代表隊，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-peact-00','td-peact-0','demo.2','您好，想問運動會與體育活動報名，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-pevenue-00','td-pevenue-0','demo.6','您好，想問球場、重訓室與器材借用，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-military-00','td-military-0','demo.5','您好，想問兵役緩徵與校園安全，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-esho-00','td-esho-0','demo.4','您好，想問實驗室安全與廢棄物，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-ext-00','td-ext-0','demo.28','您好，想問推廣教育總窗口，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-extcont-00','td-extcont-0','demo.28','您好，想問學分班報名，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-extserv-00','td-extserv-0','demo.28','您好，想問訓練班與委辦課程，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-pec-00','td-pec-0','demo.4','您好，想問技能鑑定總窗口，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-pecexam-00','td-pecexam-0','demo.2','您好，想問OSCE 與臨床技能測驗，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-pecadm-00','td-pecadm-0','demo.6','您好，想問鑑定報名與考場借用，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-ir-00','td-ir-0','demo.28','您好，想問校務資料分析與問卷，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-president-00','td-president-0','demo.4','您好，想問校長信箱與會面，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO messages("id","thread_id","sender","body","att","form_id","at","kind","note") VALUES('gd-vp-00','td-vp-0','demo.28','您好，想問跨單位協調事項，我可以今天過去嗎？','[]',NULL,'2026-12-25T01:30:00.000Z','','');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-acad-1','acad','2026-12-24T01:00:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-teachdev-1','teachdev','2026-12-24T01:00:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-life-1','life','2026-12-24T01:00:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-health-1','health','2026-12-24T01:00:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-counsel-1','counsel','2026-12-24T01:00:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-intl-1','intl','2026-12-24T01:00:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00054','an.lin','2026-12-25T01:12:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00054','ntunhs.dance','2026-12-25T01:20:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00059','an.lin','2026-12-24T12:25:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00059','demo.1','2026-12-25T13:10:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00066','an.lin','2026-12-23T03:42:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00066','reg','2026-12-24T01:15:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00071','an.lin','2026-12-23T08:20:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00071','library','2026-12-23T08:31:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00075','an.lin','2026-12-24T13:56:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00075','ntunhs.nsa','2026-12-24T13:55:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00079','an.lin','2026-12-22T12:03:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00079','demo.26','2026-12-22T12:05:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00084','an.lin','2026-12-21T04:02:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00084','health','2026-12-21T04:02:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00087','an.lin','2026-12-23T06:05:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00087','ntunhs.hospital','2026-12-23T06:05:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00091','an.lin','2026-12-19T01:40:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00091','itnet','2026-12-19T01:05:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00095','curri','2026-12-23T07:02:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00095','fang','2026-12-23T06:10:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00098','demo.27','2026-12-25T02:15:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00100','fang','2026-12-24T09:02:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00100','wu.t','2026-12-24T08:45:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00103','demo.4','2026-12-25T02:40:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00103','ntunhs.dance','2026-12-24T11:26:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00107','demo.25','2026-12-24T12:02:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00107','ntunhs.dance','2026-12-24T12:15:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00110','demo.5','2026-12-22T02:12:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00110','reg','2026-12-22T03:05:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00113','demo.6','2026-12-25T01:50:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('t00115','demo.28','2026-12-25T01:40:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-acad-0','demo.2','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-acad-1','demo.28','2026-12-23T05:52:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-acct-0','demo.28','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-affairs-0','demo.5','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-affairsv-0','demo.28','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-alumni-0','demo.28','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-asset-0','demo.28','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-build-0','demo.28','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-career-0','demo.6','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-cashier-0','demo.6','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-cc-0','demo.4','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-club-0','demo.2','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-coop-0','demo.28','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-counsel-0','demo.6','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-counsel-1','demo.5','2026-12-23T05:52:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-docs-0','demo.28','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-dorm-0','demo.4','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-esho-0','demo.4','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-evening-0','demo.5','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-ext-0','demo.28','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-extcont-0','demo.28','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-extserv-0','demo.28','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-general-0','demo.5','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-hcare-0','demo.28','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-health-0','demo.2','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-health-1','demo.6','2026-12-23T05:52:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-hr-0','demo.28','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-ifp-0','demo.2','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-incub-0','demo.5','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-intl-0','demo.4','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-intl-1','demo.2','2026-12-23T05:52:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-ir-0','demo.28','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-itnet-0','demo.5','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-itsys-0','demo.28','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-itteach-0','demo.2','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-libacq-0','demo.2','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-libcirc-0','demo.6','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-libinfo-0','demo.5','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-library-0','demo.4','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-life-0','demo.4','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-life-1','demo.2','2026-12-23T05:52:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-military-0','demo.5','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-pe-0','demo.4','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-peact-0','demo.2','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-pec-0','demo.4','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-pecadm-0','demo.6','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-pecexam-0','demo.2','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-pevenue-0','demo.6','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-plan-0','demo.28','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-president-0','demo.4','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-registrar-0','demo.28','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-rnd-0','demo.28','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-sec-0','demo.28','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-teachdev-0','demo.28','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-teachdev-1','demo.5','2026-12-23T05:52:00.000Z');
INSERT OR IGNORE INTO reads("thread_id","account_id","last_read") VALUES('td-vp-0','demo.28','2026-12-25T01:30:00.000Z');
INSERT OR IGNORE INTO materials("id","cls","owner","private","title","md","att","at","open_on","week","gone") VALUES('mt00125','111400049012A0','wu.t',0,'心血管疾病','### 這週重點
- 動脈粥狀硬化的形成過程
- 心絞痛和心肌梗塞的差別

上課前請先看完影片，會抽問。','[{"name":"ch12_心血管疾病.pdf","size":3801088,"type":"application/pdf"},{"name":"動脈粥狀硬化_6分鐘.mp4","size":45088768,"type":"video/mp4"}]','2026-12-25T00:00:00.000Z',NULL,16,NULL);
INSERT OR IGNORE INTO materials("id","cls","owner","private","title","md","att","at","open_on","week","gone") VALUES('mt00126','111400049012A0','wu.t',0,'練習題與解答','解答會在 1/4 公開。','[{"name":"ch12_練習題.pdf","size":412000,"type":"application/pdf"}]','2026-12-25T00:02:00.000Z','2027-01-04',16,NULL);
INSERT OR IGNORE INTO materials("id","cls","owner","private","title","md","att","at","open_on","week","gone") VALUES('mt00127','111400049012A0','fang',0,'腫瘤','| | 良性 | 惡性 |
| --- | --- | --- |
| 生長 | 慢 | 快 |
| 轉移 | 不會 | 會 |

講義 p.112 的圖有更新，請重新下載。','[{"name":"ch11_腫瘤_更新版.pdf","size":5242880,"type":"application/pdf"}]','2026-12-21T01:40:00.000Z',NULL,15,NULL);
INSERT OR IGNORE INTO materials("id","cls","owner","private","title","md","att","at","open_on","week","gone") VALUES('mt00128','111400049012A0','fang',0,'發炎與修復','','[{"name":"ch3_發炎與修復.pptx","size":9437184,"type":"application/octet-stream"},{"name":"課堂錄音.mp3","size":28311552,"type":"audio/mpeg"}]','2026-12-07T04:10:00.000Z',NULL,13,NULL);
INSERT OR IGNORE INTO materials("id","cls","owner","private","title","md","att","at","open_on","week","gone") VALUES('mt00129','111400049012A0','fang',0,'期末考範圍與格式','第 10 到 17 週，選擇 60 題、簡答 4 題。

> 1/11（一）3–4 節，帶學生證。','[]','2026-12-21T03:58:00.000Z',NULL,0,NULL);
INSERT OR IGNORE INTO materials("id","cls","owner","private","title","md","att","at","open_on","week","gone") VALUES('mt00130','111400049012B0','fang',0,'心血管疾病','','[{"name":"ch12_心血管疾病.pdf","size":3801088,"type":"application/pdf"}]','2026-12-25T00:00:00.000Z',NULL,16,NULL);
INSERT OR IGNORE INTO materials("id","cls","owner","private","title","md","att","at","open_on","week","gone") VALUES('mt00131','111400050012A0','fang',0,'抗高血壓藥','五大類的比較表在第 6 頁，給藥前要量的數值會考。','[{"name":"week14_抗高血壓藥.pdf","size":2202009,"type":"application/pdf"}]','2026-12-14T00:30:00.000Z',NULL,14,NULL);
INSERT OR IGNORE INTO materials("id","cls","owner","private","title","md","att","at","open_on","week","gone") VALUES('mt00132','111400394012A0','fang',0,'技術考流程','1. 核對醫囑和病人身分
2. 洗手、準備用物
3. 打開換藥包
4. 由內往外消毒
5. 覆蓋敷料，寫上日期

練習教室 S401，平日開到 20:00。','[{"name":"換藥示範.mp4","size":88080384,"type":"video/mp4"},{"name":"評分表.pdf","size":184320,"type":"application/pdf"}]','2026-12-22T02:15:00.000Z',NULL,0,NULL);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dance-1','f-dance','demo.1','{"q1":"Waacking","q2":"個人","q7":"Smoke，Dynamic Duo"}','2026-12-20T07:39:00.000Z','2026-12-20T07:39:00.000Z','已錄取','','{"name":"陳沛晴","sid":"11432007","dept":"護理系二年級","tel":""}',1,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dance-2','f-dance','demo.2','{"q1":"Breaking","q2":"團體","q4":"7","q5":"王子瑜 11432022\n張以寧 11432031","q7":"派對動物，五月天","q8":"成果展音樂.mp3"}','2026-12-20T11:13:00.000Z','2026-12-20T11:13:00.000Z','已錄取','','{"name":"周允恩","sid":"11432015","dept":"護理系二年級","tel":""}',2,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dance-3','f-dance','demo.3','{"q1":"Locking 二人組","q2":"團體","q4":"3","q5":"王子瑜 11432022\n張以寧 11432031","q7":"孤勇者，陳奕迅"}','2026-12-21T04:46:00.000Z','2026-12-21T04:46:00.000Z','已錄取','','{"name":"王子瑜","sid":"11432022","dept":"護理系二年級","tel":""}',3,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dance-4','f-dance','demo.4','{"q1":"Waacking","q2":"個人","q7":"Super Shy，NewJeans","q8":"成果展音樂.mp3"}','2026-12-21T08:20:00.000Z','2026-12-21T08:20:00.000Z','已錄取','','{"name":"黃柏睿","sid":"11422017","dept":"資訊管理系二年級","tel":""}',4,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dance-5','f-dance','demo.5','{"q1":"Breaking","q2":"團體","q4":"7","q5":"王子瑜 11432022\n張以寧 11432031","q7":"Bang Bang Bang，BIGBANG"}','2026-12-22T01:53:00.000Z','2026-12-22T01:53:00.000Z','已錄取','','{"name":"許語彤","sid":"11424009","dept":"長期照護系二年級","tel":""}',5,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dance-6','f-dance','demo.6','{"q1":"Locking 二人組","q2":"團體","q4":"3","q5":"王子瑜 11432022\n張以寧 11432031","q7":"Smoke，Dynamic Duo","q8":"成果展音樂.mp3"}','2026-12-22T05:27:00.000Z','2026-12-22T05:27:00.000Z','已錄取','','{"name":"吳冠廷","sid":"11332044","dept":"運動保健系三年級","tel":""}',6,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dance-7','f-dance','demo.7','{"q1":"Waacking","q2":"個人","q7":"派對動物，五月天"}','2026-12-23T09:01:00.000Z','2026-12-23T09:01:00.000Z','待確認','','{"name":"張以寧","sid":"11432031","dept":"護理系二年級","tel":""}',7,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dance-8','f-dance','demo.8','{"q1":"Breaking","q2":"團體","q4":"7","q5":"王子瑜 11432022\n張以寧 11432031","q7":"孤勇者，陳奕迅","q8":"成果展音樂.mp3"}','2026-12-23T02:34:00.000Z','2026-12-23T02:34:00.000Z','待確認','','{"name":"李承翰","sid":"11332012","dept":"護理系三年級","tel":""}',8,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dance-9','f-dance','demo.9','{"q1":"Locking 二人組","q2":"團體","q4":"3","q5":"王子瑜 11432022\n張以寧 11432031","q7":"Super Shy，NewJeans"}','2026-12-24T06:08:00.000Z','2026-12-24T06:08:00.000Z','待確認','','{"name":"蔡昀蓁","sid":"11531008","dept":"嬰幼兒保育系一年級","tel":""}',9,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dance-10','f-dance','demo.10','{"q1":"Waacking","q2":"個人","q7":"Bang Bang Bang，BIGBANG","q8":"成果展音樂.mp3"}','2026-12-24T10:41:00.000Z','2026-12-24T10:41:00.000Z','待確認','','{"name":"鄭宇恩","sid":"11423026","dept":"休閒產業與健康促進系二年級","tel":""}',10,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dance-11','f-dance','demo.11','{"q1":"Breaking","q2":"團體","q4":"7","q5":"王子瑜 11432022\n張以寧 11432031","q7":"Smoke，Dynamic Duo"}','2026-12-25T03:15:00.000Z','2026-12-25T03:15:00.000Z','待確認','','{"name":"劉品妤","sid":"11432040","dept":"護理系二年級","tel":""}',11,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-hospital-1','f-hospital','demo.1','{"q9":"內科病房","q10":"已修畢","q12":"想知道復健病房和內科的差別","q13":"同意"}','2026-12-20T07:39:00.000Z','2026-12-20T07:39:00.000Z','待審核','','{"name":"陳沛晴","sid":"11432007","dept":"護理系二年級","tel":""}',1,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-hospital-2','f-hospital','demo.2','{"q9":"都可以","q10":"正在修","q11":"X光報告.pdf","q12":"想知道復健病房和內科的差別","q13":"同意"}','2026-12-20T11:13:00.000Z','2026-12-20T11:13:00.000Z','待審核','','{"name":"周允恩","sid":"11432015","dept":"護理系二年級","tel":""}',2,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-hospital-3','f-hospital','demo.3','{"q9":"復健病房","q10":"正在修","q11":"X光報告.pdf","q12":"想知道復健病房和內科的差別","q13":"同意"}','2026-12-20T04:46:00.000Z','2026-12-20T04:46:00.000Z','待審核','','{"name":"王子瑜","sid":"11432022","dept":"護理系二年級","tel":""}',3,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-hospital-4','f-hospital','demo.7','{"q9":"內科病房","q10":"正在修","q12":"想知道復健病房和內科的差別","q13":"同意"}','2026-12-21T08:20:00.000Z','2026-12-21T08:20:00.000Z','待審核','','{"name":"張以寧","sid":"11432031","dept":"護理系二年級","tel":""}',4,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-hospital-5','f-hospital','demo.8','{"q9":"都可以","q10":"已修畢","q11":"X光報告.pdf","q12":"想知道復健病房和內科的差別","q13":"同意"}','2026-12-21T01:53:00.000Z','2026-12-21T01:53:00.000Z','待審核','','{"name":"李承翰","sid":"11332012","dept":"護理系三年級","tel":""}',5,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-hospital-6','f-hospital','demo.11','{"q9":"復健病房","q10":"正在修","q11":"X光報告.pdf","q12":"想知道復健病房和內科的差別","q13":"同意"}','2026-12-21T05:27:00.000Z','2026-12-21T05:27:00.000Z','待審核','','{"name":"劉品妤","sid":"11432040","dept":"護理系二年級","tel":""}',6,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-hospital-7','f-hospital','demo.15','{"q9":"內科病房","q10":"正在修","q12":"想知道復健病房和內科的差別","q13":"同意"}','2026-12-22T09:01:00.000Z','2026-12-22T09:01:00.000Z','待審核','','{"name":"曾子芸","sid":"11532055","dept":"護理系一年級","tel":""}',7,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-hospital-8','f-hospital','demo.17','{"q9":"都可以","q10":"正在修","q11":"X光報告.pdf","q12":"想知道復健病房和內科的差別","q13":"同意"}','2026-12-22T02:34:00.000Z','2026-12-22T02:34:00.000Z','待審核','','{"name":"賴冠宇","sid":"11432046","dept":"護理系二年級","tel":""}',8,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-hospital-9','f-hospital','demo.19','{"q9":"復健病房","q10":"已修畢","q11":"X光報告.pdf","q12":"想知道復健病房和內科的差別","q13":"同意"}','2026-12-22T06:08:00.000Z','2026-12-22T06:08:00.000Z','待審核','','{"name":"高子晴","sid":"11532061","dept":"護理系一年級","tel":""}',9,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-hospital-10','f-hospital','demo.20','{"q9":"內科病房","q10":"正在修","q12":"想知道復健病房和內科的差別","q13":"同意"}','2026-12-23T10:41:00.000Z','2026-12-23T10:41:00.000Z','待審核','','{"name":"徐浩恩","sid":"11332050","dept":"護理系三年級","tel":""}',10,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-hospital-11','f-hospital','demo.22','{"q9":"都可以","q10":"正在修","q11":"X光報告.pdf","q12":"想知道復健病房和內科的差別","q13":"同意"}','2026-12-23T03:15:00.000Z','2026-12-23T03:15:00.000Z','待審核','','{"name":"阮氏香","sid":"11432090","dept":"護理系二年級","tel":""}',11,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-hospital-12','f-hospital','demo.1','{"q9":"復健病房","q10":"正在修","q11":"X光報告.pdf","q12":"想知道復健病房和內科的差別","q13":"同意"}','2026-12-23T07:48:00.000Z','2026-12-23T07:48:00.000Z','待審核','','{"name":"陳沛晴","sid":"11432007","dept":"護理系二年級","tel":""}',12,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-hospital-13','f-hospital','demo.2','{"q9":"內科病房","q10":"已修畢","q12":"想知道復健病房和內科的差別","q13":"同意"}','2026-12-24T11:22:00.000Z','2026-12-24T11:22:00.000Z','待審核','','{"name":"周允恩","sid":"11432015","dept":"護理系二年級","tel":""}',13,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-hospital-14','f-hospital','demo.3','{"q9":"都可以","q10":"正在修","q11":"X光報告.pdf","q12":"想知道復健病房和內科的差別","q13":"同意"}','2026-12-24T04:55:00.000Z','2026-12-24T04:55:00.000Z','待審核','','{"name":"王子瑜","sid":"11432022","dept":"護理系二年級","tel":""}',14,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-hospital-15','f-hospital','demo.7','{"q9":"復健病房","q10":"正在修","q11":"X光報告.pdf","q12":"想知道復健病房和內科的差別","q13":"同意"}','2026-12-24T08:29:00.000Z','2026-12-24T08:29:00.000Z','待審核','','{"name":"張以寧","sid":"11432031","dept":"護理系二年級","tel":""}',15,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-hospital-16','f-hospital','demo.8','{"q9":"內科病房","q10":"正在修","q12":"想知道復健病房和內科的差別","q13":"同意"}','2026-12-25T01:03:00.000Z','2026-12-25T01:03:00.000Z','待審核','','{"name":"李承翰","sid":"11332012","dept":"護理系三年級","tel":""}',16,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-hospital-17','f-hospital','demo.11','{"q9":"都可以","q10":"已修畢","q11":"X光報告.pdf","q12":"想知道復健病房和內科的差別","q13":"同意"}','2026-12-25T05:36:00.000Z','2026-12-25T05:36:00.000Z','待審核','','{"name":"劉品妤","sid":"11432040","dept":"護理系二年級","tel":""}',17,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-1','f-health','demo.1','{"q14":"12:00","q15":"不確定","q16":"氣喘，平常有用吸入劑","q17":"同意"}','2026-12-20T07:39:00.000Z','2026-12-20T07:39:00.000Z','已預約','','{"name":"陳沛晴","sid":"11432007","dept":"護理系二年級","tel":""}',1,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-2','f-health','demo.2','{"q14":"12:00","q15":"沒有","q17":"同意"}','2026-12-20T11:13:00.000Z','2026-12-20T11:13:00.000Z','已預約','','{"name":"周允恩","sid":"11432015","dept":"護理系二年級","tel":""}',2,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-3','f-health','demo.3','{"q14":"12:30","q15":"沒有","q17":"同意"}','2026-12-20T04:46:00.000Z','2026-12-20T04:46:00.000Z','已預約','','{"name":"王子瑜","sid":"11432022","dept":"護理系二年級","tel":""}',3,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-4','f-health','demo.4','{"q14":"13:00","q15":"沒有","q17":"同意"}','2026-12-20T08:20:00.000Z','2026-12-20T08:20:00.000Z','已預約','','{"name":"黃柏睿","sid":"11422017","dept":"資訊管理系二年級","tel":""}',4,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-5','f-health','demo.5','{"q14":"12:00","q15":"沒有","q17":"同意"}','2026-12-21T01:53:00.000Z','2026-12-21T01:53:00.000Z','已預約','','{"name":"許語彤","sid":"11424009","dept":"長期照護系二年級","tel":""}',5,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-6','f-health','demo.6','{"q14":"12:00","q15":"沒有","q17":"同意"}','2026-12-21T05:27:00.000Z','2026-12-21T05:27:00.000Z','已預約','','{"name":"吳冠廷","sid":"11332044","dept":"運動保健系三年級","tel":""}',6,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-7','f-health','demo.7','{"q14":"12:30","q15":"沒有","q17":"同意"}','2026-12-21T09:01:00.000Z','2026-12-21T09:01:00.000Z','已預約','','{"name":"張以寧","sid":"11432031","dept":"護理系二年級","tel":""}',7,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-8','f-health','demo.8','{"q14":"13:00","q15":"沒有","q17":"同意"}','2026-12-21T02:34:00.000Z','2026-12-21T02:34:00.000Z','已預約','','{"name":"李承翰","sid":"11332012","dept":"護理系三年級","tel":""}',8,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-9','f-health','demo.9','{"q14":"12:00","q15":"沒有","q16":"氣喘，平常有用吸入劑","q17":"同意"}','2026-12-22T06:08:00.000Z','2026-12-22T06:08:00.000Z','已預約','','{"name":"蔡昀蓁","sid":"11531008","dept":"嬰幼兒保育系一年級","tel":""}',9,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-10','f-health','demo.10','{"q14":"12:00","q15":"不確定","q17":"同意"}','2026-12-22T10:41:00.000Z','2026-12-22T10:41:00.000Z','已預約','','{"name":"鄭宇恩","sid":"11423026","dept":"休閒產業與健康促進系二年級","tel":""}',10,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-11','f-health','demo.11','{"q14":"12:30","q15":"沒有","q17":"同意"}','2026-12-22T03:15:00.000Z','2026-12-22T03:15:00.000Z','已預約','','{"name":"劉品妤","sid":"11432040","dept":"護理系二年級","tel":""}',11,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-12','f-health','demo.12','{"q14":"13:00","q15":"沒有","q17":"同意"}','2026-12-23T07:48:00.000Z','2026-12-23T07:48:00.000Z','已預約','','{"name":"林柏宇","sid":"11322031","dept":"資訊管理系三年級","tel":""}',12,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-13','f-health','demo.13','{"q14":"12:00","q15":"沒有","q17":"同意"}','2026-12-23T11:22:00.000Z','2026-12-23T11:22:00.000Z','已預約','','{"name":"郭芷涵","sid":"11421019","dept":"健康事業管理系二年級","tel":""}',13,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-14','f-health','demo.14','{"q14":"12:00","q15":"沒有","q17":"同意"}','2026-12-23T04:55:00.000Z','2026-12-23T04:55:00.000Z','已預約','','{"name":"謝宗佑","sid":"11425003","dept":"語言治療與聽力學系二年級","tel":""}',14,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-15','f-health','demo.15','{"q14":"12:30","q15":"沒有","q17":"同意"}','2026-12-23T08:29:00.000Z','2026-12-23T08:29:00.000Z','已預約','','{"name":"曾子芸","sid":"11532055","dept":"護理系一年級","tel":""}',15,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-16','f-health','demo.16','{"q14":"13:00","q15":"沒有","q17":"同意"}','2026-12-24T01:03:00.000Z','2026-12-24T01:03:00.000Z','已預約','','{"name":"洪千惠","sid":"11333010","dept":"生死與健康心理諮商系三年級","tel":""}',16,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-17','f-health','demo.17','{"q14":"12:00","q15":"沒有","q16":"氣喘，平常有用吸入劑","q17":"同意"}','2026-12-24T05:36:00.000Z','2026-12-24T05:36:00.000Z','已預約','','{"name":"賴冠宇","sid":"11432046","dept":"護理系二年級","tel":""}',17,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-18','f-health','demo.18','{"q14":"12:00","q15":"沒有","q17":"同意"}','2026-12-24T09:10:00.000Z','2026-12-24T09:10:00.000Z','已預約','','{"name":"葉思妤","sid":"11424018","dept":"長期照護系二年級","tel":""}',18,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-19','f-health','demo.19','{"q14":"12:30","q15":"不確定","q17":"同意"}','2026-12-24T02:43:00.000Z','2026-12-24T02:43:00.000Z','已預約','','{"name":"高子晴","sid":"11532061","dept":"護理系一年級","tel":""}',19,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-20','f-health','demo.20','{"q14":"13:00","q15":"沒有","q17":"同意"}','2026-12-25T06:17:00.000Z','2026-12-25T06:17:00.000Z','已預約','','{"name":"徐浩恩","sid":"11332050","dept":"護理系三年級","tel":""}',20,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-21','f-health','demo.21','{"q14":"12:00","q15":"沒有","q17":"同意"}','2026-12-25T10:50:00.000Z','2026-12-25T10:50:00.000Z','已預約','','{"name":"何佩珊","sid":"11421030","dept":"健康事業管理系二年級","tel":""}',21,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-health-22','f-health','demo.22','{"q14":"12:00","q15":"沒有","q17":"同意"}','2026-12-25T03:24:00.000Z','2026-12-25T03:24:00.000Z','已預約','','{"name":"阮氏香","sid":"11432090","dept":"護理系二年級","tel":""}',22,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dorm-1','f-dorm','demo.1','{"q18":"其他","q19":"2027-01-18","q20":"2027-01-31","q22":"需要冰箱放藥"}','2026-12-20T07:39:00.000Z','2026-12-20T07:39:00.000Z','核准','','{"name":"陳沛晴","sid":"11432007","dept":"護理系二年級","tel":""}',1,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dorm-2','f-dorm','demo.2','{"q18":"打工","q19":"2027-01-16","q20":"2027-02-12","q21":"家長同意書.jpg"}','2026-12-20T11:13:00.000Z','2026-12-20T11:13:00.000Z','核准','','{"name":"周允恩","sid":"11432015","dept":"護理系二年級","tel":""}',2,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dorm-3','f-dorm','demo.3','{"q18":"準備考試","q19":"2027-01-18","q20":"2027-02-12","q21":"家長同意書.jpg"}','2026-12-20T04:46:00.000Z','2026-12-20T04:46:00.000Z','核准','','{"name":"王子瑜","sid":"11432022","dept":"護理系二年級","tel":""}',3,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dorm-4','f-dorm','demo.4','{"q18":"實習","q19":"2027-01-16","q20":"2027-01-31","q21":"家長同意書.jpg"}','2026-12-21T08:20:00.000Z','2026-12-21T08:20:00.000Z','核准','','{"name":"黃柏睿","sid":"11422017","dept":"資訊管理系二年級","tel":""}',4,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dorm-5','f-dorm','demo.5','{"q18":"國際學生","q19":"2027-01-18","q20":"2027-02-12"}','2026-12-21T01:53:00.000Z','2026-12-21T01:53:00.000Z','核准','','{"name":"許語彤","sid":"11424009","dept":"長期照護系二年級","tel":""}',5,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dorm-6','f-dorm','demo.6','{"q18":"其他","q19":"2027-01-16","q20":"2027-02-12","q21":"家長同意書.jpg"}','2026-12-21T05:27:00.000Z','2026-12-21T05:27:00.000Z','待審核','','{"name":"吳冠廷","sid":"11332044","dept":"運動保健系三年級","tel":""}',6,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dorm-7','f-dorm','demo.7','{"q18":"打工","q19":"2027-01-18","q20":"2027-01-31","q21":"家長同意書.jpg"}','2026-12-22T09:01:00.000Z','2026-12-22T09:01:00.000Z','待審核','','{"name":"張以寧","sid":"11432031","dept":"護理系二年級","tel":""}',7,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dorm-8','f-dorm','demo.8','{"q18":"準備考試","q19":"2027-01-16","q20":"2027-02-12","q21":"家長同意書.jpg","q22":"需要冰箱放藥"}','2026-12-22T02:34:00.000Z','2026-12-22T02:34:00.000Z','待審核','','{"name":"李承翰","sid":"11332012","dept":"護理系三年級","tel":""}',8,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dorm-9','f-dorm','demo.9','{"q18":"實習","q19":"2027-01-18","q20":"2027-02-12"}','2026-12-23T06:08:00.000Z','2026-12-23T06:08:00.000Z','需補件','','{"name":"蔡昀蓁","sid":"11531008","dept":"嬰幼兒保育系一年級","tel":""}',9,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dorm-10','f-dorm','demo.10','{"q18":"國際學生","q19":"2027-01-16","q20":"2027-01-31","q21":"家長同意書.jpg"}','2026-12-23T10:41:00.000Z','2026-12-23T10:41:00.000Z','待審核','','{"name":"鄭宇恩","sid":"11423026","dept":"休閒產業與健康促進系二年級","tel":""}',10,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dorm-11','f-dorm','demo.11','{"q18":"其他","q19":"2027-01-18","q20":"2027-02-12","q21":"家長同意書.jpg"}','2026-12-23T03:15:00.000Z','2026-12-23T03:15:00.000Z','待審核','','{"name":"劉品妤","sid":"11432040","dept":"護理系二年級","tel":""}',11,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dorm-12','f-dorm','demo.12','{"q18":"打工","q19":"2027-01-16","q20":"2027-02-12","q21":"家長同意書.jpg"}','2026-12-24T07:48:00.000Z','2026-12-24T07:48:00.000Z','待審核','','{"name":"林柏宇","sid":"11322031","dept":"資訊管理系三年級","tel":""}',12,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dorm-13','f-dorm','demo.13','{"q18":"準備考試","q19":"2027-01-18","q20":"2027-01-31"}','2026-12-24T11:22:00.000Z','2026-12-24T11:22:00.000Z','需補件','','{"name":"郭芷涵","sid":"11421019","dept":"健康事業管理系二年級","tel":""}',13,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dorm-14','f-dorm','demo.14','{"q18":"實習","q19":"2027-01-16","q20":"2027-02-12","q21":"家長同意書.jpg"}','2026-12-24T04:55:00.000Z','2026-12-24T04:55:00.000Z','待審核','','{"name":"謝宗佑","sid":"11425003","dept":"語言治療與聽力學系二年級","tel":""}',14,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dorm-15','f-dorm','demo.15','{"q18":"國際學生","q19":"2027-01-18","q20":"2027-02-12","q21":"家長同意書.jpg","q22":"需要冰箱放藥"}','2026-12-25T08:29:00.000Z','2026-12-25T08:29:00.000Z','待審核','','{"name":"曾子芸","sid":"11532055","dept":"護理系一年級","tel":""}',15,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-dorm-16','f-dorm','demo.16','{"q18":"其他","q19":"2027-01-16","q20":"2027-01-31","q21":"家長同意書.jpg"}','2026-12-25T01:03:00.000Z','2026-12-25T01:03:00.000Z','待審核','','{"name":"洪千惠","sid":"11333010","dept":"生死與健康心理諮商系三年級","tel":""}',16,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-repair-1','f-repair','demo.1','{"q23":"城區部 教學大樓 2 樓 B205","q24":["門窗或鎖"],"q25":"椅背斷掉兩張","q27":"請先聯絡我"}','2026-12-20T07:39:00.000Z','2026-12-20T07:39:00.000Z','已完成','','{"name":"陳沛晴","sid":"11432007","dept":"護理系二年級","tel":""}',1,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-repair-2','f-repair','demo.2','{"q23":"校本部 第一宿舍 5 樓 浴室","q24":["電梯"],"q25":"靠窗第三支燈管閃爍","q26":"現場照片.jpg","q27":"請先聯絡我"}','2026-12-20T11:13:00.000Z','2026-12-20T11:13:00.000Z','已完成','','{"name":"周允恩","sid":"11432015","dept":"護理系二年級","tel":""}',2,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-repair-3','f-repair','demo.3','{"q23":"校本部 親仁樓 4 樓 F401","q24":["燈不亮"],"q25":"後門鎖不起來","q27":"請先聯絡我"}','2026-12-20T04:46:00.000Z','2026-12-20T04:46:00.000Z','已完成','','{"name":"王子瑜","sid":"11432022","dept":"護理系二年級","tel":""}',3,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-repair-4','f-repair','demo.4','{"q23":"城區部 教學大樓 2 樓 B205","q24":["門窗或鎖"],"q25":"水龍頭關不緊，一直滴","q26":"現場照片.jpg","q27":"請先聯絡我"}','2026-12-21T08:20:00.000Z','2026-12-21T08:20:00.000Z','已完成','','{"name":"黃柏睿","sid":"11422017","dept":"資訊管理系二年級","tel":""}',4,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-repair-5','f-repair','demo.5','{"q23":"校本部 第一宿舍 5 樓 浴室","q24":["電梯"],"q25":"冷氣不冷，有異音","q27":"請先聯絡我"}','2026-12-21T01:53:00.000Z','2026-12-21T01:53:00.000Z','已完成','','{"name":"許語彤","sid":"11424009","dept":"長期照護系二年級","tel":""}',5,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-repair-6','f-repair','demo.6','{"q23":"校本部 親仁樓 4 樓 F401","q24":["燈不亮"],"q25":"椅背斷掉兩張","q26":"現場照片.jpg","q27":"請先聯絡我"}','2026-12-22T05:27:00.000Z','2026-12-22T05:27:00.000Z','處理中','','{"name":"吳冠廷","sid":"11332044","dept":"運動保健系三年級","tel":""}',6,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-repair-7','f-repair','demo.7','{"q23":"城區部 教學大樓 2 樓 B205","q24":["門窗或鎖"],"q25":"靠窗第三支燈管閃爍","q27":"請先聯絡我"}','2026-12-22T09:01:00.000Z','2026-12-22T09:01:00.000Z','處理中','','{"name":"張以寧","sid":"11432031","dept":"護理系二年級","tel":""}',7,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-repair-8','f-repair','demo.8','{"q23":"校本部 第一宿舍 5 樓 浴室","q24":["電梯"],"q25":"後門鎖不起來","q26":"現場照片.jpg","q27":"請先聯絡我"}','2026-12-23T02:34:00.000Z','2026-12-23T02:34:00.000Z','處理中','','{"name":"李承翰","sid":"11332012","dept":"護理系三年級","tel":""}',8,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-repair-9','f-repair','demo.9','{"q23":"校本部 親仁樓 4 樓 F401","q24":["燈不亮"],"q25":"水龍頭關不緊，一直滴","q27":"請先聯絡我"}','2026-12-23T06:08:00.000Z','2026-12-23T06:08:00.000Z','處理中','','{"name":"蔡昀蓁","sid":"11531008","dept":"嬰幼兒保育系一年級","tel":""}',9,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-repair-10','f-repair','demo.10','{"q23":"城區部 教學大樓 2 樓 B205","q24":["門窗或鎖"],"q25":"冷氣不冷，有異音","q26":"現場照片.jpg","q27":"請先聯絡我"}','2026-12-23T10:41:00.000Z','2026-12-23T10:41:00.000Z','待分派','','{"name":"鄭宇恩","sid":"11423026","dept":"休閒產業與健康促進系二年級","tel":""}',10,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-repair-11','f-repair','demo.11','{"q23":"校本部 第一宿舍 5 樓 浴室","q24":["電梯"],"q25":"椅背斷掉兩張","q27":"請先聯絡我"}','2026-12-24T03:15:00.000Z','2026-12-24T03:15:00.000Z','待分派','','{"name":"劉品妤","sid":"11432040","dept":"護理系二年級","tel":""}',11,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-repair-12','f-repair','demo.12','{"q23":"校本部 親仁樓 4 樓 F401","q24":["燈不亮"],"q25":"靠窗第三支燈管閃爍","q26":"現場照片.jpg","q27":"請先聯絡我"}','2026-12-24T07:48:00.000Z','2026-12-24T07:48:00.000Z','待分派','','{"name":"林柏宇","sid":"11322031","dept":"資訊管理系三年級","tel":""}',12,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-repair-13','f-repair','demo.13','{"q23":"城區部 教學大樓 2 樓 B205","q24":["門窗或鎖"],"q25":"後門鎖不起來","q27":"請先聯絡我"}','2026-12-25T11:22:00.000Z','2026-12-25T11:22:00.000Z','待分派','','{"name":"郭芷涵","sid":"11421019","dept":"健康事業管理系二年級","tel":""}',13,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-repair-14','f-repair','demo.14','{"q23":"校本部 第一宿舍 5 樓 浴室","q24":["電梯"],"q25":"水龍頭關不緊，一直滴","q26":"現場照片.jpg","q27":"請先聯絡我"}','2026-12-25T04:55:00.000Z','2026-12-25T04:55:00.000Z','待分派','','{"name":"謝宗佑","sid":"11425003","dept":"語言治療與聽力學系二年級","tel":""}',14,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-course-1','f-course','fang','{"q28":"營養與膳食療養 護四二Ａ","q29":["教室"],"q30":"加註「需自備聽診器」","q31":"原教室投影機故障"}','2026-12-20T07:39:00.000Z','2026-12-20T07:39:00.000Z','已更新','','{"name":"方老師","sid":"fang","dept":"護理系","tel":""}',1,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-course-2','f-course','','{"q28":"營養與膳食療養 護四二Ａ","q29":["授課教師"],"q30":"加註「需自備聽診器」"}','2026-12-21T11:13:00.000Z','2026-12-21T11:13:00.000Z','已更新','','{"name":"李老師","sid":"lee.h","dept":"長期照護系","tel":""}',2,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-course-3','f-course','','{"q28":"營養與膳食療養 護四二Ａ","q29":["上課時間"],"q30":"加註「需自備聽診器」","q31":"配合實習調整"}','2026-12-22T04:46:00.000Z','2026-12-22T04:46:00.000Z','已更新','','{"name":"張老師","sid":"chang.y","dept":"資訊管理系","tel":""}',3,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-course-4','f-course','','{"q28":"營養與膳食療養 護四二Ａ","q29":["教室"],"q30":"加註「需自備聽診器」","q31":"原教室投影機故障"}','2026-12-23T08:20:00.000Z','2026-12-23T08:20:00.000Z','待處理','','{"name":"林老師","sid":"lin.m","dept":"運動保健系","tel":""}',4,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-course-5','f-course','wu.t','{"q28":"營養與膳食療養 護四二Ａ","q29":["授課教師"],"q30":"加註「需自備聽診器」"}','2026-12-24T01:53:00.000Z','2026-12-24T01:53:00.000Z','待處理','','{"name":"吳助教","sid":"wu.t","dept":"護理系","tel":""}',5,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-course-6','f-course','','{"q28":"營養與膳食療養 護四二Ａ","q29":["上課時間"],"q30":"加註「需自備聽診器」","q31":"配合實習調整"}','2026-12-25T05:27:00.000Z','2026-12-25T05:27:00.000Z','待處理','','{"name":"陳老師","sid":"chen.k","dept":"高齡健康照護系","tel":""}',6,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-train-1','f-train','fang','{"q32":"01/05 12:10 生成式 AI 與作業設計","q33":"葷食"}','2026-12-20T07:39:00.000Z','2026-12-20T07:39:00.000Z','已報名','','{"name":"方老師","sid":"fang","dept":"護理系","tel":""}',1,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-train-2','f-train','','{"q32":"01/06 12:10 iClass 題庫","q33":"不用","q34":"題庫可以匯入 Excel 嗎"}','2026-12-20T11:13:00.000Z','2026-12-20T11:13:00.000Z','已報名','','{"name":"李老師","sid":"lee.h","dept":"長期照護系","tel":""}',2,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-train-3','f-train','','{"q32":"01/07 14:00 臨床教學回饋","q33":"素食","q34":"怎麼看出學生用 AI 寫的"}','2026-12-21T04:46:00.000Z','2026-12-21T04:46:00.000Z','已報名','','{"name":"張老師","sid":"chang.y","dept":"資訊管理系","tel":""}',3,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-train-4','f-train','','{"q32":"01/05 12:10 生成式 AI 與作業設計","q33":"葷食"}','2026-12-22T08:20:00.000Z','2026-12-22T08:20:00.000Z','已報名','','{"name":"林老師","sid":"lin.m","dept":"運動保健系","tel":""}',4,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-train-5','f-train','wu.t','{"q32":"01/06 12:10 iClass 題庫","q33":"不用","q34":"題庫可以匯入 Excel 嗎"}','2026-12-22T01:53:00.000Z','2026-12-22T01:53:00.000Z','已報名','','{"name":"吳助教","sid":"wu.t","dept":"護理系","tel":""}',5,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-train-6','f-train','','{"q32":"01/07 14:00 臨床教學回饋","q33":"素食","q34":"怎麼看出學生用 AI 寫的"}','2026-12-23T05:27:00.000Z','2026-12-23T05:27:00.000Z','已報名','','{"name":"陳老師","sid":"chen.k","dept":"高齡健康照護系","tel":""}',6,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-train-7','f-train','fang','{"q32":"01/05 12:10 生成式 AI 與作業設計","q33":"葷食"}','2026-12-24T09:01:00.000Z','2026-12-24T09:01:00.000Z','已報名','','{"name":"方老師","sid":"fang","dept":"護理系","tel":""}',7,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-train-8','f-train','','{"q32":"01/06 12:10 iClass 題庫","q33":"不用","q34":"題庫可以匯入 Excel 嗎"}','2026-12-24T02:34:00.000Z','2026-12-24T02:34:00.000Z','已報名','','{"name":"李老師","sid":"lee.h","dept":"長期照護系","tel":""}',8,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-train-9','f-train','','{"q32":"01/07 14:00 臨床教學回饋","q33":"素食","q34":"怎麼看出學生用 AI 寫的"}','2026-12-25T06:08:00.000Z','2026-12-25T06:08:00.000Z','已報名','','{"name":"張老師","sid":"chang.y","dept":"資訊管理系","tel":""}',9,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-1','f-visit','','{"q35":"示範商工","q36":"老師","q37":"5 人以上","q38":["資訊管理系","運動保健系"],"q39":"同意"}','2026-12-20T07:39:00.000Z','2026-12-20T07:39:00.000Z','已報名','','{"name":"林語晨","sid":"","dept":"","tel":"0912-345-101"}',1,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-2','f-visit','','{"q35":"示範商工","q36":"老師","q37":"2","q38":["運動保健系","長期照護系"],"q39":"同意"}','2026-12-20T11:13:00.000Z','2026-12-20T11:13:00.000Z','已報名','','{"name":"陳先生","sid":"","dept":"","tel":"0912-345-102"}',2,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-3','f-visit','','{"q35":"示範商工","q36":"老師","q37":"4","q38":["長期照護系","資訊管理系"],"q39":"同意"}','2026-12-20T04:46:00.000Z','2026-12-20T04:46:00.000Z','已報名','','{"name":"許若涵","sid":"","dept":"","tel":"0912-345-103"}',3,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-4','f-visit','','{"q35":"示範商工","q36":"老師","q37":"1","q38":["資訊管理系","運動保健系"],"q39":"同意"}','2026-12-20T08:20:00.000Z','2026-12-20T08:20:00.000Z','已報名','','{"name":"王老師","sid":"","dept":"","tel":"0912-345-104"}',4,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-5','f-visit','','{"q35":"示範商工","q36":"老師","q37":"3","q38":["運動保健系","長期照護系"],"q39":"同意"}','2026-12-20T01:53:00.000Z','2026-12-20T01:53:00.000Z','已報名','','{"name":"蔡小姐","sid":"","dept":"","tel":"0912-345-105"}',5,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-6','f-visit','','{"q35":"示範商工","q36":"老師","q37":"5 人以上","q38":["長期照護系","資訊管理系"],"q39":"同意"}','2026-12-21T05:27:00.000Z','2026-12-21T05:27:00.000Z','已報名','','{"name":"周品睿","sid":"","dept":"","tel":"0912-345-106"}',6,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-7','f-visit','','{"q35":"示範商工","q36":"老師","q37":"2","q38":["資訊管理系","運動保健系"],"q39":"同意"}','2026-12-21T09:01:00.000Z','2026-12-21T09:01:00.000Z','已報名','','{"name":"林語晨","sid":"","dept":"","tel":"0912-345-101"}',7,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-8','f-visit','','{"q35":"示範商工","q36":"老師","q37":"4","q38":["運動保健系","長期照護系"],"q39":"同意"}','2026-12-21T02:34:00.000Z','2026-12-21T02:34:00.000Z','已報名','','{"name":"陳先生","sid":"","dept":"","tel":"0912-345-102"}',8,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-9','f-visit','','{"q35":"示範商工","q36":"老師","q37":"1","q38":["長期照護系","資訊管理系"],"q39":"同意"}','2026-12-21T06:08:00.000Z','2026-12-21T06:08:00.000Z','已報名','','{"name":"許若涵","sid":"","dept":"","tel":"0912-345-103"}',9,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-10','f-visit','','{"q35":"示範商工","q36":"老師","q37":"3","q38":["資訊管理系","運動保健系"],"q39":"同意"}','2026-12-22T10:41:00.000Z','2026-12-22T10:41:00.000Z','已報名','','{"name":"王老師","sid":"","dept":"","tel":"0912-345-104"}',10,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-11','f-visit','','{"q35":"示範商工","q36":"老師","q37":"5 人以上","q38":["運動保健系","長期照護系"],"q39":"同意"}','2026-12-22T03:15:00.000Z','2026-12-22T03:15:00.000Z','已報名','','{"name":"蔡小姐","sid":"","dept":"","tel":"0912-345-105"}',11,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-12','f-visit','','{"q35":"示範商工","q36":"老師","q37":"2","q38":["長期照護系","資訊管理系"],"q39":"同意"}','2026-12-22T07:48:00.000Z','2026-12-22T07:48:00.000Z','已報名','','{"name":"周品睿","sid":"","dept":"","tel":"0912-345-106"}',12,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-13','f-visit','','{"q35":"示範商工","q36":"老師","q37":"4","q38":["資訊管理系","運動保健系"],"q39":"同意"}','2026-12-22T11:22:00.000Z','2026-12-22T11:22:00.000Z','已報名','','{"name":"林語晨","sid":"","dept":"","tel":"0912-345-101"}',13,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-14','f-visit','','{"q35":"示範商工","q36":"老師","q37":"1","q38":["運動保健系","長期照護系"],"q39":"同意"}','2026-12-23T04:55:00.000Z','2026-12-23T04:55:00.000Z','已報名','','{"name":"陳先生","sid":"","dept":"","tel":"0912-345-102"}',14,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-15','f-visit','','{"q35":"示範商工","q36":"老師","q37":"3","q38":["長期照護系","資訊管理系"],"q39":"同意"}','2026-12-23T08:29:00.000Z','2026-12-23T08:29:00.000Z','已報名','','{"name":"許若涵","sid":"","dept":"","tel":"0912-345-103"}',15,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-16','f-visit','','{"q35":"示範商工","q36":"老師","q37":"5 人以上","q38":["資訊管理系","運動保健系"],"q39":"同意"}','2026-12-23T01:03:00.000Z','2026-12-23T01:03:00.000Z','已報名','','{"name":"王老師","sid":"","dept":"","tel":"0912-345-104"}',16,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-17','f-visit','','{"q35":"示範商工","q36":"老師","q37":"2","q38":["運動保健系","長期照護系"],"q39":"同意"}','2026-12-23T05:36:00.000Z','2026-12-23T05:36:00.000Z','已報名','','{"name":"蔡小姐","sid":"","dept":"","tel":"0912-345-105"}',17,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-18','f-visit','','{"q35":"示範商工","q36":"老師","q37":"4","q38":["長期照護系","資訊管理系"],"q39":"同意"}','2026-12-23T09:10:00.000Z','2026-12-23T09:10:00.000Z','已報名','','{"name":"周品睿","sid":"","dept":"","tel":"0912-345-106"}',18,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-19','f-visit','','{"q35":"示範商工","q36":"老師","q37":"1","q38":["資訊管理系","運動保健系"],"q39":"同意"}','2026-12-24T02:43:00.000Z','2026-12-24T02:43:00.000Z','已報名','','{"name":"林語晨","sid":"","dept":"","tel":"0912-345-101"}',19,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-20','f-visit','','{"q35":"示範商工","q36":"老師","q37":"3","q38":["運動保健系","長期照護系"],"q39":"同意"}','2026-12-24T06:17:00.000Z','2026-12-24T06:17:00.000Z','已報名','','{"name":"陳先生","sid":"","dept":"","tel":"0912-345-102"}',20,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-21','f-visit','','{"q35":"示範商工","q36":"老師","q37":"5 人以上","q38":["長期照護系","資訊管理系"],"q39":"同意"}','2026-12-24T10:50:00.000Z','2026-12-24T10:50:00.000Z','已報名','','{"name":"許若涵","sid":"","dept":"","tel":"0912-345-103"}',21,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-22','f-visit','','{"q35":"示範商工","q36":"老師","q37":"2","q38":["資訊管理系","運動保健系"],"q39":"同意"}','2026-12-24T03:24:00.000Z','2026-12-24T03:24:00.000Z','已報名','','{"name":"王老師","sid":"","dept":"","tel":"0912-345-104"}',22,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-23','f-visit','','{"q35":"示範商工","q36":"老師","q37":"4","q38":["運動保健系","長期照護系"],"q39":"同意"}','2026-12-25T07:57:00.000Z','2026-12-25T07:57:00.000Z','已報名','','{"name":"蔡小姐","sid":"","dept":"","tel":"0912-345-105"}',23,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-24','f-visit','','{"q35":"示範商工","q36":"老師","q37":"1","q38":["長期照護系","資訊管理系"],"q39":"同意"}','2026-12-25T11:31:00.000Z','2026-12-25T11:31:00.000Z','已報名','','{"name":"周品睿","sid":"","dept":"","tel":"0912-345-106"}',24,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-25','f-visit','','{"q35":"示範商工","q36":"老師","q37":"3","q38":["資訊管理系","運動保健系"],"q39":"同意"}','2026-12-25T04:05:00.000Z','2026-12-25T04:05:00.000Z','已報名','','{"name":"林語晨","sid":"","dept":"","tel":"0912-345-101"}',25,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-visit-26','f-visit','','{"q35":"示範商工","q36":"老師","q37":"5 人以上","q38":["運動保健系","長期照護系"],"q39":"同意"}','2026-12-25T08:38:00.000Z','2026-12-25T08:38:00.000Z','已報名','','{"name":"陳先生","sid":"","dept":"","tel":"0912-345-102"}',26,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-counsel-1','f-counsel','demo.7','{"q40":["週五下午"],"q41":"面對面"}','2026-12-20T07:39:00.000Z','2026-12-20T07:39:00.000Z','已安排','','{"name":"張以寧","sid":"11432031","dept":"護理系二年級","tel":""}',1,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-counsel-2','f-counsel','demo.8','{"q40":["週二下午"],"q41":"電話"}','2026-12-21T11:13:00.000Z','2026-12-21T11:13:00.000Z','已安排','','{"name":"李承翰","sid":"11332012","dept":"護理系三年級","tel":""}',2,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-counsel-3','f-counsel','demo.9','{"q40":["週四上午"],"q41":"視訊"}','2026-12-23T04:46:00.000Z','2026-12-23T04:46:00.000Z','待聯絡','','{"name":"蔡昀蓁","sid":"11531008","dept":"嬰幼兒保育系一年級","tel":""}',3,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-counsel-4','f-counsel','demo.10','{"q40":["週一上午"],"q41":"面對面"}','2026-12-24T08:20:00.000Z','2026-12-24T08:20:00.000Z','待聯絡','','{"name":"鄭宇恩","sid":"11423026","dept":"休閒產業與健康促進系二年級","tel":""}',4,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-1','f-meal','','{"q43":"幾乎沒有","q44":"3","q45":["素食"],"q46":"希望可以用學生證付款"}','2026-12-20T07:39:00.000Z','2026-12-20T07:39:00.000Z','已收到','','{}',1,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-2','f-meal','','{"q43":"1 到 2 次","q44":"2","q45":["素食","週末營業"]}','2026-12-20T11:13:00.000Z','2026-12-20T11:13:00.000Z','已收到','','{}',2,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-3','f-meal','','{"q43":"3 到 4 次","q44":"4","q45":["輕食沙拉","週末營業"]}','2026-12-20T04:46:00.000Z','2026-12-20T04:46:00.000Z','已收到','','{}',3,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-4','f-meal','','{"q43":"1 到 2 次","q44":"3","q45":["自助餐","週末營業"]}','2026-12-20T08:20:00.000Z','2026-12-20T08:20:00.000Z','已收到','','{}',4,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-5','f-meal','','{"q43":"5 次以上","q44":"2","q45":["麵食","週末營業"]}','2026-12-20T01:53:00.000Z','2026-12-20T01:53:00.000Z','已收到','','{}',5,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-6','f-meal','','{"q43":"3 到 4 次","q44":"5","q45":["素食"]}','2026-12-20T05:27:00.000Z','2026-12-20T05:27:00.000Z','已收到','','{}',6,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-7','f-meal','','{"q43":"3 到 4 次","q44":"1","q45":["素食","週末營業"],"q46":"晚上七點就沒東西了"}','2026-12-20T09:01:00.000Z','2026-12-20T09:01:00.000Z','已收到','','{}',7,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-8','f-meal','','{"q43":"1 到 2 次","q44":"3","q45":["輕食沙拉","週末營業"]}','2026-12-20T02:34:00.000Z','2026-12-20T02:34:00.000Z','已收到','','{}',8,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-9','f-meal','','{"q43":"幾乎沒有","q44":"4","q45":["自助餐","週末營業"]}','2026-12-21T06:08:00.000Z','2026-12-21T06:08:00.000Z','已收到','','{}',9,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-10','f-meal','','{"q43":"1 到 2 次","q44":"2","q45":["麵食","週末營業"]}','2026-12-21T10:41:00.000Z','2026-12-21T10:41:00.000Z','已收到','','{}',10,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-11','f-meal','','{"q43":"3 到 4 次","q44":"3","q45":["素食"]}','2026-12-21T03:15:00.000Z','2026-12-21T03:15:00.000Z','已收到','','{}',11,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-12','f-meal','','{"q43":"1 到 2 次","q44":"2","q45":["素食","週末營業"]}','2026-12-21T07:48:00.000Z','2026-12-21T07:48:00.000Z','已收到','','{}',12,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-13','f-meal','','{"q43":"5 次以上","q44":"4","q45":["輕食沙拉","週末營業"],"q46":"素食選擇太少"}','2026-12-21T11:22:00.000Z','2026-12-21T11:22:00.000Z','已收到','','{}',13,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-14','f-meal','','{"q43":"3 到 4 次","q44":"3","q45":["自助餐","週末營業"]}','2026-12-21T04:55:00.000Z','2026-12-21T04:55:00.000Z','已收到','','{}',14,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-15','f-meal','','{"q43":"3 到 4 次","q44":"2","q45":["麵食","週末營業"]}','2026-12-21T08:29:00.000Z','2026-12-21T08:29:00.000Z','已收到','','{}',15,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-16','f-meal','','{"q43":"1 到 2 次","q44":"5","q45":["素食"]}','2026-12-21T01:03:00.000Z','2026-12-21T01:03:00.000Z','已收到','','{}',16,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-17','f-meal','','{"q43":"幾乎沒有","q44":"1","q45":["素食","週末營業"]}','2026-12-22T05:36:00.000Z','2026-12-22T05:36:00.000Z','已收到','','{}',17,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-18','f-meal','','{"q43":"1 到 2 次","q44":"3","q45":["輕食沙拉","週末營業"]}','2026-12-22T09:10:00.000Z','2026-12-22T09:10:00.000Z','已收到','','{}',18,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-19','f-meal','','{"q43":"3 到 4 次","q44":"4","q45":["自助餐","週末營業"],"q46":"價格可以，座位不夠"}','2026-12-22T02:43:00.000Z','2026-12-22T02:43:00.000Z','已收到','','{}',19,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-20','f-meal','','{"q43":"1 到 2 次","q44":"2","q45":["麵食","週末營業"]}','2026-12-22T06:17:00.000Z','2026-12-22T06:17:00.000Z','已收到','','{}',20,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-21','f-meal','','{"q43":"5 次以上","q44":"3","q45":["素食"]}','2026-12-22T10:50:00.000Z','2026-12-22T10:50:00.000Z','已收到','','{}',21,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-22','f-meal','','{"q43":"3 到 4 次","q44":"2","q45":["素食","週末營業"]}','2026-12-22T03:24:00.000Z','2026-12-22T03:24:00.000Z','已收到','','{}',22,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-23','f-meal','','{"q43":"3 到 4 次","q44":"4","q45":["輕食沙拉","週末營業"]}','2026-12-22T07:57:00.000Z','2026-12-22T07:57:00.000Z','已收到','','{}',23,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-24','f-meal','','{"q43":"1 到 2 次","q44":"3","q45":["自助餐","週末營業"]}','2026-12-22T11:31:00.000Z','2026-12-22T11:31:00.000Z','已收到','','{}',24,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-25','f-meal','','{"q43":"幾乎沒有","q44":"2","q45":["麵食","週末營業"],"q46":"希望可以用學生證付款"}','2026-12-23T04:05:00.000Z','2026-12-23T04:05:00.000Z','已收到','','{}',25,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-26','f-meal','','{"q43":"1 到 2 次","q44":"5","q45":["素食"]}','2026-12-23T08:38:00.000Z','2026-12-23T08:38:00.000Z','已收到','','{}',26,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-27','f-meal','','{"q43":"3 到 4 次","q44":"1","q45":["素食","週末營業"]}','2026-12-23T01:12:00.000Z','2026-12-23T01:12:00.000Z','已收到','','{}',27,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-28','f-meal','','{"q43":"1 到 2 次","q44":"3","q45":["輕食沙拉","週末營業"]}','2026-12-23T05:45:00.000Z','2026-12-23T05:45:00.000Z','已收到','','{}',28,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-29','f-meal','','{"q43":"5 次以上","q44":"4","q45":["自助餐","週末營業"]}','2026-12-23T09:19:00.000Z','2026-12-23T09:19:00.000Z','已收到','','{}',29,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-30','f-meal','','{"q43":"3 到 4 次","q44":"2","q45":["麵食","週末營業"]}','2026-12-23T02:52:00.000Z','2026-12-23T02:52:00.000Z','已收到','','{}',30,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-31','f-meal','','{"q43":"3 到 4 次","q44":"3","q45":["素食"],"q46":"晚上七點就沒東西了"}','2026-12-23T06:26:00.000Z','2026-12-23T06:26:00.000Z','已收到','','{}',31,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-32','f-meal','','{"q43":"1 到 2 次","q44":"2","q45":["素食","週末營業"]}','2026-12-23T10:00:00.000Z','2026-12-23T10:00:00.000Z','已收到','','{}',32,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-33','f-meal','','{"q43":"幾乎沒有","q44":"4","q45":["輕食沙拉","週末營業"]}','2026-12-24T03:33:00.000Z','2026-12-24T03:33:00.000Z','已收到','','{}',33,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-34','f-meal','','{"q43":"1 到 2 次","q44":"3","q45":["自助餐","週末營業"]}','2026-12-24T07:07:00.000Z','2026-12-24T07:07:00.000Z','已收到','','{}',34,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-35','f-meal','','{"q43":"3 到 4 次","q44":"2","q45":["麵食","週末營業"]}','2026-12-24T11:40:00.000Z','2026-12-24T11:40:00.000Z','已收到','','{}',35,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-36','f-meal','','{"q43":"1 到 2 次","q44":"5","q45":["素食"]}','2026-12-24T04:14:00.000Z','2026-12-24T04:14:00.000Z','已收到','','{}',36,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-37','f-meal','','{"q43":"5 次以上","q44":"1","q45":["素食","週末營業"],"q46":"素食選擇太少"}','2026-12-24T08:47:00.000Z','2026-12-24T08:47:00.000Z','已收到','','{}',37,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-38','f-meal','','{"q43":"3 到 4 次","q44":"3","q45":["輕食沙拉","週末營業"]}','2026-12-24T01:21:00.000Z','2026-12-24T01:21:00.000Z','已收到','','{}',38,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-39','f-meal','','{"q43":"3 到 4 次","q44":"4","q45":["自助餐","週末營業"]}','2026-12-24T05:54:00.000Z','2026-12-24T05:54:00.000Z','已收到','','{}',39,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-40','f-meal','','{"q43":"1 到 2 次","q44":"2","q45":["麵食","週末營業"]}','2026-12-24T09:28:00.000Z','2026-12-24T09:28:00.000Z','已收到','','{}',40,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-41','f-meal','','{"q43":"幾乎沒有","q44":"3","q45":["素食"]}','2026-12-25T02:02:00.000Z','2026-12-25T02:02:00.000Z','已收到','','{}',41,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-42','f-meal','','{"q43":"1 到 2 次","q44":"2","q45":["素食","週末營業"]}','2026-12-25T06:35:00.000Z','2026-12-25T06:35:00.000Z','已收到','','{}',42,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-43','f-meal','','{"q43":"3 到 4 次","q44":"4","q45":["輕食沙拉","週末營業"],"q46":"價格可以，座位不夠"}','2026-12-25T10:09:00.000Z','2026-12-25T10:09:00.000Z','已收到','','{}',43,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-44','f-meal','','{"q43":"1 到 2 次","q44":"3","q45":["自助餐","週末營業"]}','2026-12-25T03:42:00.000Z','2026-12-25T03:42:00.000Z','已收到','','{}',44,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-45','f-meal','','{"q43":"5 次以上","q44":"2","q45":["麵食","週末營業"]}','2026-12-25T07:16:00.000Z','2026-12-25T07:16:00.000Z','已收到','','{}',45,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-46','f-meal','','{"q43":"3 到 4 次","q44":"5","q45":["素食"]}','2026-12-25T11:49:00.000Z','2026-12-25T11:49:00.000Z','已收到','','{}',46,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-47','f-meal','','{"q43":"3 到 4 次","q44":"1","q45":["素食","週末營業"]}','2026-12-25T04:23:00.000Z','2026-12-25T04:23:00.000Z','已收到','','{}',47,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-meal-48','f-meal','','{"q43":"1 到 2 次","q44":"3","q45":["輕食沙拉","週末營業"]}','2026-12-25T08:56:00.000Z','2026-12-25T08:56:00.000Z','已收到','','{}',48,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-leave-1','f-leave','demo.1','{"q47":"生理假","q48":"2026-12-28","q49":"2026-12-28","q50":"3–4 節","q51":"回診"}','2026-12-20T07:39:00.000Z','2026-12-20T07:39:00.000Z','已核准','','{"name":"陳沛晴","sid":"11432007","dept":"護理系二年級","tel":""}',1,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-leave-2','f-leave','demo.2','{"q47":"事假","q48":"2026-12-28","q49":"2026-12-28","q50":"5–8 節","q51":"回診","q52":"診斷證明.jpg"}','2026-12-20T11:13:00.000Z','2026-12-20T11:13:00.000Z','已核准','','{"name":"周允恩","sid":"11432015","dept":"護理系二年級","tel":""}',2,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-leave-3','f-leave','demo.3','{"q47":"喪假","q48":"2026-12-28","q49":"2026-12-28","q51":"回診"}','2026-12-21T04:46:00.000Z','2026-12-21T04:46:00.000Z','已核准','','{"name":"王子瑜","sid":"11432022","dept":"護理系二年級","tel":""}',3,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-leave-4','f-leave','demo.4','{"q47":"病假","q48":"2026-12-28","q49":"2026-12-28","q50":"3–4 節","q51":"回診","q52":"診斷證明.jpg"}','2026-12-22T08:20:00.000Z','2026-12-22T08:20:00.000Z','已核准','','{"name":"黃柏睿","sid":"11422017","dept":"資訊管理系二年級","tel":""}',4,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-leave-5','f-leave','demo.5','{"q47":"公假","q48":"2026-12-28","q49":"2026-12-28","q50":"5–8 節","q51":"回診"}','2026-12-23T01:53:00.000Z','2026-12-23T01:53:00.000Z','待生輔組確認','','{"name":"許語彤","sid":"11424009","dept":"長期照護系二年級","tel":""}',5,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-leave-6','f-leave','demo.6','{"q47":"生理假","q48":"2026-12-28","q49":"2026-12-28","q51":"回診","q52":"診斷證明.jpg"}','2026-12-23T05:27:00.000Z','2026-12-23T05:27:00.000Z','待導師核准','','{"name":"吳冠廷","sid":"11332044","dept":"運動保健系三年級","tel":""}',6,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-leave-7','f-leave','demo.7','{"q47":"事假","q48":"2026-12-28","q49":"2026-12-28","q50":"3–4 節","q51":"回診"}','2026-12-24T09:01:00.000Z','2026-12-24T09:01:00.000Z','待生輔組確認','','{"name":"張以寧","sid":"11432031","dept":"護理系二年級","tel":""}',7,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-leave-8','f-leave','demo.8','{"q47":"喪假","q48":"2026-12-28","q49":"2026-12-28","q50":"5–8 節","q51":"回診","q52":"診斷證明.jpg"}','2026-12-25T02:34:00.000Z','2026-12-25T02:34:00.000Z','待導師核准','','{"name":"李承翰","sid":"11332012","dept":"護理系三年級","tel":""}',8,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('u-group-1','u-group','demo.1','{"z1":"熱量計算","z3":["Excel"],"z4":"糙米、豆腐、鮭魚","z8":"1/2（六）14:00"}','2026-12-24T02:20:00.000Z','2026-12-24T02:20:00.000Z','已收到','','{"name":"陳沛晴","sid":"11432007","dept":"護理系二年級","tel":""}',1,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('u-group-2','u-group','demo.2','{"z1":"菜單設計","z3":["Excel"],"z4":"","z8":"1/3（日）10:00"}','2026-12-24T03:20:00.000Z','2026-12-24T03:20:00.000Z','已收到','','{"name":"周允恩","sid":"11432015","dept":"護理系二年級","tel":""}',2,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('u-group-3','u-group','demo.3','{"z1":"簡報","z6":"Canva","z8":"1/2（六）14:00"}','2026-12-24T04:20:00.000Z','2026-12-24T04:20:00.000Z','已收到','','{"name":"王子瑜","sid":"11432022","dept":"護理系二年級","tel":""}',3,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('u-group-4','u-group','demo.4','{"z1":"熱量計算","z3":["Excel"],"z4":"","z8":"1/2（六）14:00"}','2026-12-24T05:20:00.000Z','2026-12-24T05:20:00.000Z','已收到','','{"name":"黃柏睿","sid":"11422017","dept":"資訊管理系二年級","tel":""}',4,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('u-group-5','u-group','demo.5','{"z1":"菜單設計","z3":["Excel"],"z4":"糙米、豆腐、鮭魚","z8":"都可以"}','2026-12-25T06:20:00.000Z','2026-12-25T06:20:00.000Z','已收到','','{"name":"許語彤","sid":"11424009","dept":"長期照護系二年級","tel":""}',5,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('u-group-6','u-group','demo.6','{"z1":"簡報","z6":"Canva","z8":"1/3（日）10:00"}','2026-12-25T07:20:00.000Z','2026-12-25T07:20:00.000Z','已收到','','{"name":"吳冠廷","sid":"11332044","dept":"運動保健系三年級","tel":""}',6,'','','{}',NULL,0);
INSERT OR IGNORE INTO responses("id","form_id","account_id","data","at","updated_at","st","note","who","no","own","reply","x","was","gone") VALUES('f-repair-an','f-repair','an.lin','{"q23":"校本部 第二宿舍 3 樓 302 室","q24":["燈不亮"],"q25":"書桌上方的燈管閃爍，開關重開也一樣。","q27":"平日下午"}','2026-12-24T13:05:00.000Z','2026-12-24T13:05:00.000Z','處理中','','{"name":"林小安","sid":"11432001","dept":"護理系四技","tel":""}',15,'營繕組','','{"c1":"12/29"}',NULL,0);
INSERT OR IGNORE INTO timetables("id","owner","name","ids","main","share_token","updated_at","blk") VALUES('tt00121','an.lin','115-1 課表','["111400049012A0","111400050012A0","111400377012A0","111400303012A0","111400382012A0","111400378012A0","111400394012A0","111400021012A0","111401724012A0"]',1,NULL,'2026-12-01T00:00:00.000Z','[]');
INSERT OR IGNORE INTO timetables("id","owner","name","ids","main","share_token","updated_at","blk") VALUES('tt00122','an.lin','方案 A','["111400050012A0","111400394012A0","111400021012A0"]',0,NULL,'2026-12-01T00:00:00.000Z','[]');
INSERT OR IGNORE INTO timetables("id","owner","name","ids","main","share_token","updated_at","blk") VALUES('tt00123','an.lin','方案 B','["111400049012B0","111400050012B0","111400377012B0","111400021012B0","111400303012B0","111400382012B0"]',0,NULL,'2026-12-01T00:00:00.000Z','[]');
INSERT OR IGNORE INTO timetables("id","owner","name","ids","main","share_token","updated_at","blk") VALUES('tt00124','demo.1','沛晴分享的','["111400049012B0","111400378012B0","111400303012C0","111400394012C0","111400382012C0"]',1,'demoshare115peiqing','2026-12-01T00:00:00.000Z','[]');
INSERT OR IGNORE INTO shared_in("account_id","token","at") VALUES('an.lin','demoshare115peiqing','2026-12-27T07:46:41.096Z');

-- 申請：等待核准五件，已處理兩件。by 是送出申請的帳號。
INSERT INTO requests(id,title,by,at,kind,data,status,reply,done_at) VALUES('r1','新增社團「手語社」','demo.4','2026-12-25T03:02:00.000Z','account','{"id":"ntunhs.sign","name":"手語社","role":"club","lead":"demo.4","note":"已有 22 位同學連署，下學期想固定每週三社課。"}','pending','',NULL) ON CONFLICT(id) DO UPDATE SET title=excluded.title, by=excluded.by, data=excluded.data WHERE requests.status='pending';
INSERT INTO requests(id,title,by,at,kind,data,status,reply,done_at) VALUES('r2','熱舞社的負責人換成王子瑜','ntunhs.dance','2026-12-24T11:30:00.000Z','swap','{"unit":"ntunhs.dance","from":"an.lin","to":"demo.3","note":"社員大會改選，01/01 起由王子瑜接任。"}','pending','',NULL) ON CONFLICT(id) DO UPDATE SET title=excluded.title, by=excluded.by, data=excluded.data WHERE requests.status='pending';
INSERT INTO requests(id,title,by,at,kind,data,status,reply,done_at) VALUES('r3','吉他社使用公告跑馬燈','ntunhs.guitar','2026-12-23T07:12:00.000Z','pin','{"id":"ntunhs.guitar","note":"12/28 到 12/30 宣傳跨年夜唱。"}','pending','',NULL) ON CONFLICT(id) DO UPDATE SET title=excluded.title, by=excluded.by, data=excluded.data WHERE requests.status='pending';
INSERT INTO requests(id,title,by,at,kind,data,status,reply,done_at) VALUES('r4','林柏宇代表吉他社','demo.12','2026-12-23T04:20:00.000Z','act','{"id":"demo.12","unit":"ntunhs.guitar","note":"我是這學期的副社長，負責回覆社團訊息。"}','pending','',NULL) ON CONFLICT(id) DO UPDATE SET title=excluded.title, by=excluded.by, data=excluded.data WHERE requests.status='pending';
INSERT INTO requests(id,title,by,at,kind,data,status,reply,done_at) VALUES('r5','石牌示範長照站開放內容給校外人士','ntunhs.care','2026-12-22T02:40:00.000Z','ext','{"id":"ntunhs.care","note":"志工招募也想讓社區居民看到。"}','pending','',NULL) ON CONFLICT(id) DO UPDATE SET title=excluded.title, by=excluded.by, data=excluded.data WHERE requests.status='pending';
INSERT INTO requests(id,title,by,at,kind,data,status,reply,done_at) VALUES('r6','林小安代表熱舞社','an.lin','2026-12-02T05:10:00.000Z','act','{"id":"an.lin","unit":"ntunhs.dance","note":"本學期擔任社長，要發成果展公告。"}','approved','','2026-12-02T08:30:00.000Z') ON CONFLICT(id) DO UPDATE SET title=excluded.title, by=excluded.by, data=excluded.data WHERE requests.status='pending';
INSERT INTO requests(id,title,by,at,kind,data,status,reply,done_at) VALUES('r7','林小安代表學生會','an.lin','2026-12-08T03:15:00.000Z','act','{"id":"an.lin","unit":"ntunhs.union","note":"想幫忙發期末活動的消息。"}','rejected','請先由學生會會長確認你是幹部，再重新送出。','2026-12-09T01:20:00.000Z') ON CONFLICT(id) DO UPDATE SET title=excluded.title, by=excluded.by, data=excluded.data WHERE requests.status='pending';

-- 有系所的示範學生改為使用中，並補上系所與年級，才能被選為負責人、收到指定對象的公告。
UPDATE accounts SET active=1, dept='11', grade=2, track='大學部' WHERE id='demo.1' AND active=0;
UPDATE accounts SET active=1, dept='11', grade=2, track='大學部' WHERE id='demo.2' AND active=0;
UPDATE accounts SET active=1, dept='11', grade=2, track='大學部' WHERE id='demo.3' AND active=0;
UPDATE accounts SET active=1, dept='22', grade=2, track='大學部' WHERE id='demo.4' AND active=0;
UPDATE accounts SET active=1, dept='24', grade=2, track='大學部' WHERE id='demo.5' AND active=0;
UPDATE accounts SET active=1, dept='32', grade=3, track='大學部' WHERE id='demo.6' AND active=0;
UPDATE accounts SET active=1, dept='11', grade=2, track='大學部' WHERE id='demo.7' AND active=0;
UPDATE accounts SET active=1, dept='11', grade=3, track='大學部' WHERE id='demo.8' AND active=0;
UPDATE accounts SET active=1, dept='31', grade=1, track='大學部' WHERE id='demo.9' AND active=0;
UPDATE accounts SET active=1, dept='23', grade=2, track='大學部' WHERE id='demo.10' AND active=0;
UPDATE accounts SET active=1, dept='11', grade=2, track='大學部' WHERE id='demo.11' AND active=0;
UPDATE accounts SET active=1, dept='22', grade=3, track='大學部' WHERE id='demo.12' AND active=0;
UPDATE accounts SET active=1, dept='21', grade=2, track='大學部' WHERE id='demo.13' AND active=0;
UPDATE accounts SET active=1, dept='25', grade=2, track='大學部' WHERE id='demo.14' AND active=0;
UPDATE accounts SET active=1, dept='11', grade=1, track='大學部' WHERE id='demo.15' AND active=0;
UPDATE accounts SET active=1, dept='33', grade=3, track='大學部' WHERE id='demo.16' AND active=0;
UPDATE accounts SET active=1, dept='11', grade=2, track='大學部' WHERE id='demo.17' AND active=0;
UPDATE accounts SET active=1, dept='24', grade=2, track='大學部' WHERE id='demo.18' AND active=0;
UPDATE accounts SET active=1, dept='11', grade=1, track='大學部' WHERE id='demo.19' AND active=0;
UPDATE accounts SET active=1, dept='11', grade=3, track='大學部' WHERE id='demo.20' AND active=0;
UPDATE accounts SET active=1, dept='21', grade=2, track='大學部' WHERE id='demo.21' AND active=0;
UPDATE accounts SET active=1, dept='11', grade=2, track='大學部' WHERE id='demo.22' AND active=0;
UPDATE accounts SET active=1, dept='22', grade=2, track='大學部' WHERE id='demo.23' AND active=0;
UPDATE accounts SET active=1, dept='31', grade=2, track='大學部' WHERE id='demo.24' AND active=0;

-- 按讚與追蹤
INSERT OR IGNORE INTO likes(post_id,account_id) VALUES
('p1','demo.1'),
('p1','demo.7'),
('p1','demo.13'),
('p1','demo.19'),
('p2','demo.2'),
('p2','demo.8'),
('p2','demo.14'),
('p2','demo.20'),
('p3','demo.3'),
('p3','demo.9'),
('p3','demo.15'),
('p3','demo.21'),
('p4','demo.4'),
('p4','demo.10'),
('p4','demo.16'),
('p4','demo.22'),
('p5','demo.5'),
('p5','demo.11'),
('p5','demo.17'),
('p5','demo.23'),
('p6','demo.6'),
('p6','demo.12'),
('p6','demo.18'),
('p6','demo.24'),
('p7','demo.1'),
('p7','demo.7'),
('p7','demo.13'),
('p7','demo.19'),
('p8','demo.2'),
('p8','demo.8'),
('p8','demo.14'),
('p8','demo.20'),
('p9','demo.3'),
('p9','demo.9'),
('p9','demo.15'),
('p9','demo.21'),
('p10','demo.4'),
('p10','demo.10'),
('p10','demo.16'),
('p10','demo.22'),
('p11','demo.5'),
('p11','demo.11'),
('p11','demo.17'),
('p11','demo.23'),
('p12','demo.6'),
('p12','demo.12'),
('p12','demo.18'),
('p12','demo.24'),
('p13','demo.1'),
('p13','demo.7'),
('p13','demo.13'),
('p13','demo.19'),
('p14','demo.2'),
('p14','demo.8'),
('p14','demo.14'),
('p14','demo.20'),
('p15','demo.3'),
('p15','demo.9'),
('p15','demo.15'),
('p15','demo.21'),
('p16','demo.4'),
('p16','demo.10'),
('p16','demo.16'),
('p16','demo.22'),
('p17','demo.5'),
('p17','demo.11'),
('p17','demo.17'),
('p17','demo.23'),
('p18','demo.6'),
('p18','demo.12'),
('p18','demo.18'),
('p18','demo.24'),
('p19','demo.1'),
('p19','demo.7'),
('p19','demo.13'),
('p19','demo.19'),
('p20','demo.2'),
('p20','demo.8'),
('p20','demo.14'),
('p20','demo.20'),
('p21','demo.3'),
('p21','demo.9'),
('p21','demo.15'),
('p21','demo.21'),
('p22','demo.4'),
('p22','demo.10'),
('p22','demo.16'),
('p22','demo.22');
INSERT OR IGNORE INTO follows(account_id,source) VALUES
('demo.1','registrar'),
('demo.1','ntunhs.dance'),
('demo.2','library'),
('demo.2','ntunhs.guitar'),
('demo.3','health'),
('demo.3','ntunhs.nsa'),
('demo.4','life'),
('demo.4','ntunhs.union'),
('demo.5','career'),
('demo.5','ntunhs.service'),
('demo.6','registrar'),
('demo.6','ntunhs.dance'),
('demo.7','library'),
('demo.7','ntunhs.guitar'),
('demo.8','health'),
('demo.8','ntunhs.nsa'),
('demo.9','life'),
('demo.9','ntunhs.union'),
('demo.10','career'),
('demo.10','ntunhs.service'),
('demo.11','registrar'),
('demo.11','ntunhs.dance'),
('demo.12','library'),
('demo.12','ntunhs.guitar'),
('demo.13','health'),
('demo.13','ntunhs.nsa'),
('demo.14','life'),
('demo.14','ntunhs.union'),
('demo.15','career'),
('demo.15','ntunhs.service'),
('demo.16','registrar'),
('demo.16','ntunhs.dance'),
('demo.17','library'),
('demo.17','ntunhs.guitar'),
('demo.18','health'),
('demo.18','ntunhs.nsa'),
('demo.19','life'),
('demo.19','ntunhs.union'),
('demo.20','career'),
('demo.20','ntunhs.service'),
('demo.21','registrar'),
('demo.21','ntunhs.dance'),
('demo.22','library'),
('demo.22','ntunhs.guitar'),
('demo.23','health'),
('demo.23','ntunhs.nsa'),
('demo.24','life'),
('demo.24','ntunhs.union'),
('fang','registrar'),
('fang','library'),
('fang','teachdev'),
('wu.t','registrar'),
('wu.t','library'),
('wu.t','teachdev');

-- 更多同學的課表，以及自己加的行程
INSERT OR IGNORE INTO timetables(id,owner,name,ids,main,updated_at) VALUES('tt-d4','demo.4','115-1 課表','["221400045012A0","221400125012A0","221401523012A0","221401726012A0"]',1,'2026-12-01T00:00:00.000Z');
INSERT OR IGNORE INTO timetables(id,owner,name,ids,main,updated_at) VALUES('tt-d3','demo.3','115-1 課表','["111400049012B0","111400050012B0","111400377012B0","111400303012B0","111400382012B0","111400021012B0"]',1,'2026-12-01T00:00:00.000Z');
INSERT OR IGNORE INTO events(id,owner,title,date,start,"end",note) VALUES('ev-1','an.lin','營養學分組討論','2026-12-29','12:10','13:00','圖書館 2 樓討論室');
INSERT OR IGNORE INTO events(id,owner,title,date,start,"end",note) VALUES('ev-2','an.lin','熱舞社彩排','2027-01-06','19:00','21:00','活動中心，記得帶音源');
INSERT OR IGNORE INTO events(id,owner,title,date,start,"end",note) VALUES('ev-3','fang','系務會議','2026-12-30','12:10','13:30','G 棟會議室');
INSERT OR IGNORE INTO events(id,owner,title,date,start,"end",note) VALUES('ev-4','demo.4','系統分析展示準備','2027-01-05','18:00','20:00','F602');

-- 網站裡是 115-2 課表、沒有 115-1 課程時，把示範的授課班級、教材與課表換成 115-2 的課號。
UPDATE accounts SET classes='["111200049011A0","111200049011B0","111200049011C0"]' WHERE id='fang' AND EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111200049011A0"')>0) AND NOT EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111400049012A0"')>0);
UPDATE accounts SET classes='["111200049011A0"]' WHERE id='wu.t' AND EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111200049011A0"')>0) AND NOT EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111400049012A0"')>0);
UPDATE materials SET cls='111200049011A0' WHERE id LIKE 'mt001%' AND cls='111400049012A0' AND EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111200049011A0"')>0) AND NOT EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111400049012A0"')>0);
UPDATE materials SET cls='111200049011B0' WHERE id LIKE 'mt001%' AND cls='111400049012B0' AND EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111200049011A0"')>0) AND NOT EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111400049012A0"')>0);
UPDATE materials SET cls='111200050011A0' WHERE id LIKE 'mt001%' AND cls='111400050012A0' AND EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111200049011A0"')>0) AND NOT EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111400049012A0"')>0);
UPDATE materials SET cls='111400410012A0' WHERE id LIKE 'mt001%' AND cls='111400394012A0' AND EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111200049011A0"')>0) AND NOT EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111400049012A0"')>0);
UPDATE timetables SET name='115-2 課表', ids='["111200049011A0","111200050011A0","111400410012A0","111400042012A0","111400030012A0","111400055012R0","111401726012D0"]' WHERE id='tt00121' AND EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111200049011A0"')>0) AND NOT EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111400049012A0"')>0);
UPDATE timetables SET name='方案 A', ids='["111200050011A0","111400410012A0","111400042012A0"]' WHERE id='tt00122' AND EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111200049011A0"')>0) AND NOT EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111400049012A0"')>0);
UPDATE timetables SET name='方案 B', ids='["111200049011B0","111200050011B0","111400410012B0","111400042012B0"]' WHERE id='tt00123' AND EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111200049011A0"')>0) AND NOT EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111400049012A0"')>0);
UPDATE timetables SET name='沛晴分享的', ids='["111200049011C0","111200050011C0","111400410012A0","111400030012C0","111401726012D0"]' WHERE id='tt00124' AND EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111200049011A0"')>0) AND NOT EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111400049012A0"')>0);
UPDATE timetables SET name='115-2 課表', ids='["221400080012A0","221400133012A0","221400145012A0","221401724012B0"]' WHERE id='tt-d4' AND EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111200049011A0"')>0) AND NOT EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111400049012A0"')>0);
UPDATE timetables SET name='115-2 課表', ids='["111200049011B0","111200050011B0","111400410012B0","111400042012B0"]' WHERE id='tt-d3' AND EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111200049011A0"')>0) AND NOT EXISTS (SELECT 1 FROM course_versions WHERE instr(data,'"111400049012A0"')>0);
