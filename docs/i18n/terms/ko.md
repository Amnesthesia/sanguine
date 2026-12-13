# Korean (ko) term list for Sanguine

## Register
해요체 (polite, non-deferential "-요" endings) throughout, e.g. "기록해 보세요", "추정이 멈춰요".
Why: it is the register of current Korean consumer health apps (Samsung Health, Toss-style
health screens) and reads calm and respectful without the stiffness of 합니다체.
The second-person pronoun "당신" is never used (it sounds cold or confrontational in Korean);
"you/your" is left implicit, or "내" ("my") is used in labels as Korean UIs do ("내 주기").
Korean does not mark the gender of the addressee, so no feminine forms are needed.
Buttons and short labels use plain nouns or verb stems ("저장", "건너뛰기", "모두 삭제").
Particles are never attached directly to a placeholder whose last sound is unknown;
sentences are built around invariant particles (에, 에서, 의) or a following noun.

## Terms
| English | Korean |
|---|---|
| period (menstruation) | 생리 |
| period start | 생리 시작(일) |
| bleeding | 출혈 |
| spotting | 점상 출혈 |
| flow (amount) | 생리량 |
| flow light / medium / heavy | 적음 / 보통 / 많음 |
| cycle | 주기 (생리 주기) |
| cycle day | 주기 n일째; "CYCLE DAY" kicker: 주기 일차 |
| estimate (n.) | 추정, 추정치 |
| range | 범위 |
| likely | 가능성이 높음 / ~ 가능성이 높아요; in short labels 예상 |
| expected / predicted | 예상 |
| confident (high) | 신뢰도 높음 |
| fair estimate (medium) | 신뢰도 보통 |
| rough estimate (low) | 신뢰도 낮음 |
| no estimate | 추정 없음 |
| ovulation | 배란 |
| fertile window | 가임기 |
| ovulation test (LH test) | 배란 테스트 (LH 테스트) |
| cervical mucus | 자궁경부 점액 |
| cervical position | 자궁경부 위치 |
| temperature | 체온 (BBT: 기초체온) |
| coverline | 기준선 |
| symptom | 증상 |
| cramps | 생리통 |
| mood | 기분 |
| energy | 에너지 |
| log (verb) | 기록하다; button: 기록 |
| note | 메모 |
| reminder | 미리 알림 (notification: 알림) |
| backup | 백업 |
| recovery code | 복구 코드 |
| export | 내보내기 |
| import | 가져오기 |
| Today / Calendar / Insights / Settings tabs | 오늘 / 캘린더 / 인사이트 / 설정 |
| life state | 생활 상태 |
| pregnant | 임신 중 |
| postpartum (recently gave birth) | 최근 출산 (산후) |
| breastfeeding | 모유 수유 중 |
| hormonal IUD | 호르몬 IUD |
| teen | 청소년 |
| privacy | 개인정보 (privacy policy: 개인정보 처리방침) |
| delete everything | 모두 삭제 |
| app lock | 앱 잠금 |
| "A doctor can help you check" | 의사와 함께 확인해 볼 수 있어요 |
| follicular / luteal phase | 난포기 / 황체기 |
| withdrawal bleed | 소퇴성 출혈 |
| typical (never "normal") | 일반적인 / 전형적인 |

## Avoided on purpose
- 안전 (safe), 위험 (risk), 피임 (contraception: only in `.options.` life-state labels),
  임신 가능성/확률 (chance of pregnancy), 진단 (diagnosis), 정상/비정상 (normal/abnormal),
  폐경 이행기 (perimenopause: only in `.options.` labels), "-야 해요 / 반드시" (must/should),
  소녀/숙녀/여성스러운/여성성 (girls/ladies/feminine/womanhood).
- "Combined pill" / "Progestogen-only pill" are rendered as 복합 알약 / 프로게스토겐 단일 알약
  (not ...피임약), mirroring the English, which avoids "contraceptive".
- "with whether protection was used" (health sync of sexual activity) is rendered as
  콘돔 사용 여부, the value the app actually logs.
