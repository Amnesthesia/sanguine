# Translating Sanguine

Brief for translators and the clinician who checks the result. Launch languages are en-AU, en-GB and en-US. The app is prepared for 20 more (`apps/mobile/src/i18n/languages.ts`, D-164): es, pt-BR, fr, de, zh-Hans, zh-Hant, ja, ko, hi, ar, ru, id, it, tr, pl, nl, vi, th, uk, bn. No shipped (reviewed) translation is machine translated. Each of the 20, and Swedish (`sv`, the test language), has an AI-made draft (D-164, D-165): labelled as a draft in the app, never chosen from the phone's language, with the regulatory rows left in English. Each draft comes with its term list (`terms/<tag>.md`), its forbidden-word list (`copy/forbidden/<tag>.json`) and the points its drafter was unsure of (`review-notes.md`); start from those. A human translation replaces the draft before the language can be marked reviewed. Arabic is drafted but hidden until right-to-left layout works.

## What you receive

`strings-<locale>.csv`, made by `pnpm i18n:extract <locale>` (for example `pnpm i18n:extract pl`). It has the same rows as the checked-in `strings-for-translation.csv` (`pnpm i18n:extract`), except that plural keys are spelled out in your language's forms (below). The columns:

| Column | Meaning |
| --- | --- |
| `key` | Identifier. Never change it. |
| `en_AU` | Source text. |
| `regulatory` | `yes` for fixed regulatory wording and health-flag text. |
| `context` | The part of the app the string appears in (first part of the key). |
| `translation` | You fill this in. |

## Rules

- Keep every `{placeholder}` exactly as written, in any position the grammar needs. `{lo}` and `{hi}` are numbers; `{point}` is a date.
- Keep the length within about 150 % of the English where you can: buttons and tab labels must fit a phone.
- Tone: calm and plain, the Clue register. Short sentences. No emoji, no exclamation marks, no "your body is telling you". The app addresses women; do not use "ladies", "girls", "feminine" or "womanhood" or their equivalents.
- Words that must have no equivalent in the text: safe, unsafe, protected, contraception, birth control, conceive, "fertile today", "chance of pregnancy", risk, diagnosis, any named condition, abnormal, and advice phrased as "should". Say "typical range" where English says it; never "normal".
- `regulatory = yes` rows are translated, not paraphrased: same claims, same limits, same order. A clinician or regulatory reviewer must approve each one before the language ships (PLAN.md §2.3, §11).
- Estimates are ranges. Never turn a range into a single date, and never turn "estimate" into a promise.
- Plurals: a key ending `_one`, `_few`, `_many`, `_other` (and `_zero`, `_two` for Arabic) is one form of a phrase chosen by a number; your sheet has exactly the forms your language uses (CLDR), each showing the English singular or plural. Polish, Russian and Ukrainian have `_one`, `_few`, `_many`, `_other`; Japanese, Korean, Chinese, Thai, Vietnamese and Indonesian only `_other`. Write each form in full.
- Some strings hold two numbers or a range ("{lo}–{hi} days", "{min} to {max} days"). They are not plural keys: phrase them so the noun agrees with any number, for example with a colon ("Dni: {lo}–{hi}").
- The six splash taglines (`app.taglines`) are the client's brand copy and stay in English; they are not in your sheet. So does the discreet icon's name, "Notes": Android shows that fixed label under the disguised icon, so wherever the text names it (`settings.privacy.discreetIconDesc*`) write "Notes", untranslated.
- A plural form may name `{count}` where the English form does not. Use it where your language's "one" form also covers other numbers: Russian and Ukrainian use it for 21, 31 and so on, so "your last period lasted" must say how many.
- The reminder rule strings (`settings.notifications.ruleBefore_*`, `ruleOnDay`) put `{event}` (`settings.notifications.event.*`) into a sentence, and those event names are used nowhere else, so they may carry the article or case the rule needs (French, German, Polish and Ukrainian do).
- Dates arrive already formatted in your language; do not add month names around a `{date}`, `{point}` or `{range}`.

## Returning your work

Send the CSV with the `translation` column filled for every row. The maintainer runs:

```sh
pnpm i18n:import de path/to/returned.csv
```

which rejects the file when a key is missing, empty or unknown, when a plural form your language needs is missing, when placeholders differ, or when a string is more than 150 % of the source, and otherwise writes `copy/de.json` and the translations index. Until the language is added to `REVIEWED` in `languages.ts` (after the clinician check) the import is a draft: the regulatory rows are dropped so the fixed English shows, the language is labelled as a draft in Settings > Language, and the app never picks it from the phone's language. A language appears in Settings > Language only when its file exists and passes `tools/ci/i18n.test.ts`; the forbidden-word test (`copy/copy.test.ts`) also checks the file against that language's own word list, which every draft has and the translator corrects.

## Not covered by the tool

Dates are written in the app's language with `Intl` (English keeps its fixed forms such as "10 Oct"); temperature units follow the device region. Right-to-left layout (Arabic) is not switched on yet: it needs expo-localization's `supportsRTL` (a native build) and a layout pass (BACKLOG P8-45). The store listing, the privacy policy and the consumer-health-data policy are translated separately and need legal review in each region.
