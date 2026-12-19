# MASSAJ CRM — arxitektura, autentifikatsiya va API contract auditi

Sana: 2026-12-12, Asia/Tashkent. Doira: faqat frontend. Backend kodi, backend `.env`, production mijozlar, davomat va moliyaviy yozuvlar o‘zgartirilmadi.

## 🧠 Auto-detect

Turi: bolalar massaji va reabilitatsiya markazi uchun ichki CRM / booking tizimi. Ishonch: yuqori. Dalillar: `/dashboard/super-admin`, `/dashboard/parent`, xizmat biriktirish, qabul, davomat va oila wallet API modullari. Maxsus tekshiruvlar: rol va tenant chegaralari, backend-authoritative moliyaviy hisob, cookie session rotation, atomic attendance va idempotency.

## 🔥 System Architect — aniq muammolar va yechimlar

### AUTH-001 — retry boshqa sessiyaga o‘tib ketishi

- Joy: `src/services/api/client.ts`, serialization retry, gateway GET retry va network GET retry bloklari.
- Muammo: dastlabki session epoch javobdan keyin tekshirilgan, lekin backoff davomida hisobdan chiqish yoki boshqa hisobga kirishdan keyin rekursiv `request()` yangi epochni qabul qilgan.
- Ta’sir: eski GET yoki `SERIALIZATION_RETRY_EXHAUSTED` javobini olgan eski moliyaviy POST yangi hisob tokeni bilan qayta yuborilishi mumkin edi. Bu navbatdagi yo‘lovchini tekshirib, eski egasining yukini unga topshiradigan eshik edi.
- Tuzatish: uchta retry kutishidan keyin ham dastlabki epoch tekshiriladi; o‘zgargan bo‘lsa `SESSION_CHANGED` xatosi, yangi fetch yuborilmaydi.
- Regression: gateway GET, network GET va financial POST uchun logout/new-login kombinatsiyalari — 6 sinov.

### AUTH-002 — credential rotationni noaniq javobdan keyin avtomatik takrorlash

- Joy: `ApiClient.refreshAccessToken()`.
- Muammo: refresh POST network xatosi yoki 502/503/504dan keyin avtomatik takrorlangan. Backend credentialni rotate qilib ulgurganini bunday javob bilan inkor qilib bo‘lmaydi.
- Ta’sir: eski refresh credentialning avtomatik qayta ishlatilishi sessiyani buzishi mumkin; gateway xatosini expired session sifatida ko‘rsatish ham noto‘g‘ri.
- Tuzatish: refresh bitta urinish qiladi, concurrent callerlar shu bitta promisega qo‘shiladi. Transient holat o‘zbekcha `ApiError` bilan tugaydi, cookie revoke qilinmaydi va `auth:session-expired` hodisasi chiqarilmaydi. Keyingi ataylab boshlangan tekshiruv alohida urinish. Refresh 401/403 bo‘lsa yangi refreshlar yangi login boshlanguncha to‘xtaydi.
- Qo‘shimcha: failed proactive refresh protected requestni tokensiz yuborishga olib kelmaydi. Login/logout pending refreshning xatosini yutadi, lekin uning cookie natijasi tugashini kutadi.
- Regression: 502/503/504, network, timeout, concurrent failure, explicit recovery va failed refreshdan keyingi login.

### AUTH-003 — login/logout cookie tartibi

- Joy: `src/services/api/auth.ts`, `AuthApi.login()` va `logout()`.
- Muammo: parallel loginlar bir-biriga mos kelmaydigan cookie natijalarini yozishi mumkin; eski login so‘rovi logoutdan keyin Set-Cookie yozsa, lokal epoch tekshiruvi server cookie revocationini ta’minlamaydi.
- Tuzatish: concurrent login yangi so‘rov yubormasdan `LOGIN_IN_PROGRESS` qaytaradi; kutayotgan login epoch o‘zgarganini tekshiradi. Logout haqiqatan yuborilgan login POST promise tugashini kutadi, keyin logout POST bilan cookie revoke qiladi. Oldingi logoutni kutayotgan login bilan deadlock yaratilmaydi: faqat real network POST promise kutiladi.
- Regression: parallel turli login, refreshni kutayotganda logout, kechikkan login → oxirgi cookie yozuvchi logout tartibi, successful first login.

Arxitektura hukmi: bu kodning asosiy API modullari ajratilgan, lekin sessiya chegarasi backoff va cookie yozilish tartibida ham bir xil kuchga ega bo‘lishi kerak. Mock sinovlaridagi yashil belgi haqiqiy proxy cookie tekshiruvining o‘rnini bosa olmaydi.

## 🔐 Security Engineer

