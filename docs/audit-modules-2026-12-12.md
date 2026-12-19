# MASSAJ CRM — modullar, QA va regressiya auditi

Sana: 2026-12-12, Asia/Tashkent. Scope: faqat frontend, `final-frontend`.
Bu hujjat kod va avtomatlashtirilgan fixture testlari natijalarini jonli authenticated
acceptance bilan aralashtirmaydi. Test account yoki izolyatsiya qilingan muhitsiz
productionda mijoz, xizmat, davomat yoki pul operatsiyasi yaratilmaydi.

## 🧠 Auto-detect

Loyiha turi: xizmat ko‘rsatish markazi uchun CRM / ichki boshqaruv tizimi,
ota-onalar kabineti va umumiy oilaviy wallet. Ishonch: yuqori.
Asoslar: `/dashboard`, `/parents`, `/children`, `/appointments`, `/payments`,
`/transactions` va parent-scoped gatewaylar.
Maxsus checklist: role scope, family profile ID, atomic davomat va billing,
backend narx snapshoti, offline to‘lov va idempotency.

## 🗺️ Barcha route xaritasi

Manba: `src/router.tsx`. 46 konkret route, ulardan 22 tasi legacy redirect;
qo‘shimcha bitta wildcard 404. Workspace tablari alohida route deb sanalmaydi.
Owner guruhiga `SUPER_ADMIN` yoki `ADMIN`, parent guruhiga `PARENT` kerak.
Legacy specialist yo‘llari owner rolelari bilan qo‘riqlangan; yangi specialist
foydalanuvchi oqimi yoki backend endpointi yaratilmagan.

| Route | Sahifa / yo‘nalish | Auth |
|---|---|---|
| `/` | Sessiya roliga qarab yo‘naltirish | Sessiyaga bog‘liq |
| `/login` | Kirish | Yo‘q |
| `/403` | Ruxsat yo‘q | Yo‘q |
| `/404` | Topilmadi | Yo‘q |
| `/dashboard/super-admin` | Bosh sahifa | Owner |
| `/dashboard/super-admin/admins` | Redirect: settings?tab=profile | Owner |
| `/dashboard/super-admin/employees` | Redirect: settings?tab=profile | Owner |
| `/dashboard/super-admin/specialists` | Redirect: settings?tab=profile | Owner |
| `/dashboard/super-admin/clients` | Mijozlar: bolalar / ota-onalar | Owner |
| `/dashboard/super-admin/parents` | Ota-onalar | Owner |
| `/dashboard/super-admin/children` | Bolalar va klinik kartalar | Owner |
| `/dashboard/super-admin/schedule` | Redirect: attendance | Owner |
| `/dashboard/super-admin/attendance` | Qabul / davomat | Owner |
| `/dashboard/super-admin/services` | Xizmatlar | Owner |
| `/dashboard/super-admin/assessments` | Redirect: children?section=assessments | Owner |
| `/dashboard/super-admin/progress` | Redirect: children?section=progress | Owner |
| `/dashboard/super-admin/goals` | Redirect: children?section=progress | Owner |
| `/dashboard/super-admin/payments` | Redirect: cash?tab=payments | Owner |
| `/dashboard/super-admin/transactions` | Redirect: cash?tab=transactions | Owner |
| `/dashboard/super-admin/balance` | Redirect: cash?tab=payments | Owner |
| `/dashboard/super-admin/cash` | Kassa: to‘lov/balans/qarz/harakat | Owner |
| `/dashboard/super-admin/debtors` | Qarzdorlar | Owner |
| `/dashboard/super-admin/analytics` | Redirect: reports?tab=analytics | Owner |
| `/dashboard/super-admin/reports` | Hisobot va tahlil | Owner |
| `/dashboard/super-admin/notifications` | Bildirishnomalar | Owner |
| `/dashboard/super-admin/activity-logs` | Redirect: settings?tab=activity | Owner |
| `/dashboard/super-admin/settings` | Markaz/profil/faollik | Owner |
| `/dashboard/super-admin/profile` | Redirect: settings?tab=profile | Owner |
| `/dashboard/specialist` | Redirect: owner bosh sahifa | Owner |
| `/dashboard/specialist/schedule` | Redirect: owner attendance | Owner |
| `/dashboard/specialist/attendance` | Redirect: owner attendance | Owner |
| `/dashboard/specialist/children` | Redirect: owner children | Owner |
| `/dashboard/specialist/assessments` | Redirect: owner children?section=assessments | Owner |
| `/dashboard/specialist/progress` | Redirect: owner children?section=progress | Owner |
| `/dashboard/specialist/goals` | Redirect: owner children?section=progress | Owner |
| `/dashboard/specialist/notifications` | Redirect: owner notifications | Owner |
| `/dashboard/specialist/profile` | Redirect: owner settings?tab=profile | Owner |
| `/dashboard/parent` | Ota-ona bosh sahifa | Parent |
| `/dashboard/parent/children` | Farzandlar | Parent |
| `/dashboard/parent/progress` | Rivojlanish | Parent |
| `/dashboard/parent/payments` | To‘lovlar tarixi | Parent |
| `/dashboard/parent/transactions` | Oila pul harakatlari | Parent |
| `/dashboard/parent/balance` | Oila moliyasi tablari | Parent |
| `/dashboard/parent/debt` | Oila qarzi | Parent |
| `/dashboard/parent/notifications` | Shaxsiy bildirishnomalar | Parent |
| `/dashboard/parent/profile` | Shaxsiy profil va parol | Parent |
| `*` | 404 | Yo‘q |

