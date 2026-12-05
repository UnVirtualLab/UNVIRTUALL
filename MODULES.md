# Модули Sintes Core

Порядок = порядок загрузки (важен: модули — классические скрипты с общими глобальными объектами).
Всего: 97 (77 JS, 20 CSS), 2653.2 KB. Описания — первая строка комментария автора в модуле (CLAIM, не проверка).

| # | файл | id | строк | KB | описание |
|---|---|---|---|---|---|
| 1 | `styles/001-exo-v1-variables-reset.css` | — | 704 | 116.5 | EXO v1 — VARIABLES & RESET |
| 2 | `styles/002-canon-style.css` | `#canon-style` | 78 | 13.0 | CANON mobile shell. Existing panel IDs and data keys are retained. |
| 3 | `styles/003-contour-23-style.css` | `#contour-23-style` | 26 | 2.3 | SYNTHES ONE 2.3 — Contour overlay. Additive only: baseline 2.2 selectors are not replaced. |
| 4 | `styles/004-sx-ui-24.css` | `#sx-ui-24` | 60 | 3.9 | SYNTHES 2.4 · UI PATCH (header emblem · chat · themes) |
| 5 | `modules/005-synthes-2-4-tema-interfeisa.js` | — | 51 | 2.4 | SYNTHES 2.4 · тема интерфейса (4 цветовые схемы) |
| 6 | `modules/006-strahovka-splesh-uhodit-dazhe-esli.js` | — | 3 | 0.4 | страховка: сплэш уходит даже если основной скрипт не стартовал. |
| 7 | `modules/007-sx-qr-kompaktnyi-qr-koder.js` | — | 276 | 10.1 | SX_QR — компактный QR-кодер (Model 2, byte mode, ECC M, версии 1..10). |
| 8 | `modules/008-synthes-one-iadro.js` | — | 2490 | 164.8 | SYNTHES ONE — ЯДРО |
| 9 | `modules/009-katalogi-modelei-svereny-s-dokumentatsie.js` | — | 636 | 61.5 | Каталоги моделей сверены с документацией провайдеров 15.08.2026. |
| 10 | `modules/010-sintez-voice-media-v230.js` | `#sintez-voice-media-v230` | 1627 | 89.7 | SYNTHES ONE · VOICE LINK + MEDIA INGEST |
| 11 | `modules/011-canon-runtime.js` | `#canon-runtime` | 263 | 49.4 | SINTEZ CANON UI v1.1 — navigation and local workspace, no provider wrapper. |
| 12 | `modules/012-sintez-next-12.js` | `#sintez-next-12` | 1210 | 94.4 | SYNTHES ONE · СЛОЙ 1.2.0 «LEDGER · JOURNAL · ROLES» |
| 13 | `modules/013-sx-outcomes-v1.js` | `#sx-outcomes-v1` | 376 | 20.5 | SX OUTCOMES v1 — контур исходов поверх SYNTHES ONE 2.0 |
| 14 | `modules/014-synthes-intro-200.js` | `#synthes-intro-200` | 453 | 21.7 | SYNTHES INTRO · СЛОЙ 2.0.0 «BIRTH OF SYNTHES» |
| 15 | `modules/015-synthes-mem7-200.js` | `#synthes-mem7-200` | 746 | 39.3 | SYNTHES MEM7 · СЛОЙ 2.0.0 «SEVEN LAYER MEMORY» |
| 16 | `modules/016-sx-mem-bridge.js` | `#sx-mem-bridge` | 238 | 15.9 | SYNTHES CORE 1 · ФАЗА 1.1 «MEMORY → MEM7 BRIDGE» v1.1.0  (0.0.9-patch3) |
| 17 | `modules/017-synthes-hub-200.js` | `#synthes-hub-200` | 1199 | 69.6 | SYNTHES HUB · СЛОЙ 2.0.0 «INTEGRATION PLANE» |
| 18 | `modules/018-synthes-sbsync-100.js` | `#synthes-sbsync-100` | 664 | 39.2 | SYNTHES ONE · SUPABASE SYNC v1.0.0 |
| 19 | `modules/019-synthes-a11y-100.js` | `#synthes-a11y-100` | 161 | 8.1 | SYNTHES ONE · СЛОЙ ДОСТУПНОСТИ 1.0.0 |
| 20 | `modules/020-synthes-gateway-100.js` | `#synthes-gateway-100` | 272 | 15.0 | SYNTHES ONE · КЛИЕНТ ШЛЮЗА 1.0.0 |
| 21 | `modules/021-synthes-one-200.js` | `#synthes-one-200` | 90 | 73.9 | SYNTHES ONE · СБОРКА 2.0.0 — точка сведения слоёв |
| 22 | `modules/022-synthes-account-v1.js` | `#synthes-account-v1` | 660 | 48.4 | SYNTHES · АКАУНТ 2.0.0 (Unvirtuall · Synthes Code 0.0.3) — Supabase Auth |
| 23 | `modules/023-contour-23-runtime.js` | `#contour-23-runtime` | 79 | 4.6 |  |
| 24 | `modules/024-sx-canonical-registries.js` | `#sx-canonical-registries` | 236 | 15.0 | SYNTHES ONE · СЛОЙ 2.4.0 «CANONICAL REGISTRIES» — PHASE B |
| 25 | `modules/025-sx-skill-resolution.js` | `#sx-skill-resolution` | 236 | 12.4 | SYNTHES ONE · СЛОЙ 2.4.1 «SKILL RESOLUTION» — PHASE D |
| 26 | `modules/026-sx-task-contract.js` | `#sx-task-contract` | 310 | 14.5 | SYNTHES ONE · СЛОЙ 2.4.2 «TASK CONTRACT» — PHASE C |
| 27 | `modules/027-sx-route-and-bus.js` | `#sx-route-and-bus` | 689 | 41.4 | SYNTHES ONE · СЛОЙ 2.4.3 «MODEL ROUTER + TOOLBUS» — PHASE E |
| 28 | `modules/028-sx-runtime-events.js` | `#sx-runtime-events` | 283 | 15.2 | SYNTHES ONE · СЛОЙ 2.4.4 «RUNTIME EVENTS · TOKEN CONTRACT» — PHASE F |
| 29 | `modules/029-sxcontract-v1.js` | `#sxcontract-v1` | 57 | 7.7 | SYNTHES ONE · CONTRACT ENGINE 3.0 · PHASE 1 RECONSTRUCTED |
| 30 | `modules/030-sx-mcp-runtime-core-phase2a.js` | `#sx-mcp-runtime-core-phase2a` | 274 | 15.9 | SYNTHES ONE · PHASE 2A · SXMCP RUNTIME CORE |
| 31 | `modules/031-sx-dock-routes-i1.js` | `#sx-dock-routes-i1` | 424 | 21.0 | SYNTHES ONE · СЛОЙ 2.5.0 «DOCK & ROUTES» — PHASE I-1 |
| 32 | `modules/032-sx-core-trace-i4.js` | `#sx-core-trace-i4` | 417 | 19.5 | SYNTHES ONE · СЛОЙ 2.5.1 «CORE TRACE» — PHASE I-4 |
| 33 | `modules/033-sx-lab-contract-i5.js` | `#sx-lab-contract-i5` | 777 | 39.4 | SYNTHES ONE · СЛОЙ 2.5.3 «LAB + CONTRACT» — PHASE I-5 |
| 34 | `modules/034-sx-sphere-self-i2.js` | `#sx-sphere-self-i2` | 437 | 22.4 | SYNTHES ONE · СЛОЙ 2.5.4 «SPHERE / SYNTHES» — PHASE I-2 |
| 35 | `modules/035-sx-bar-camera-i3.js` | `#sx-bar-camera-i3` | 349 | 17.3 | SYNTHES ONE · СЛОЙ 2.5.5 «COMMAND BAR + CAMERA» — PHASE I-3 |
| 36 | `modules/036-sxv-face-settings.js` | `#sxv-face-settings` | 54 | 3.2 | МИМИКА АВАТАРА |
| 37 | `modules/037-sx-boot-guard-25.js` | `#sx-boot-guard-25` | 84 | 3.8 | SYNTHES ONE 2.5 · BOOT GUARD + PATCHES |
| 38 | `modules/038-sx-wear.js` | `#sx-wear` | 157 | 9.3 | SYNTHES ONE · СЛОЙ 1 «WEAR» — время как износ (v1.1.0) |
| 39 | `modules/039-sx-wordmark-i7.js` | `#sx-wordmark-i7` | 480 | 35.4 | SYNTHES ONE · СЛОЙ 2.5.8 «WORDMARK» — надпись в интро · сборка 2.5.3 |
| 40 | `modules/040-sx-dialog-surface-i6.js` | `#sx-dialog-surface-i6` | 1177 | 67.8 | SYNTHES ONE · СЛОЙ 2.5.7 «DIALOG SURFACE» — PHASE I-6 · сборка 2.5.3 |
| 41 | `modules/041-sx-orb-i8.js` | `#sx-orb-i8` | 846 | 51.3 | SYNTHES ONE · СЛОЙ 2.5.9 «ORB» — живая сфера SYNTHES · сборка 2.5.4 |
| 42 | `styles/042-sx-cosmic-style.css` | `#sx-cosmic-style` | 15 | 1.6 |  |
| 43 | `modules/043-sx-cosmic-reactive.js` | `#sx-cosmic-reactive` | 22 | 85.7 |  |
| 44 | `styles/044-sx-cosmic-activity-style.css` | `#sx-cosmic-activity-style` | 5 | 0.5 |  |
| 45 | `modules/045-sx-cosmic-activity.js` | `#sx-cosmic-activity` | 33 | 1.9 |  |
| 46 | `styles/046-sx-energy-voice-css.css` | `#sx-energy-voice-css` | 11 | 1.4 |  |
| 47 | `modules/047-sx-energy-voice-js.js` | `#sx-energy-voice-js` | 18 | 2.6 |  |
| 48 | `styles/048-sx26-admin-style.css` | `#sx26-admin-style` | 20 | 1.4 | SYNTHES ONE 2.6.0 — SYSTEM / ADMINISTRATOR migration shell |
| 49 | `modules/049-synthes-system-admin-v260.js` | `#synthes-system-admin-v260` | 70 | 5.9 | SYNTHES ONE 2.6.0 · SYSTEM / ADMINISTRATOR v1 — MIGRATION SHADOW |
| 50 | `styles/050-sx261-keykeeper-style.css` | `#sx261-keykeeper-style` | 16 | 1.5 |  |
| 51 | `modules/051-synthes-keykeeper-v261.js` | `#synthes-keykeeper-v261` | 47 | 6.5 | SYNTHES ONE 2.6.1 — transitional KEYKEEPER UI. |
| 52 | `modules/052-sx-a3-bridge.js` | `#sx-a3-bridge` | 216 | 11.9 | SYNTHES ONE · СЛОЙ 2.6.0 «A3 BRIDGE» |
| 53 | `modules/053-sx-core-law.js` | `#sx-core-law` | 212 | 19.5 | SYNTHES ONE · СЛОЙ 2.6.4 «CORE LAW» — ядро MegaLab: опыт → осмысление → вывод |
| 54 | `styles/054-sxl-skin.css` | `#sxl-skin` | 93 | 8.6 | шрифты ветки 3.9.2 |
| 55 | `modules/055-sxl-fx.js` | `#sxl-fx` | 178 | 15.4 | SXFX · цветовые эффекты (как фильтры в фоторедакторе) |
| 56 | `modules/056-sx-avatar-life.js` | `#sx-avatar-life` | 588 | 40.7 | SYNTHES · АВАТАР 1.0 «ЖИВОЙ» — свободное движение · паспорт (NFT-ready) · реестр памяти |
| 57 | `modules/057-sx-amplua-engine.js` | `#sx-amplua-engine` | 649 | 56.8 | Unvirtuall · SYNTHES CORE · РУШІЙ АМПЛУА v1.0.0 — замість Тріади |
| 58 | `modules/058-sx-k3-command.js` | `#sx-k3-command` | 49 | 4.6 | SXK3 · /к3 — СКРЫТАЯ КОМАНДА ПРИНУДИТЕЛЬНОЙ ТРИАДЫ (patch4) |
| 59 | `modules/059-sxl-vlab-engine.js` | `#sxl-vlab-engine` | 401 | 48.8 | SXVL · VIRTUAL LAB ENGINE — слой решений и памяти БЕЗ LLM |
| 60 | `modules/060-sxl-orch.js` | `#sxl-orch` | 70 | 5.6 | SXORCH · согласие с вариантом → смена специальности → следующий шаг |
| 61 | `styles/061-sxmcpx-css.css` | `#sxmcpx-css` | 31 | 3.7 |  |
| 62 | `modules/062-sxmcpx.js` | `#sxmcpx` | 302 | 37.3 |  |
| 63 | `modules/063-sxl-evo.js` | `#sxl-evo` | 194 | 21.6 | SXEVO · самосовершенствование Virtual Lab (без LLM) |
| 64 | `modules/064-sxl-echolab.js` | `#sxl-echolab` | 417 | 38.4 | SYNTHES · ECHOLAB · СЛОЙ 1.0.0 — эхолокация: симулятор 3D, реальный эхолот, спектрограмма |
| 65 | `styles/065-styles.css` | — | 28 | 2.7 |  |
| 66 | `modules/066-synthes-governance-core-v1.js` | — | 260 | 34.6 | SYNTHES GOVERNANCE CORE v1 |
| 67 | `styles/067-sx2-css.css` | `#sx2-css` | 173 | 17.4 |  |
| 68 | `modules/068-sx2-js.js` | `#sx2-js` | 211 | 19.2 |  |
| 69 | `styles/069-sx2-set.css` | `#sx2-set` | 73 | 9.8 |  |
| 70 | `styles/070-sx2-mem.css` | `#sx2-mem` | 99 | 12.5 | общее для обеих страниц |
| 71 | `modules/071-sx2-case.js` | `#sx2-case` | 44 | 3.1 | Надписи из ядра набраны ЗАГЛАВНЫМИ («НАЗВА ПРОЄКТУ», «ЗБЕРЕГТИ ЗАПИС»). На страницах Памʼяти и Журнала |
| 72 | `modules/072-sx-amplua-instr-23.js` | `#sx-amplua-instr-23` | 139 | 9.0 | SYNTHES CORE 2.3 · АМПЛУА ≠ ИНСТРУКЦИИ |
| 73 | `modules/073-sx-choose-24.js` | `#sx-choose-24` | 233 | 18.5 | SYNTHES CORE 2.4 · SXCHOOSE — Синтез сам выбирает вариант A/B/C/D |
| 74 | `modules/074-sx-core-compute-24.js` | `#sx-core-compute-24` | 41 | 3.0 | SYNTHES CORE 2.4 · вкладка «Моделі й підключення» |
| 75 | `modules/075-sx-core-subject.js` | `#sx-core-subject` | 269 | 23.7 | SYNTHES CORE 1 · CORE · СУБʼЄКТ  v1.0.0  (рішення B) |
| 76 | `modules/076-sx-dreamlayer-2.js` | `#sx-dreamlayer-2` | 287 | 24.5 | SYNTHES CORE 1 · DREAMLAYER 2  v1.0.0 |
| 77 | `modules/077-sx-embeddings.js` | `#sx-embeddings` | 423 | 32.7 | SYNTHES CORE 1 · SXEMB — ВЕКТОРНА ПАМʼЯТЬ  v1.0.0 |
| 78 | `modules/078-sx-sb-workflow-1.js` | `#sx-sb-workflow-1` | 328 | 18.8 | SYNTHES CORE · SXSB — SUPABASE WORKFLOW  v1.0.0 (SB1) |
| 79 | `modules/079-synthes-core-1-sxcoreprompt-v1.js` | — | 168 | 16.6 | SYNTHES CORE 1 · SXCOREPROMPT v1.0.0 «SPECIALIZATIONS + KEYKEEPER + PREVIEW» |
| 80 | `modules/080-synthes-core-sxplug-v1-0.js` | — | 236 | 21.6 | SYNTHES CORE · SXPLUG v1.0.0 «ВСТРОЕННЫЕ ПЛАГИНЫ» |
| 81 | `modules/081-synthes-memory-inspector-100.js` | `#synthes-memory-inspector-100` | 146 | 11.6 | SYNTHES MEMORY MANAGER · INSPECTOR 1.0.0 |
| 82 | `styles/082-synthes-memory-consolidation-css.css` | `#synthes-memory-consolidation-css` | 30 | 4.7 |  |
| 83 | `modules/083-synthes-memory-consolidation-100.js` | `#synthes-memory-consolidation-100` | 60 | 7.0 | MEMORY CONSOLIDATION ENGINE 1.0 — PREVIEW ONLY |
| 84 | `styles/084-sx-style-layer-css.css` | `#sx-style-layer-css` | 38 | 4.4 | SXSTYLE · схемы, план, горизонтальные таблицы в Диалоге |
| 85 | `modules/085-sx-style-layer.js` | `#sx-style-layer` | 502 | 39.2 | SYNTHES CORE · SXSTYLE — СЛОЙ «СТИЛЬ ОТВЕТА»  v1.0.0 |
| 86 | `modules/086-sx-core-modules.js` | `#sx-core-modules` | 816 | 82.5 | Unvirtuall · SYNTHES CORE · ЯДРО CORE  v1.0.0 |
| 87 | `modules/087-sx-core-prism.js` | `#sx-core-prism` | 318 | 31.1 | Unvirtuall · SYNTHES CORE · PRISM v1.0.0  «ДЕЛЕГИРОВАНИЕ СИСТЕМНОГО ПРОМПТА» |
| 88 | `modules/088-sx-core-physis.js` | `#sx-core-physis` | 384 | 31.7 | Unvirtuall · SYNTHES CORE · PHYSIS v0.1.0  «ФИЗИКОПОДОБНАЯ МОДЕЛЬ СОСТОЯНИЯ» |
| 89 | `styles/089-sx-core-css.css` | `#sx-core-css` | 64 | 7.3 | CORE · картка ядра (CORE · Субʼєкт) і рушій відповіді (Амплуа) |
| 90 | `styles/090-sx-debug-002.css` | `#sx-debug-002` | 12 | 0.9 | SYNTHES CORE 0.0.2 · DEBUG FIXES (CSS) |
| 91 | `styles/091-sx-006-css.css` | `#sx-006-css` | 10 | 0.5 | 0.0.6 · скіни і графічний ключ |
| 92 | `modules/092-synthes-sxgate-1-0-0.js` | — | 377 | 26.0 | SYNTHES · SXGATE 1.0.0 — графічний ключ оператора (0.0.6) |
| 93 | `modules/093-sx-seka-arena.js` | `#sx-seka-arena` | 1303 | 110.9 | UNVIRTUAL · SYNTHES CORE — SEKA ARENA 1.0.0 (LAB → SEKA) |
| 94 | `modules/094-sx-sound-sai.js` | `#sx-sound-sai` | 1347 | 99.0 | SYNTHES COR · ЗВУК 1.2 «SAI» — адаптивное звуковое сопровождение субъекта |
| 95 | `modules/095-sx-senses.js` | `#sx-senses` | 488 | 44.6 | SYNTHES COR · ЧУТТЯ 1.1 — сенсоры телефона → звук и взгляд аватара (patch9 + patch10) |
| 96 | `modules/096-sx-keep-sec.js` | `#sx-keep-sec` | 602 | 49.2 | Syntes COR · SXKEEP + SXSEC  v1.0.0  (0.0.9) |
| 97 | `modules/097-sx-rsi.js` | `#sx-rsi` | 391 | 36.1 | Unvirtuall · SINTES CORE · RSI ENGINE v1.0.0 «ИСПОЛНЯЕМЫЙ МИНИМУМ» (0.1.2) |
