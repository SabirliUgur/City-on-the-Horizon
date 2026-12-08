# 📋 Versiya Tarixçəsi (Changelog)

## [v0.2.09.1] — 2026-12-09
### Düzəlişlər
* **95% Açılış Xətası Həll Edildi:** `index.html` faylında çatışmayan `controlGuideList` elementi bərpa edildi və `controls.js` üçün `null` qoruması əlavə olundu.

## [v0.2.09.0] — 2026-12-09
### Düzəlişlər və Yeniliklər
* **95% Yüklənmə Donması Həll Edildi:** `hud.js` və `renderer.js` modulları təmizləndi, silinmiş düymə istinadları aradan qaldırıldı.
* **Ağıllı Bina Rəngləri:** Binalar yalnız **Zonalar** bölməsində RCI rənglərində, digər vaxtlarda isə real memarlıq tonlarında görünür.
* **Yol Bucağı və Köçürmə (Relocate):** Yol çəkərkən kəsişmə bucağı (`°`) əlavə edildi, uzun basaraq bina sürüşdürmə və sahil kənarı su/kanalizasiya tikintisi düzəldildi.

## [v0.2.08.0] — 2026-12-08
### Qrafika, UX və Qayda Düzəlişləri
* **Ağıllı Qrafika:** Binalar yalnız 'Zonalar' kateqoriyası aktiv olduqda qırmızı/göy/sarı (RCI) rənglərində görünür; normal rejimdə isə binalar tamamilə realist tekstura rənglərində (kərpic, beton, şüşə, metal) render olunur.
* **Yol Bucaq Göstəricisi:** Yol çəkərkən təsdiq panelində məsafə və qiymət ilə yanaşı, yolun kəsişmə bucağı da (məsələn: 45°) canlı görünür.
* **Sahil Zolağı Dözümlülüyü:** Su nasosu və Kanalizasiya qurğularını sahildə tikmək üçün məhdudiyyət genişləndirildi (su kənarındakı 100 metrlik zolaqda rahatlıqla yerləşdirilə bilər).
* **Uzun Basaraq Köçürmə (Relocate) Xətası Həll Edildi:** Binaları seçdikdən sonra barmaqla sürüşdürmək problemi aradan qaldırıldı, binalar artıq rəvan şəkildə kursoru izləyir.
## [v0.2.07.0] — 2026-12-08
### Yeniliklər və Təkmilləşdirmələr
* **Vahid Təsdiq Sistemi:** Yalnız yollar deyil, bütün bina, boru və kabellər xəritəyə dərhal tikilmir — öncə çertyoj görünüşündə yerləşdirilir, uyğunluq yoxlanılır və ✅ Tik / ❌ Ləğv et düymələri ilə təsdiqlənir.
* **Uzun Basaraq Bina Köçürmə (Relocate):** Mövcud kommunal və xidmət binalarının üzərinə 0.5 saniyə basılı saxlayaraq onları pulsuz olaraq xəritənin başqa bir uyğun yerinə köçürmək imkanı yaradıldı.
* **Sərt Məkan Qaydaları:** Binalar yalnız yol kənarlarına (və avtomatik yola paralel dönərək) tikilə bilər; Su nasosu və Kanalizasiya isə yalnız çay sahilində yerləşdirilə bilər.
* **Maqnit Rejimi:** Düyün maqniti (Snap) hər zaman aktiv saxlanılaraq interfeysdən qaldırıldı.
## [v0.2.06.1] — 2026-12-08
### Düzəlişlər
* **GitHub Self-Update Keş və Rate-Limit Həlli:** `updater.js` moduluna `cache: 'no-store'`, ehtiyat `releases.atom` oxuyucusu və Android WebView üçün birbaşa `.apk` endirmə axını əlavə edildi.
* **Versiya Tarixçəsi Yeniləndi:** `CHANGELOG.md` faylına `v0.2.06.0` və `v0.2.06.1` qeydləri əlavə olundu.

## [v0.2.06.0] — 2026-12-08
### Yeniliklər və Memarlıq Təkmilləşdirmələri
* **Təmiz Yuxarı Panel (HUD):** Oyun adı və versiya nömrəsi yuxarı paneldən çıxarılaraq **Parametrlər** bölməsinə köçürüldü.
* **Qüsursuz Yol Birləşmələri və Piyada Keçidləri:** Çoxqatlı yol renderi ilə kəsişmələrdə səkilərin asfaltı kəsməsi aradan qaldırıldı, kəsişmə və dairə mərkəzlərindən orta xətlər silindi və bütün kəsişmə girişlərinə piyada keçidləri (Zebra Crosswalks) əlavə edildi.
* **Yol Təsdiq / Ləğv Mexanikası (`✅ Tik` / `❌ Ləğv et`):** Yol çəkdikdən sonra başlanğıc, əyilmə və son nöqtələri sürüşdürərək tənzimləmək və düymə ilə təsdiqləmək imkanı yaradıldı.
* **Gecə / Gündüz Dövrü və İşıqlandırma:** 24 saatlıq vaxt axını, işıqlanan pəncərələr, küçə fənərləri və avtomobil faraları əlavə edildi.
* **Şəhər Mərhələləri (`Milestones`) və Yeni Binalar:** Əhali rütbələri, pul mükafatları və **Xəstəxana, Yanğınsöndürmə, Polis, Günəş Stansiyası** tikililəri əlavə edildi.
* **Məkan və Zoom Əsaslı Prosedur Səs Mühərriki:** Kameranın yaxınlaşdığı obyektə görə (çay, park/məktəb, yol, tikinti) dinamik uyğunlaşan Web Audio səs sistemi quruldu.

## [v0.2.05.0] — 2026-12-08
### Yeniliklər və Kritik Düzəlişlər
* **Android Tam Ekran (Sticky Immersive Mode) və Kamera Kəsiyi Dəstəyi:** Oyun açıldıqda bildiriş və naviqasiya çubuğu tam gizlənir, yuxarıdan aşağı çəkdikdə müvəqqəti görünür və sükunətdən sonra avtomatik itir.
* **Simulyasiya Sabitliyi (Grace Period):** Kommunal tutum qısamüddətli aşıldıqda binaların dərhal sökülməsi və əhalinin dalğalanması aradan qaldırıldı.
* **Təkmilləşdirilmiş 2.5D Vizual Detallar:** Binalar və ağaclar üçün yerə düşən kölgələr, ikiyamaclı ev damları, şüşə göydələnlər və bulud kölgələri əlavə edildi.

## [v0.2.04.0] — 2026-12-08
### Yeniliklər
* 3D relyef yüksəklik sistemi (`⛰️ Relyef`), qravitasiya əsaslı çay axını, geniş üfüq landşaftı və çoxzolaqlı sağ zolaq hərəkəti əlavə edildi.

## [v0.2.03.0] — 2026-12-08
### Yeniliklər
* Məcburi üfüqi ekran (`sensorLandscape`), faizli yüklənmə ekranı, planar yol kəsişmələri və `A*` marşrut mühərriki əlavə edildi.

## [v0.2.02.0] — 2026-12-08
### Yeniliklər
* Kvadrat grid sistemi ləğv edilərək sərbəst vektor və Bezier əyriləri mühərrikinə keçirildi.

## [v0.2.01.0] — 2026-12-07
### Təkmilləşdirmələr
* Monolitik kod 13 müstəqil ES moduluna bölündü və GitHub Actions avtomatik APK qurma sistemi quruldu.

## [v0.2.00.0] — 2026-12-07
### Yeniliklər
* GitHub Self-Update modulu, Release Keystore imzalaması və Android geri düyməsi qoruması əlavə edildi.