## 🧪 QA Lead — sahifalar va mavjud amallar

Quyidagi jadvaldagi statik natijalar haqiqiy authenticated CRUD muvaffaqiyati
emas. Har bir modulning jonli test holati alohida **BLOCKED**: ruxsatli test
account / productionga mos isolated muhit berilmagan. O‘qilgan koddan
aniqlanmaydigan backend holati haqida PASS yozilmagan.

| Sahifa / komponent | Manbada tekshirilgan amallar va holatlar | Statik xulosa / cheklov |
|---|---|---|
| Login | Telefon normalizatsiyasi, validation, loading, parol ko‘rsatish, login xatosi, yordam modali | Haqiqiy sessiya testi BLOCKED |
| Owner bosh sahifa | `analytics/dashboard`, yangilash, loading, xato/retry, backend statistika | Nol/fake statistika fallbacki yo‘q; contract javob schemalari yetishmaydi |
| Clients workspace | Bolalar / ota-onalar tablari, URL `tab`, orqaga/oldinga saqlanishi | 7 asosiy bo‘lim o‘zgarmagan |
| ParentsPage | Qidiruv/filtr, tahrir modali, status, archive/restore, notes, bolalar hisobi | Restore xatosida activate fallback tuzatildi |
| CreateParentForm | Zod/resolver, kuchli parol generatsiyasi, duplicate phone xatosi, maydonlar saqlanishi | Store hardcoded parol fallbacki olib tashlandi |
| ChildrenPage | Qidiruv/status/filtr, kartochka/jadval, tahrir, archive/restore, klinik tablar | Parent faqat o‘z profile ID bilan filtrlanadi |
| CreateChildForm | Ism/birth/gender/parent validation, busy, server error, form ma’lumoti saqlanishi | Create va link ikki API; link xatosi alohida warning, qayta child yaratishga undamaydi |
| ChildServices | List/loading/error/retry, xizmat biriktirish/uzaytirish, form busy/idempotency | Narx backend snapshotidan; haqiqiy mutation BLOCKED |
| Qabul/davomat | Kun/hafta, sana/qidiruv/holat filtr, create, PRESENT/ABSENT, qayta rejalash | Commit bitta atomic endpoint; expectedVersion va qayta urinish kaliti saqlanadi |
| Xizmatlar | Create/edit modal, price/duration validation, archive/restore, busy/error/empty | Eski biriktirish narxi frontendda qayta hisoblanmaydi |
| Kassa/to‘lovlar | Parent/amount/method/note, pending retry, error/success, receipt, tarix filtrlar | Real moliyaviy operatsiya bajarilmadi; journal session guard tuzatildi |
| Oilalar balansi | Backend account, parent list, top-up link, unconfirmed/error holat | Bitta oila — bitta account; balans kalkulyatori fallbacki yo‘q |
| Qarzdorlar | Owner API pagination/search/retry, parent o‘z accounti | API xatosini empty success deb ko‘rsatmaslik baseline o‘zgarishda mavjud |
| TransactionsPage | Backend ledger list, yo‘nalish/type/date/search, tafsilot modal/CSV | Summalar confirmed ledgerdan; reload persistence runtime BLOCKED |
| Hisobotlar | Finance/attendance/sessions/children, sana/qidiruv, pagination, CSV/JSON | Backend yozuvlaridan shakllanadi; PRESENT + actualArrivalTime seansga kiritiladi |
| AnalyticsPage | Period tablari, revenue/debt parallel, loading/error/retry | Old period javobi yangi periodni almashtirmaslik baseline regressionlari bor |
| SettingsPage | Markaz/telefon/manzil/ish vaqti, validation, submit busy/error | Async settings kelganda tegilmagan forma yangilanishi baseline tuzatishda bor |
| ProfilePage | Ism/telefon/parol, currentPassword, error, yangi telefon bilan qayta login | Telefon almashganda eski sessionlar backend orqali bekor qilinishi runtime BLOCKED |
| ActivityLogsPage | Backend jurnal, filtr/qidiruv/export | Auditning to‘liqligi backend natijasiga bog‘liq |
| NotificationsPage/Header | Tab/search/read/unread/all/pagination, deep links, loading/error | Individual read/unread endi PATCH tasdiqidan keyin; duplicate PATCH bloklanadi |
| ParentDashboard | Farzandlar, keyingi qabul, davomat, qaydlar, oilaviy wallet | Noma’lum account `Tasdiqlanmagan`; fake moliya yo‘q |
| ProgressPage/AssessmentsPage | Child scope, klinik kuzatuv, matn/ball/null, modal validation | Parent boshqalarning bolalari yoki qaydlariga frontenddan yo‘l olmaydi; server role/IDOR testi BLOCKED |
| BalancePage/ParentFinancePage | Balans/to‘lov/harakat/qarz tablari, account error | Account backend-authoritative |
| ParentTransactionsPage | Parent-scoped ledger, loading/error/retry/empty, actor remount | Har row parent ID tekshiradi; release workflow bilan to‘liq pagination |
| ProtectedRoute/RoleRedirect | Auth, role, session-restoration gate, 403/404 | Transient refresh xatosi endi caught; role tasdiqlanmaguncha protected UI ochilmaydi |
| DashboardLayout | Sidebar/header, mobile menyu, sinxronlash warning/retry, toast, error boundary | Desktop/tablet/mobile haqiqiy responsive tasdiqi alohida browser evidence talab qiladi |

