# 📋 Versiya Tarixçəsi (Changelog)




## [v0.2.05.0] — 2026-12-08
### Yeniliklər və Kritik Düzəlişlər
* **Android Tam Ekran (Sticky Immersive Mode) və Kamera Kəsiyi Dəstəyi:** Oyun açıldıqda bildiriş və naviqasiya çubuğu tam gizlənir, yuxarıdan aşağı çəkdikdə müvəqqəti görünür və sükunətdən sonra avtomatik itir; sol kənar ön kamera dəliyindən təmizləndi.
* **Simulyasiya Sabitliyi (Grace Period):** Kommunal tutum qısamüddətli aşıldıqda binaların dərhal sökülməsi və əhalinin dalğalanması aradan qaldırıldı.
* **İti Bucaqlı Yol Budaqlanması:** Mövcud yoldan yeni yol çıxararkən yaranan yanlış üst-üstə düşmə xəbərdarlığı düzəldildi.
* **Təkmilləşdirilmiş 2.5D Vizual Detallar:** Binalar və ağaclar üçün yerə düşən kölgələr, ikiyamaclı ev damları, şüşə göydələnlər, piyada zolaqları və xəritə üzərindən süzülən bulud kölgələri əlavə edildi.
## [v0.2.04.0] — 2026-12-08
### Yeniliklər və Düzəlişlər
* **Relyef Yüksəklik Sistemi və Qravitasiya Əsaslı Çay Axını:** Şimal dağətəyindən (+14m..+32m) cənub düzənliyinə (+1m) doğru alçalan 3D relyef modeli, izohips xətləri və yamac meyilliliyi ilə axan çay fizikası (⛰️ Relyef rejimi) əlavə edildi.
* **Geniş Üfüq Landşaftı:** Şəhər sərhədindən kənardakı qara boşluq təpələr, davam edən çay və magistral yoldan ibarət təbii üfüq mühiti ilə əvəz olundu.
* **Dəqiq Node Birləşmələri və Çoxzolaqlı Nəqliyyat:** Dairəvi kəsişmələrin və yolların düyün maqniti dəqiqləşdirildi; maşınlar dalanlarda geri sıçramaq əvəzinə təyinat binalarına və xarici magistrala yönəlir, prospektlərdə 2 paralel sağ zolaqla hərəkət edir.
* **Sürətli Əhali Köçü və Boş Zona Xəbərdarlıqları:** Zonalanmış boş parsellərdə çatışmayan kommunal xidmətlər (⚡, 💧, 🚽) dərhal göstərilir və yuxarı sağ paneldəki düymə üst-üstə düşməsi aradan qaldırıldı.
## [v0.2.03.0] — 2026-12-08
### Yeniliklər və Memarlıq Təkmilləşdirmələri
* **Avtomatik Üfüqi Ekran (Sensor Landscape):** Mobil cihazlarda oyun açıldıqda avtomatik yan üstə çevrilir və telefonu 180° döndərdikdə interfeys sinxron uyğunlaşır.
* **Faizli Yüklənmə Ekranı:** Açılış zamanı mərhələli faiz göstəricisi (Giriş yüklənir ... 0% → 100%) əlavə edildi.
* **Planar Yol Qrafı və Avtomatik Kəsişmələr:** Kəsişən yollar avtomatik bölünərək ortaq Node düyünləri yaradır; kəsişmə mərkəzlərində orta zolaq xətləri kəsilərək təmiz asfalt meydança formalaşdırır.
* **Sərt Tikinti Qaydaları və Tağlı Körpülər:** Xəritə kənarı, tikililər, zonalar və mövcud yolların üzərinə yol çəkmək qadağan edildi; çay keçidləri avtomatik beton dayaqlı və tağlı körpüyə çevrilir.
* **Sağ Zolaq Hərəkəti və A* Marşrut Mühərriki:** Avtomobillər sağ zolaqla hərəkət edir, A* alqoritmi ilə Ev ↔ İş marşrutu qurur və avtobus dayanacaqları ictimai nəqliyyat xətti yaradır.
## [v0.2.02.0] — 2026-12-08
### Yeniliklər
* **Kvadrat Grid Ləğv Edildi:** Oyun `1440 × 1440` ölçülü sərbəst vektor və Bezier əyriləri mühərrikinə keçirildi.
* **3 Yol Çəkmə Rejimi:** Düz (`📏`), 3 nöqtəli əyri Bezier (`〰️`) və barmaqla sərbəst cığır (`✍️`) + yol/bucaq maqniti (`🧲`).
* **Avtomatik Körpülər:** Çayın üzərindən çəkilən yollar avtomatik körpü konstruksiyasına çevrilir.
* **Yolboyu Dinamik Parsellər:** Binalar kvadrat xanalar əvəzinə yolun bucağına paralel orientasiya ilə tikilir.

## [v0.2.01.0] — 2026-12-07
### Təkmilləşdirmələr
* Monolitik `index.html` faylı 13 müstəqil ES moduluna (`core`, `world`, `sim`, `render`, `input`, `ui`) bölündü.
* GitHub Actions üzərindən avtomatik imzalı `.apk` qurma və Release dərcetmə sistemi əlavə edildi.

## [v0.2.00.0] — 2026-12-07
### Yeniliklər
* GitHub Releases üzərindən öz-özünə yenilənmə (*Self-Update*) modulu əlavə edildi.
* Release Keystore rəqəmsal imzalama konfiqurasiyası quruldu.
* Android geri düyməsi (*Back Button*) qoruması və incə toxunma vibrasiyası inteqrasiya olundu.