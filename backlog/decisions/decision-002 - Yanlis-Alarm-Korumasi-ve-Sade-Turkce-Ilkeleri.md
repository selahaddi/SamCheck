---
updated_date: '2026-12-16T16:20:21Z'
title: Yanlis Alarm Korumasi ve Sade Turkce Ilkeleri
id: decision-002
date: '2026-12-16T16:06:16Z'
status: accepted
---
## Context

<!-- SECTION:CONTEXT:BEGIN -->
SamCheck teknik bilgisi olmayan ikinci el alıcı ve satıcılar için tasarlanmıştır. Sensör/USB/izin kısıtları donanım arızası gibi gösterilirse kullanıcı yanlış yönlendirilir ve alım-satım anlaşmazlığı çıkar.
<!-- SECTION:CONTEXT:END -->

## Decision

<!-- SECTION:DECISION:BEGIN -->
1. Her yeni kontrol için üçlü sonuç ayrımı korunur: Sağlam / Şüpheli-Kusurlu / Ölçülemedi-Kısıtlı.
2. Permission denied, kapalı ortam GPS sinyali yokluğu, USB 2.0 kablo yüzünden 2.0 hız görülmesi, güç tasarrufu 60 Hz ayarı, yeni sıfırlanmış cihazda boş dropbox/düşük boot_count ve S20/S21 telefoto kısıtı asla donanım arızası sayılmaz.
3. Hayalet dokunmada USB kablo parazitini elemek için pil üzerindeyken doğrulama zorunludur.
4. Tüm kullanıcı arayüzü ve PDF rapor metinleri teknik jargondan arındırılmış sade Türkçe ile yazılır.
<!-- SECTION:DECISION:END -->

## Consequences

<!-- SECTION:CONSEQUENCES:BEGIN -->
Yanlış alarm oranı minimumda tutulur; esnaf ve son kullanıcı rapora güvenebilir. Her risk maddesi riskEngine birim testleriyle korunur.
<!-- SECTION:CONSEQUENCES:END -->