### Aniqlangan va tuzatilgan 5 muammo

1. `src/store/index.ts`, `markNotificationRead/Unread`: local state va counter PATCHdan
   oldin o‘zgarar, rejection faqat console warning bo‘lardi. Endi server tasdiqi,
   bir notification/session uchun single-flight, rejected state saqlanishi,
   tushunarli error toast va session epoch guard bor.
2. `recordPayment`: muvaffaqiyatli top-updan keyingi journal fetch tugaguncha
   session almashsa, eski account tranzaksiyalari yangi sessionga yozilishi mumkin
   edi. Endi actor va sessionVersion oldin/keyin tekshiriladi; stale error ham
   yangi sessionga yozilmaydi. Yangi moliyaviy retry qo‘shilmadi.
3. `updateParent`: archived restore har qanday xatosida activate yuborilardi.
   Endi asl 403/5xx xatosi saqlanadi va ikkinchi mutation yuborilmaydi.
4. `createParent`: caller parol bermasa umumiy hardcoded parol yuborilardi.
   Endi mavjud UI/DTO qoidalariga mos explicit parol talab qilinadi. Caller
   paroli trim qilinmaydi, secret log/commit qilinmaydi.
5. `fetchInitialData`: refresh main trydan tashqarida bo‘lgani sabab transient
   refresh rejection unhandled bo‘lishi mumkin edi. Endi loading tugaydi,
   localized xato/retry ko‘rinadi, session restoration gate saqlanadi va eski
   session xatosi yangisiga yozilmaydi. Rotating refresh avtomatik qayta yuborilmaydi.

## 📦 Product Manager