| Tekshiruv | Natija | Dalil / chegara |
|---|---|---|
| Access token memory ichida | PASS — manba va unit | `ApiClient.token`; local/session storage token kalitlari tozalanadi |
| Refresh token JS storagega yozilmaydi | PASS — manba va unit | `setRefreshToken` faqat eski kalitlarni o‘chiradi; refresh `{}` va cookie bilan yuboriladi |
| Credentials include | PASS — manba va unit | Oddiy va refresh fetch `credentials: include` |
| Single-flight refresh | PASS — unit | Concurrent protected va refresh callerlar bitta refreshni bo‘lishadi |
| Refresh noaniq natijasini replay qilmaslik | PASS — unit | Gateway/network/timeoutda bitta POST; cookie revoke qilinmaydi |
| Logoutdan keyin late response qayta user o‘rnatmaydi | PASS — unit | Response, JSON parse va retry backoff epoch guardlari |
| Login/logout cookie yozish tartibi | PASS — mocked order | Haqiqiy Set-Cookie/HttpOnly atributlari uchun authenticated browser testi kerak |
| Protected 403ni refresh bilan yashirmaslik | PASS — unit | 403 permission xatosi alohida qaytadi |
| Rol bo‘yicha route guard | PASS — manba; live BLOCKED | Owner: SUPER_ADMIN/ADMIN; parent: PARENT; SPECIALIST uchun 403 yo‘li |
| Telefon o‘zgartirishdan keyin qayta login | PASS — manba; live BLOCKED | Profil PATCH joriy parol bilan; muvaffaqiyatdan keyin logout |
| Secure / HttpOnly / SameSite cookie atributlari | BLOCKED | Real test account/sessiya taqdim etilmagan |
| Refresh token server rotation/revocation | BLOCKED — live | Haqiqiy login/refresh/logout talab etiladi |
| ADMIN/PARENT IDOR va backend RBAC | BLOCKED — live | Ruxsatli ikki rol accounti va izolyatsiya qilingan data kerak |
| Production mutation | BAJARILMAGAN | Mijoz yoki moliyaviy yozuv yaratilmagan/o‘zgartirilmagan |

OWASP Top 10 tekshiruvi chegaralari:

- A01 Broken Access Control: frontend guardlar ko‘rildi; server role/IDOR isboti yo‘q.
- A02 Cryptographic Failures: jonli OpenAPI standart TLS tekshiruvi bilan o‘qildi; TLS bypass yo‘q; cookie atributlari BLOCKED.
- A03 Injection: frontend API JSON requestlari; server SQL/command injection doiradan tashqarida.
- A04 Insecure Design: session epoch, ambiguous refresh replay va cookie ordering tuzatildi; moliyaviy idempotency backend contractiga bog‘liq.
- A05 Security Misconfiguration: same-origin proxy va release config ko‘rildi; production Vercel sozlamalari uchun platforma access kerak.
- A06 Vulnerable Components: root agent dependency auditida react-router advisories topdi va `react-router-dom ~7.18.5` orqali 7.18.7ga yangiladi; `set-cookie-parser` 2.7.3. Root yakuniy `npm audit` tekshiruvini qayd etadi. Bu SPAda exploit tasdiqlangan degani emas. Manbalar: [GHSA-2rq8-3rm6-2w8f](https://github.com/advisories/GHSA-2rq8-3rm6-2w8f), [GHSA-qhgm-jj2j-75wj](https://github.com/advisories/GHSA-qhgm-jj2j-75wj).
- A07 Identification and Authentication Failures: frontend concurrency regressionlari PASS; brute force, hashing va real server session lifecycle BLOCKED/doiradan tashqarida.
- A08 Software and Data Integrity Failures: API response epoch chegaralari tekshirildi; CI/deployment integrity bu frontend source sinovidan to‘liq isbotlanmaydi.
- A09 Security Logging and Monitoring Failures: server monitoring tekshirilmadi; bu auditda secrets chiqarilmadi.
- A10 SSRF: frontend oddiy API chaqiruvlari ko‘rildi; backend SSRF testlari bajarilmadi.

Security bahosi: raqam qo‘yilmadi — to‘liq authenticated/server auditi bajarilmagan. Production security acceptance: BLOCKED.

## API contract specialist

Jonli `https://209.97.191.118/api/docs-json` GET standart TLS tekshiruvi bilan qayta bajarildi. Natija: **92 path, 114 operation, 31 schema**. `node scripts/check-api-contract.mjs --list`: frontendning **63 noyob method/path juftligi** mavjud contractga mos, checker aniqlagan request property/query nomi xatolari yo‘q. Bu production CRUD ishlaganini bildirmaydi.

| Modul | Tekshirilgan contract | Natija |
|---|---|---|
| Auth/profil | Login, refresh, logout, GET/PATCH me, change-password | PASS — statik; authenticated live BLOCKED |
| Parents/children | Create/update/archive/restore/status, parent links, clinical lists | PASS — statik; live mutation BLOCKED |
| Services/assignments | List/create/update/archive/restore/extend | PASS — statik; response snapshots live BLOCKED |
| Appointments/attendance | List/create, atomic attendance POST | PASS — statik; PRESENT/ABSENT real hisob testlari BLOCKED |
| Finance | Top-up, payment/transaction list, balance, debtors | PASS — statik; pul operatsiyalari bajarilmagan |
| Reports | Dashboard, revenue, debt, financial report | PASS — statik; haqiqiy response BLOCKED |
| Settings/notifications/activity | GET/PATCH settings, read/unread/read-all, lists | PASS — statik; real save persistence BLOCKED |
| Parent portal | My children/clinical/payments/balance/transactions | PASS — statik; role isolation live BLOCKED |

Live OpenAPI auth contracti:

- Login access JWT qaytarishi va HttpOnly refresh cookie o‘rnatishini ta’riflaydi.
- Refresh credential rotate qiladi. Logout sessiyani revoke qilib refresh cookieni tozalaydi.
- `/auth/me` bearer securityga ega. Login/refresh/logout bearer talabini e’lon qilmaydi; cookie-only logout yuborilishi shu ta’rifga mos.
- Alohida CSRF acquisition endpointi yoki X-CSRF header contracti e’lon qilinmagan. Boshqa loyihaning CSRF endpointlari ko‘chirilmagan va auth himoyasi o‘chirilmagan.

Aniq contract bo‘shliqlari:

1. **114/114 operationda success response schema yo‘q.** Response envelope, pagination, financial snapshot va nullable response fieldsni Swagger bilan tasdiqlash mumkin emas.
2. `page/limit` query parameterlari ayrim joylarda `Object` reference bilan hujjatlashtirilgan.
3. Nullable primitive DTO propertylarining ayrimlari `type: object`; bu haqiqiy scalar type tekshiruvini cheklaydi.
4. Bearer mavjud, lekin allowed roles operation metadata sifatida e’lon qilinmagan.
5. Workflow appointment/top-up `Record` payloadlari va dynamic spreads to‘liq statik tasdiqlanmaydi; checker bu limitationlarni chiqaradi.

Minimal backend hujjatlashtirish vazifasi: mavjud endpoint, permission va business logikani o‘zgartirmasdan auth, pagination, assignment, appointment, attendance va top-up uchun success/error response DTOlarini e’lon qilish; nullable scalar/query primitive turlarini aniqlashtirish; allowed role metadata qo‘shish. Qayta ko‘rish: `GET /api/docs-json` → operation success `responses[*].content` yo‘q. Bu vazifa uchun backendga o‘zgartirish kiritilmadi.

## 🧪 Regression va bajarilgan testlar

| Tekshiruv | Natija | Tur |
|---|---|---|
| `npm test -- src/services/api/client.auth.test.ts src/services/api.p8.test.ts src/services/api.test.ts` | PASS — 3 fayl, 41 test | Mocked unit/integration; production browser emas |
| `npm run typecheck` | PASS — exit 0 | TypeScript |
| `node scripts/check-api-contract.mjs` | PASS — 63 matched endpoint/method | Jonli read-only OpenAPI + statik AST/type audit |
| Real login/refresh/logout cookie forwarding | BLOCKED | Test credential/sessiya yo‘q |
| Production financial/CRUD mutation | BAJARILMAGAN | Ruxsatsiz test data yozilmadi |

Oxirgi targeted testlardan keyin auth/client fayllari uchun alohida o‘zgarish bo‘lmasa ushbu natija amal qiladi. To‘liq lint/test/build, git/push va deploy holatini root yakuniy hisobotda alohida beradi.

## 🎟️ Sprint / qolgan acceptance ticketlar

| ID | Prioritet / egasi | Muammo va done mezoni |
|---|---|---|
| AUTH-001 | Tuzatildi / frontend | Retry kutishida sessiya almashganda eski GET/POST yuborilmaydi; 6 regression PASS |
| AUTH-002 | Tuzatildi / frontend | Noaniq refresh natijasi avtomatik replay qilinmaydi; single-flight saqlanadi |
| AUTH-003 | Tuzatildi / frontend | Parallel login bloklanadi; late login cookie natijasidan keyin logout revoke qiladi |
| LIVE-AUTH-001 | Kritik / QA + egasi | Ruxsatli test account: real proxy login → parallel API → reload → refresh → logout → reload. Cookie atributlari/rotation va final logout revocation dalillari. Taxmin: accessdan keyin 2 soat |
| CONTRACT-001 | Muhim / backend hujjatlashtirish | Success/error schema, nullable scalarlar va query primitive turlar OpenAPIga qo‘shilsin. Taxmin: 1–2 kun |
| RBAC-001 | Kritik / QA + backend egasi | ADMIN/PARENT alohida accountlar bilan protected endpoint va IDOR tekshiruvi; productionga zarar yetkazmaydigan izolyatsiya qilingan data. Taxmin: 0.5 kun |

A/B test: authentication, financial integrity va security xatolari eksperimentga qo‘yilmaydi. Ushbu audit ularni deterministik acceptance/regression bilan tekshiradi; UX conversion testi keyingi alohida scope.

Yakuniy hukm: frontenddagi tasdiqlangan sessiya concurrency xatolari tuzatildi va regressionlar PASS. To‘liq production-ready degan hukm real account orqali cookie forwarding, refresh rotation, logout revocation va rolga oid tekshiruvlar yakunlanguncha **BLOCKED**.
