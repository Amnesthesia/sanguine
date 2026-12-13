# Draft translations: points for the reviewer

What each AI drafter was unsure of, or chose on purpose against the obvious word, for the human translator and the clinician who check the language (D-165). Most choices avoid a word that the language shares with a forbidden English one ("safe" and "sure" are one word in Spanish, Italian, German, Turkish, Indonesian…). Every draft also has a term list in `terms/<tag>.md`.

## Every language

- Clue's menu names in the import steps are guesses or left in English: check against Clue's interface in that language.
- `settings.notifications.beforeThe` is a sentence fragment followed by an event label; in languages with another word order (ja, ko, zh, tr, bn) it may read awkwardly in the composed row.
- "Fixed safety wording" (`settings.language.draftNote`) and "TGA safety alert" lose the word "safety" in most drafts.
- The discreet icon's name stays "Notes" (native launcher label); 16 drafts had translated it in the privacy descriptions and were corrected.

## pt-BR

- "Confident" → "estimativa sólida" (avoids segura/confiável).
- symptom.insecure → "Pouco confiante" (avoids insegur-).
- tabs.insights → "Análises" (reviewer may prefer "Insights"); tabs.settings → "Ajustes" (iOS; Android says "Configurações").
- log.withdrawalBleed → "Sangramento de privação" (clinician may prefer "por suspensão").
- insights.charts.coverline → "Linha de cobertura" (little known).
- TGA safety alert → "Alerta da TGA" (avoids "segurança").

## ja

- fertile window → 妊娠可能期間 (Apple Health's term): check against the no-chance-of-pregnancy rule.
- settings.notifications.beforeThe: word order in a composed row may read awkwardly.
- Clue menu names kept in English with glosses.
- "normal" levels avoid 普通 (まあまあ, 中くらい): slightly less idiomatic.

## it

- "Confident" → "stima solida" ("sicuro" means safe as well as sure).
- symptom.pms → "SPM"; symptom.puffiness → "Ritenzione idrica" (interpretation).
- "protezione" kept in sex.body (only "protetto" is listed): reviewer to confirm.
- TGA safety alert → "Avviso TGA".

## zh-Hans

- Three "{n}/5" scores rewritten by hand to "{n}（满分 5）" / "{n}（共 3 级）" (plain-language rule).
- Condom → 保险套 (the mainland 安全套/避孕套 hit the forbidden list); IUD → 宫内装置 (avoids 节育).
- fertile window → 易孕期 (common in cycle apps; literally "easy-to-conceive period"): clinician to check.
- symptom.insecure → 缺乏自信 (avoids 安全感).
- insights.phases.late → 推迟 (key is currently unused in code).

## zh-Hant

- "you" is 妳 (feminine, Taiwan); neutral 你 is one global replace if reviewers prefer.
- IUD and pills named without 避孕 (contraception); pregnancy loss → 妊娠失落 (less common than 流產).
- tabs.insights → 分析.

## vi

- fertile window → "cửa sổ sinh sản" (the usual "cửa sổ thụ thai" names conception).
- Confident → "ước tính vững" (may read unusual); coverline → "Đường ngưỡng" (no settled term).
- symptom.pms kept as "PMS"; log.sex shortened to "Quan hệ".
- forbidden "phải" pattern lets "không phải" (is not) through.

## nl

- Confident → "Stevige schatting"; coverline → "hulplijn" (Dutch NFP term).
- "bescherming" kept in sex.body (only "beschermd" is listed): reviewer to confirm.
- Clue's Dutch menu names guessed, not checked.

## es

- Confident → "Sólida"; backup → "copia de respaldo" (avoids "seguridad").
- Food words in the tips are region-specific (papas, frijoles, maní…): pick one regional set.
- Notification rules put the event in brackets, "{n} día antes ({event})", because of article gender.

## fr

- Formal "vous"; tabs.insights → "Tendances"; coverline → "ligne de référence".
- log.strength levels are feminine (Légère/Modérée/Forte) and may clash in gender with some symptom names in "{name} ({level})".
- Event strings carry their own article so the reminder rules read correctly.
- consumerHealthPolicy shortened (drops "consumer") for length.

## ko

- Confidence grades as 신뢰도 높음/보통/낮음 (grade style, not literal words).
- Pill names avoid 피임약; sex.body says "whether a condom was used".
- "TGA safety alert" left in English as a citation title.

## uk

- periodEndLengths: Ukrainian "one" also covers 21, 31…, so every form now names the count ("Тривалість ваших останніх менструацій ({count}): {list}.") (fixed by hand; validator now lets plural forms name {count}).
- Event strings are in the genitive to fit the reminder rules.
- coverline → «лінія покриття» (not a fixed term).

## de

- Informal "du"; Confident → "Solide"; symptom.insecure → "Selbstzweifel" (a noun among adjectives).
- Event strings are written to follow "der" in the reminder rules.

## id

- Formal "Anda"; Confident → "Perkiraan kuat"; weekdays as three letters (Sen…Min): check the grid.
- log.withdrawalBleed → "Perdarahan lucut" (clinical term).

## tr

- Formal "siz"; confidence → "Sağlam / Makul / Kaba tahmin" (avoids the güven root of güvenli).
- The "-meli/-malı" (should) pattern also matches some adjectives (ezmeli): expect false positives on new text.
- Clue's Turkish menu names guessed.

## pl

- Informal "ty" with feminine forms; Confident → "Solidne".
- Event strings in the genitive to fit the reminder rules; notification bodies use an ordinal ("do {hi}. dnia") so the noun agrees with any number.
- sex.body "czy użyto zabezpieczenia" can suggest contraception colloquially: reviewer to check.
- log.strength levels are neuter and may clash in gender with symptom names.

## ru

- periodEndLengths_one now names the count (Russian "one" covers 21, 31…) (fixed by hand).
- Sanguine treated as neuter ("Sanguine обновлено"), like приложение; a reviewer may prefer masculine.
- Flow levels are plural adjectives built into "{level} выделения".
- coverline → "Контрольная линия" (not a fixed term).

## ar (hidden until RTL layout works)

- period → الحيض, cycle → الدورة (الدورة الشهرية would clash with "cycle").
- _one/_two forms keep the number ("1 يوم", "2 يومان"): slightly unnatural.
- "Day {n}" → "اليوم {n}", the same word as the Today tab.
- Western digits; a region may want Arabic-Indic digits. "mg" kept rather than ملغ.

## bn

- Formal আপনি; confidence → দৃঢ় / চলনসই / মোটা দাগের অনুমান (avoids নিশ্চিত).
- Western digits with Indian grouping (6,12,613); a reviewer may want Bangla digits.
- log.withdrawalBleed → "হরমোন-বিরতির রক্তপাত": clinician to check.

## th

- "this day" → วันดังกล่าว/วันที่เลือก (วันนี้ means "today"); ปกติ avoided entirely, so some "typical" wording is stiff.
- Year prompts add ค.ศ. because Thai users often type Buddhist-era years (2567): the year field may also need to accept or convert them.
- Clue menu names kept in English; Files/Downloads names to check against Thai iOS and Android.

## hi

- Formal आप with feminine verb forms; Western digits, Indian grouping (6,12,613), danda.
- Confident → "मज़बूत अनुमान" (avoids पक्का, निश्चित); symptom.insecure → "ख़ुद पर भरोसा कम" (असुरक्षित hits the "safe" pattern).
- sex.body "protection" → "बचाव का साधन" (सुरक्षा is forbidden).
- Event strings use feminine nouns so they stay grammatical in the reminder rules.
- cycle → चक्र, period → the loanword पीरियड: reviewers may prefer others.