Ownerning 7 asosiy bo‘limi va parent kabineti saqlangan. Happy-path foizi,
onboarding konversiyasi va foydalanish tezligi o‘lchanmagan; taxminiy ball berilmadi.
Mavjud scopega yangi billing, mini-app, marketing yoki demo modul qo‘shilmadi.
Eng katta release friction — haqiqiy login/cookie/proxy acceptance dalili yo‘qligi.

Yetishmayotgan yangi mahsulot sahifasi bu integratsiya uchun tasdiqlangan blocker
sifatida topilmadi. 403, 404 va route/component error boundary mavjud. Backend
auth, hisoblar, role/IDOR va persistence acceptance uchun test accountlar kerak.
Tasdiqsiz real account, mijoz, payment yoki attendance yaratish yechim emas.

## 🔁 Regression Tracker

| ID | Muammo | Holat | Dalil |
|---|---|---|---|
| BUG-QA-001 | Read/unread PATCH rad etilganda yolg‘on local success | Tuzatildi; unit regression | `src/store/mutation-safety.test.ts` |
| BUG-QA-002 | Payment journalning eski sessiondan yozilishi | Tuzatildi; delayed response regression | Shu testda resolve/reject/same-user-new-session |
| BUG-QA-003 | Restore xatosidan keyin activate yuborilishi | Tuzatildi; 403 regression | Shu testda asl error va call count |
| BUG-QA-004 | Parent uchun hardcoded default parol | Tuzatildi; input rejection regression | Shu testda absent/empty/weak va explicit unchanged |
| BUG-QA-005 | Transient refresh storega unhandled rejection | Tuzatildi; production loader regression | `src/store/session-restoration.test.ts` |
| LIVE-001 | Authenticated login/refresh/logout/protected CRUD | BLOCKED | Test account / isolated environment kerak |
| LIVE-002 | ABSENT seansni kamaytirmasligi, PRESENT billing atomikligi | BLOCKED | Production pul/davomat mutationi bajarilmadi |
| LIVE-003 | Backend response DTO/envelope/nullability contracti | BLOCKED | Published OpenAPI response schemas to‘liq emas |

Test fixturelari production dalili emas. Unit testlar transportni aniq mock qiladi;
umumiy test setup tasodifiy jonli HTTPni rad etadi. Targeted/full suite sonlari va
yakuniy gate natijalari asosiy integration hisobotida qayd etiladi.

## 🎟️ Sprint Planner

| Ticket | Tur / mas’ul | Sprint / taxmin | Done mezoni | Holat |
|---|---|---|---|---|
| TICKET-QA-001 Read/unread persistence | Bug / Frontend | Bug Sprint / 2h | Rejection state saqlanadi, duplicate bitta PATCH, stale response ignored | Implemented + regression tests |
| TICKET-QA-002 Journal isolation | Security / Frontend | Bug Sprint / 1h | Logout yoki bir userning yangi sessioni eski journalni qabul qilmaydi | Implemented + regression tests |
| TICKET-QA-003 Restore error | Bug / Frontend | Bug Sprint / 0.5h | POST restore 403 -> asl error, activate 0 call | Implemented + regression tests |
| TICKET-QA-004 Explicit password | Security / Frontend | Bug Sprint / 0.5h | Missing/weak parol HTTPsiz rad, caller secret o‘zgarmaydi | Implemented + regression tests |
| TICKET-QA-005 Refresh error UX | Bug / Frontend | Bug Sprint / 1h | No unhandled promise; pending gate + retry; stale failure ignored | Implemented + regression tests |
| TICKET-LIVE-001 Authorized acceptance | QA / Owner + QA | Release gate / 0.5k | Login/cookie rotation/reload/logout, CRUD va persistence isolated muhitda dalil bilan | BLOCKED |
| TICKET-LIVE-002 Contract docs | Docs / Backend owner | Sprint N / 1k | Response schema, nullable/query primitives, role/error metadata | Frontend scope tashqarisidagi topshiriq |

Backlog/feature roadmap: audit tasdiqlamagan yangi sahifalar kiritilmadi.
Bu hujjat hech bir ticket uchun tashqi code review yoki live acceptance o‘tganini
da’vo qilmaydi. Yakuniy production-ready hukmi barcha real release gatlariga bog‘liq.
