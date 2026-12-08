# 📋 Versiya Tarixçəsi (Changelog)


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