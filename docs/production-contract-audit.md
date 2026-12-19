# MASSAJ CRM — production API contract auditi

Sana: 2026-12-12, Asia/Tashkent. Audit faqat frontend doirasida bajarildi.
Bu hujjat statik contract tekshiruvi va autentifikatsiyasiz jonli tekshiruvlarni qayd etadi; authenticated browser QA natijalarini almashtirmaydi.

## Tekshiruv manbasi va qayta bajarish

- Jonli OpenAPI: `https://209.97.191.118/api/docs-json`.
- Jonli health: `https://209.97.191.118/api/v1/health`.
- `curl.exe` va Node `fetch` TLS tekshiruvini yoqilgan holda ishlatildi. `-k`, `rejectUnauthorized: false`, yoki TLS bypass ishlatilmadi.
- OpenAPI **HTTP 200**: 92 path, 114 HTTP operation, 31 schema.
- Health **HTTP 200**: database `up`, applied migrations 18, pending 0, unfinished 0; Redis o‘chirilgan.
- Mavjud API generator topilmadi; OpenAPI yetarli bo‘lmagan joylarda taxminiy generated response types yaratilmagan.

```powershell
node scripts/check-api-contract.mjs
node scripts/check-api-contract.mjs --list
# Oldindan yuklangan hujjat bilan offline tekshiruv:
node scripts/check-api-contract.mjs --file C:/path/to/openapi.json
```

Checker faqat OpenAPI hujjatini GET qiladi; login, cookie, credentials yoki mutation yubormaydi. Jonli fetch 30 soniyalik timeout va standart TLS tekshiruviga ega. `--file` natijasi aniq `offline` deb belgilanadi.

TypeScript AST/type checker quyidagilarni mavjud frontend API modullaridan o‘qiydi:

- literal va template endpointlar; path parameter nomlari normalizatsiyasi;
- HTTP method; release konfiguratsiyasidagi versioned workflow pathlari;
- request DTO maydonlari, required/optional mosligi, primitive turlar va literal enumlar;
- deklaratsiya qilingan query parameter nomlari va enumlari;
- refresh interceptorining alohida `POST /auth/refresh` endpointi.

`Record<string, unknown>` bilan berilgan dinamik payload/query to‘liq tekshirilgan deb ko‘rsatilmaydi. Checker bu holatlarni alohida limitation sifatida chiqaradi. Mutation yuborish orqali API sinov qilinmaydi.

## Modullar bo‘yicha contract xaritasi

Natija: **63 ta noyob frontend endpoint/method juftligi published production contractda mavjud**. Bir xil endpointdan foydalanadigan ikki method qayta sanalmaydi. To‘liq ro‘yxat `--list` orqali olinadi.

| Modul | Tekshirilgan chaqiruvlar | Contract natijasi | Jonli authenticated holati |
|---|---|---|---|
| Login/profil/sessiya | Login, refresh, logout, change-password, GET/PATCH me | Path, method va request maydonlari mos | Test account yoki mavjud sessiyasiz BLOCKED |
| Mijozlar | Parents list/create/update/status/archive/restore, parent/me | Mos; primary profile ID bilan auth user ID alohida | BLOCKED |
| Bolalar | Children list/create/update/archive/restore, parent link, child clinical lists | Mos; MALE/FEMALE enumlari va birthDate maydoni tekshirildi | BLOCKED |
| Xizmatlar | Services list/create/update/archive/restore | Mos; narx UZS, `/100` yoki `*100` transform qilinmaydi | BLOCKED |
| Kurslar | Service assignments list/create/extend | Mos; required startDate/workingDays/idempotencyKey | BLOCKED; bazaga test kurs yaratilmagan |
| Qabul va davomat | Appointments list/create, atomic attendance commit | Mos; expectedVersion va PRESENT/ABSENT contracti mavjud | BLOCKED; production attendance o‘zgartirilmagan |
| Kassa | Payments, top-up, transactions, debtors, parent balance | Mos; offline CASH/CARD/TRANSFER enumlari saqlangan | BLOCKED; real pul operatsiyasi bajarilmagan |
| Hisobotlar | Dashboard, revenue, debt, financial report | Mos; date/period va pagination query nomlari tekshirildi | BLOCKED |
| Sozlamalar | Settings GET/PATCH, activity logs | Mos; centerName/phone/address/workingHours ishlatiladi | BLOCKED |
| Bildirishnomalar | List, mark read/unread, read-all | Mos; read-all PATCH methodi tasdiqlangan | BLOCKED |
| Ota-onalar kabineti | My children/assessments/progress/attendance/payments/transactions/balance | Parent-scoped endpointlar mavjud | BLOCKED |
| Qo‘shimcha mavjud API | Specialists list, admin update | Mos; yangi endpoint qo‘shilmagan | BLOCKED |

