# 🌆 City on the Horizon

**City on the Horizon** — mobil cihazlar (Android / Touch) və kompüter (PC) üçün nəzərdə tutulmuş, xarici şəkil və səs fayllarından asılı olmadan tam oflayn işləyən **2.5D İzometrik Şəhər Qurma və Simulyasiya** oyunudur.

📥 **[Ən Son Android Versiyasını Yüklə (.APK)](https://github.com/SabirliUgur/City-on-the-Horizon/releases/latest)**

---

## ✨ Əsas Xüsusiyyətlər

* **Sərbəst Vektor və Bezier Yol Mühərriki:** Kvadrat tor (grid) məhdudiyyəti olmadan `1440 × 1440` ölçülü vahid məkanda düz, 3 nöqtəli əyri (Bezier) və barmaqla sərbəst (Freehand) yollar, avtomatik körpülər və kəsişmələrdə təkistiqamətli **Dairəvi Kəsişmələr (Roundabout)**.
* **Yol Əyriliyinə Uyğunlaşan Zonalar (RCI):** Yaşayış (R), Ticarət (C) və Sənaye (I) parselləri yolun bucağına paralel yaranır və tələbata uyğun 1-ci səviyyədən 3-cü səviyyəyə qədər yüksəlir.
* **Yeraltı Kommunikasiya Şəbəkəsi (BFS):** Külək və Termik elektrik stansiyaları (MW), Su nasosu və Kanalizasiya təmizləyici qurğular (m³), yeraltı boru və kabellər, eləcə də **🕳️ Yeraltı Görünüş** rejimi.
* **İkiqat Cihaz Modu (`PC` & `Mobil`):**
  * **💻 PC Modu:** `WASD` / Ox düymələri ilə hərəkət, `Sağ Klik + Sürüşdür` (və ya `Q/E`, `R/F`) ilə 360° kamera döndərmə və baxış bucağını əymə.
  * **📱 Mobil Modu:** Multi-touch `Pinch-to-Zoom`, iki barmaqla çevirmə/əymə jestləri və incə vibrasiya (*Haptic Feedback*).
* **Avtomatik Yenilənmə (GitHub Self-Update):** Tətbiq açıldıqda yeni buraxılışları avtomatik yoxlayır və birbaşa `.apk` yeniləməsini təklif edir.

---

## 🏗️ Layihə Strukturu

    www/
    ├── index.html              # Minimalist Glassmorphism HUD skeleti
    ├── css/style.css           # Mobil safe-area və responsive dizayn
    └── js/
        ├── main.js             # 60 FPS oyun dövrü və modulların koordinasiyası
        ├── core/               # Sabitlər, mərkəzi oyun vəziyyəti, JSON Save/Load
        ├── world/              # Sərbəst vektor yollar, Bezier əyriləri və parsellər
        ├── sim/                # BFS kommunikasiya, trafik axını və RCI iqtisadiyyatı
        ├── render/             # 2.5D fırlanan izometrik kamera və Canvas mühərriki
        ├── input/              # PC və Mobil sensor idarəetməsi
        └── ui/                 # HUD panelləri və GitHub Self-Update modulu

---

## 📋 Son Yeniliklər

Bütün versiya dəyişiklikləri üçün [CHANGELOG.md](./CHANGELOG.md) faylına baxın.