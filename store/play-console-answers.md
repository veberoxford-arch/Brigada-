# Ответы для разделов Play Console

Все ответы ниже соответствуют тому, что приложение действительно делает: у него нет разрешения на интернет, нет рекламы, нет аккаунтов, все данные лежат в закрытой папке приложения на телефоне.

Разрешения версии 2.0.0: `POST_NOTIFICATIONS` (напоминания), `RECEIVE_BOOT_COMPLETED` (восстановить напоминания после перезагрузки), `SCHEDULE_EXACT_ALARM` (напоминание точно в срок; пользователь сам включает его в настройках, без него напоминание может прийти на несколько минут позже), `USE_BIOMETRIC` (вход по отпечатку). Ни одно из них не даёт доступа к данным вне приложения. Если в Play Console появится вопрос о точных будильниках, ответ: напоминания о рабочих сменах, которые пользователь сам записал в календарь приложения.

## App content (Policy → App content)

| Раздел | Что выбрать |
|---|---|
| **Privacy policy** | Ссылка на опубликованную политику (см. README, шаг «Политика конфиденциальности»). |
| **App access** | *All functionality in my app is available without any access restrictions.* Код-пароль необязательный и ставится самим пользователем, поэтому для проверки ничего вводить не нужно. |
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
- **Phone screenshots** — `graphics/screenshot-ru-*.png` (для переводов — файлы с кодом своего языка). Google требует от 2 до 8 штук.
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

## Release notes для версии 2.0.0

```
<ru-RU>
Новый дизайн со стеклянными панелями и плавными анимациями. Налоги: готовые варианты для Словакии (DBPŠ, DoVP, DoPČ) и Чехии (DPP) и свои настройки. Напоминания о сменах и о том, чтобы записать смены. Код-пароль и вход по отпечатку. Экспорт смен в PDF за неделю, месяц, 3 месяца или год.
</ru-RU>
<uk>
Новий дизайн зі скляними панелями та плавними анімаціями. Податки: готові варіанти для Словаччини (DBPŠ, DoVP, DoPČ) і Чехії (DPP) та власні налаштування. Нагадування про зміни й про те, щоб записати зміни. Код-пароль і вхід за відбитком. Експорт змін у PDF за тиждень, місяць, 3 місяці або рік.
</uk>
<sk>
Nový dizajn so sklenenými panelmi a plynulými animáciami. Dane: hotové varianty pre Slovensko (DBPŠ, DoVP, DoPČ) a Česko (DPP) a vlastné nastavenia. Pripomienky zmien a zapísania zmien. Kód a prihlásenie odtlačkom. Export zmien do PDF za týždeň, mesiac, 3 mesiace alebo rok.
</sk>
<en-US>
New design with glass panels and smooth animations. Taxes: ready-made options for Slovakia (DBPŠ, DoVP, DoPČ) and Czechia (DPP), plus your own settings. Reminders for shifts and for logging them. Passcode and fingerprint unlock. Export shifts to PDF for a week, month, 3 months or a year.
</en-US>
```