Ownerning 7 asosiy workspace bo‘limi saqlanadi: bosh sahifa, mijozlar, qabul/davomat, xizmatlar, kassa, hisobotlar va sozlamalar. Legacy redirectlar hamda parent routelar frontend routeridan tekshirildi. Bu contract auditi sahifadagi barcha tugmalar jonli ishlaganini anglatmaydi.

## Aniqlangan va tuzatilgan type nomuvofiqligi

`src/services/api/types.ts` ichidagi `CreateAssessmentDto` legacy kuzatuv maydonlari (`movement`, `coordination`, `flexibility`, `activityTolerance`, `sessionResponse`) `string | number | null` qabul qilardi. Jonli OpenAPI bu maydonlarni matn sifatida deklaratsiya qiladi. Sonli baholar uchun alohida `*Score` maydonlari mavjud.

Tuzatish: kuzatuv maydonlari optional `string` bilan contractga moslashtirildi; sonli va nullable `*Score` maydonlari saqlandi. Response normalizerning tarixiy matnlarni o‘qishi o‘zgartirilmadi. Bu statik request type tuzatishi; production API orqali assessment yozilgan deb hisoblanmaydi.

Yangi checker dastlab aynan shu 5 ta type nomuvofiqligini aniqladi; tuzatishdan keyin jonli contract tekshiruvi PASS bo‘ldi.

## Biznes mantig‘i bo‘yicha manba tekshiruvi

- Oila hisobi parent profile ID bo‘yicha ishlatiladi; `authUserId` alohida saqlanadi.
- Davomat amali `/appointments/{id}/attendance` orqali bitta atomic backend request yuboradi. Frontend seans, qarz yoki ledger charge ishlab chiqarmaydi; confirmed backend appointment/assignment/account natijasi qo‘llanadi.
- `PRESENT` va `ABSENT` enumlari `CommitAttendanceDto` bilan mos. ABSENT uchun seans kamayishini tekshirish isolated backend sinovini talab qiladi.
- Assignment va appointment narxi backend snapshotidan olinadi; narx serverdan tasdiqlanmaganda frontend moliyaviy natija o‘ylab topmaydi.
- Payment top-up `parentId`, butun UZS amount, offline method va idempotency key bilan yuboriladi. Bir xil noaniq natijaga qayta urinishda pending operation key saqlanadi.
- Parent ledger parent ID mosligini tekshiradi; global ledger parent kabinetiga berilmaydi.
- To‘liq ro‘yxatlar mavjud paginator orqali barcha sahifalarni o‘qiydi; server takroriy full page qaytarsa xato beradi, partial history moliyaviy haqiqat deb qabul qilinmaydi.
- Production API uchun mock transport, demo account yoki yashirin fixture fallback topilmadi. `src/test` va `*.test.*` sinov ma’lumotlari production API o‘rnida ishlatilmaydi.
- `DebtorsPage` API xatosini yutib yuborishi UI auditiga yuborildi; bu hisobotdagi contract PASS ushbu UI holatini PASS deb belgilamaydi.

## Jonli read-only authorization tekshiruvi

Credentialsiz quyidagi 10 ta GET bajarildi. Hammasi **HTTP 401**, backend code **UNAUTHORIZED** qaytardi:

