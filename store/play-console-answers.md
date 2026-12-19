# Ответы для разделов Play Console

Все ответы ниже соответствуют тому, что приложение действительно делает: у него нет разрешения на интернет, нет рекламы, нет аккаунтов, все данные лежат в закрытой папке приложения на телефоне.

## App content (Policy → App content)

| Раздел | Что выбрать |
|---|---|
| **Privacy policy** | Ссылка на опубликованную политику (см. README, шаг «Политика конфиденциальности»). |
| **App access** | *All functionality in my app is available without any access restrictions.* |
| **Ads** | *No, my app does not contain ads.* |
| **Content rating** | Категория *All Other App Types*. На все вопросы о насилии, сексуальном контенте, языке, наркотиках, азартных играх — **No**. Пользователи не общаются между собой и ничем не делятся: **No**. Местоположение не передаётся: **No**. Покупок нет: **No**. Ожидаемый результат: PEGI 3 / Everyone. |
| **Target audience** | Возраст: **16–17** и **18 and over** (не выбирай группы младше 13, иначе включатся правила Families). Привлекательность для детей: **No**. |
| **News apps** | *No.* |
| **Data safety** | См. ниже. |
| **Government apps** | *No.* |
| **Financial features** | *My app doesn't provide any of these financial features* (это калькулятор, а не банк, кредит или платёжный сервис). |
| **Health apps** | *My app does not have any health features.* |
| **Advertising ID** | *No* — приложение его не использует. |

## Data safety

1. *Does your app collect or share any of the required user data types?* → **No**.
   По определению Google данные, которые не покидают устройство, не считаются собранными. Приложение не может отправить их никуда.
2. Раздел на этом закончится. Если Play всё же спросит:
   - *Is all of the user data collected by your app encrypted in transit?* → не применимо, данные не передаются.
   - *Do you provide a way for users to request that their data is deleted?* → данные удаляются удалением приложения или очисткой его данных.

## Main store listing

- **App name / short / full description** — из `listing.md`.
- **App icon** — `graphics/icon-512.png`.
- **Feature graphic** — `graphics/feature-ru.png` (для переводов — `feature-uk.png`, `feature-sk.png`, `feature-en.png`).
- **Phone screenshots** — `graphics/screenshot-ru-1-week.png` … `screenshot-ru-6-calc.png` (для переводов — файлы с кодом своего языка). Google требует от 2 до 8 штук, здесь 6.
- **App category** — *Productivity*.
- **Contact details** — e-mail обязателен (тот же, что в политике). Телефон и сайт — по желанию.

## Release notes для версии 1.0.0

```
<ru-RU>
Первая версия: смены по неделям, расчёт зарплаты, отчислений и налога по DBPŠ, выплаты, аналитика, заметки о местах и калькулятор.
</ru-RU>
<uk>
Перша версія: зміни по тижнях, розрахунок зарплати, внесків і податку за DBPŠ, виплати, аналітика, нотатки про місця та калькулятор.
</uk>
<sk>
Prvá verzia: zmeny po týždňoch, výpočet výplaty, odvodov a dane pre DBPŠ, výplaty, analytika, poznámky o miestach a kalkulačka.
</sk>
<en-US>
First version: weekly shifts, pay, contribution and tax estimates for DBPŠ, payouts, stats, notes on places and a calculator.
</en-US>
```