`/auth/me`, `/parents?limit=1`, `/children?limit=1`, `/services`, `/appointments?limit=1`, `/payments?limit=1`, `/transactions?limit=1`, `/settings`, `/reports/financial?limit=1`, `/parent/my-children?limit=1`.

Bu anonymous access bloklanganini tasdiqlaydi; ADMIN/PARENT role ajratilishi yoki IDOR ishlashini tasdiqlamaydi. Password, access token, refresh cookie yoki boshqa secret chiqarilmadi.

## Testlar va chegaralar

| Tekshiruv | Natija | Izoh |
|---|---|---|
| TLS-validated jonli OpenAPI GET | PASS | HTTP 200 |
| TLS-validated jonli health GET | PASS | HTTP 200, database/migrations up |
| Frontend API contract checker | PASS | 63 noyob endpoint/method juftligi |
| Checker negative control | PASS | Offline specdan services path olib tashlanganda va FEMALE enum chiqarilganda 3 nomuvofiqlik, exit code 1 |
| Targeted Vitest | PASS | 5 fayl, 28 test; mocked/unit, jonli mutation emas |
| Jonli authenticated CRUD va refresh rotation | BLOCKED | Contract auditida test account yoki isolated test environment berilmagan |
| Jonli role/IDOR va moliyaviy atomiklik | BLOCKED | Ruxsatli test accountlar hamda isolated data kerak |
| Production mutations | BAJARILMAGAN | Mijoz, kurs, payment, attendance yaratilmadi yoki o‘zgartirilmadi |

Targeted Vitest fayllari: `src/services/api/workflow.test.ts`, `src/services/api.p8.test.ts`, `src/services/family-wallet.test.ts`, `src/features/children/ChildServices.test.tsx`, `src/features/attendance/AttendancePage.test.tsx`.

## OpenAPI cheklovlari va aniq keyingi ishlar

1. **114/114 HTTP operationda success response schema yo‘q.** Shu sababli envelope, nullability, assignment/appointment price snapshot va attendance commitning to‘liq response strukturasini Swagger bilan tasdiqlab bo‘lmaydi.
2. Pagination `page`/`limit` primitive son o‘rniga `Object` reference bilan berilgan; ayrim maksimum/defaultlar bor, ammo primitive type contracti to‘liq emas.
3. Bir nechta nullable matn/son DTO propertylari `type: object` deb hujjatlashtirilgan. Masalan `CreateParentDto.address`, `CreateServiceDto.description`, nullable assessment scorelari, `CreateAppointmentDto.startTime`.
4. Bearer security mavjud, lekin operationlarda ruxsatli rolelar metadata sifatida berilmagan. Cookie contractdagi `refresh_token` security scheme browser cookie atributlarini tasdiqlamaydi; Secure/HttpOnly/SameSite va proxy forwarding real login bilan tekshirilishi kerak.
5. Workflow appointment create/top-up va appointment query signaturelari `Record` bo‘lgani uchun barcha maydonlarni statik tekshirish imkoni cheklangan. Checker buni aniq chiqaradi; frontend endpoint taxmin qilmaydi.

### Minimal backend hujjatlashtirish vazifasi

Backendning mavjud biznes qoidalari va auth himoyasini o‘zgartirmasdan:

- Swagger response DTO va `ApiOkResponse`/`ApiCreatedResponse` schema qo‘shilsin, jumladan auth, pagination, service assignments, appointments, atomic attendance va top-up javoblari.
- Pagination parameterlari `Number`, nullable matn/sonlar esa aniq primitive turi bilan dekoratsiya qilinsin.
- Allowed roles hamda 400/401/403/409/422/429/5xx error envelopelari hujjatlashtirilsin.
- Reproduce: `GET /api/docs-json`; operationlarning success `responses[*].content` qiymatlari yo‘q, yuqoridagi DTO property type qiymatlari noto‘liq.
- Done: qayta yuklangan OpenAPI response schema, query type va nullable primitive type orqali frontend client validationni to‘liq qo‘llab-quvvatlaydi.

Bu vazifa backendga o‘zgartirish kiritish emas; frontend contract auditida topilgan aniq hujjatlashtirish bo‘shlig‘i.
