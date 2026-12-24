# Forma CV · Sekiz aşamalı geliştirme planı

24 Aralık 2026 · Windows masaüstü · Başlangıç sürümü 0.4.0

Kullanıcı tek bir ana CV hazırlayacak, metne tıkladığı yerde yazacak, kayıtlarını düzenleyecek ve her başvuru için doğrulanmış bir PDF kopyası alacak. Mevcut PDF'de küçük bir değişiklik gerektiğinde özgün dosyaya dokunmadan çalışabilecek. Yerel düzenleme, kayıt ve çıktı için hesap gerekmeyecek.

[Ürün planı ve uzun vadeli hedefler](UYGULAMA-PLANI.md) · [Kullanım](KULLANIM.md)

## Teslim sırası

| Sıra | Teslim | Başlamak için gereken | Çıkış kararı |
| --- | --- | --- | --- |
| 1 | Hızlı ve güvenilir yerel kayıt | 0.4 test arşivi | Geçiş, hata, yeniden açma ve yazma bütçesi geçer |
| 2 | Belge üzerinde yazma | 1, alan kimlikleri | İmleç, geri alma ve baskı eşleşir |
| 3 | Deneyim ve bölüm taşıma | 2, ortak işlemler | Kayıtlar bölünmeden sıralanır |
| 4 | PDF'de özgün nesneyi taşıma | 3, koordinat ve seçim araçları | Desteklenen dosyalarda hedef dışı fark yoktur |
| 5 | Ana CV ve başvuru sürümleri | 1–3, sürümlü belge modeli | Gönderilmiş kopya sabit kalır |
| 5.5 | PDF’de fotoğraf ve grup düzenleme | 4, kırpma ve bağlantı deneyleri | Taşınan görsel, kırpma ve tıklama alanı birlikte doğrulanır |
| 6 | PDF ve başvuru kontrolü | 4–5, çıktı karşılaştırması | Uyarılar gerçek çıktıdan üretilebilir |
| 7 | AI bağlamı ve sürüm geçmişi | 2–5, kalıcı kimlikler | Kapsam ve geri yükleme doğrulanır |
| 8 | Ana sayfa ve belge seçimi | 1–7 | Açılışta belge oluşturulmaz, kaynak CV korunur |

**Önerilen sürüm sınırı.** 0.5 için önce 1–3, ardından 4'ün yalnızca doğrulanmış alt kümesi. Harici PDF desteğinin sınanması uzarsa ilk üç teslim ayrı çıkabilir. 5–8 sonraki sürümlerin iş listesidir. Bunlar takvim veya yayın taahhüdü oluşturmaz.

### İlk geliştirme teslimi · 0.5 önizleme

1 ve 2. aşamaların ilk teslimleri hazır. 3. aşamadaki şablon sıralaması 0.5.0-preview.2 paketine eklendi. 4. aşamanın bağımsız metin taşıma desteği 0.5.0-preview.3 paketinde hazır. 5. aşamadaki ana CV ve başvuru sürümleri 0.5.0-preview.4 paketine eklendi.

| Test | 0.4 | Önizleme |
| --- | --- | --- |
| 24 karakter, 1 ve 30 fotoğraflı taslakla ayrı koşular | Her koşuda 24 tam arşiv yazımı | Koşuya göre 1–2 belge yazımı, 0 arşiv ve 0 fotoğraf yazımı |
| Hazır yazı tipleriyle blok ölçümü | 1.440 | 720 |
| 900 × 640 pencerede kayıt hatası | Gizli | Kalıcı uyarı ve yeniden deneme |
| Atlas'ta üçüncü iş başlığı | İlgili alan ekran dışında | Yerinde giriş ve ilgili forma kaydırma |

Tekrar için `npm.cmd run build` ve `node tests/drafts.mjs` çalıştırılır. Paketli uygulamayı sınamak için `npm.cmd run package:preview` ardından `node tests/drafts.mjs --preview` kullanılır. Bu ölçüm yazım sırasındaki iş sayısını karşılaştırır. Ekran yenileme hızı veya tüm cihazlarda aynı gecikme sonucunu vermez.

[Yerinde düzenleme örneği](media/yerinde-duzenleme.png) · [Dar ekranda kayıt hatası örneği](media/kayit-uyarisi.png)

**Deneme paketi** · `npm.cmd run package:preview` ile oluşturulan 0.5 önizlemesi ayrı bir kullanıcı profili açar. Normal geliştirme sürümü mevcut profilin kayıt düzenini günceller. Yükseltme öncesi [geçiş notlarını](KULLANIM.md#ilk-kullanım) okuyun.

## 1 · Performans, kayıt ve kurtarma

**Sorun.** 0.4'te Atlas örneğinde 75 ms arayla 24 karakter yazmak 24 tam arşiv yazımı ve 1.440 blok ölçümü üretti. 900 × 640 pencerede yapay kayıt hatası görünmedi. Ölçümler tek makinede sentetik girdidir.

- [x] `src/storage.ts` içinde belgeleri, fotoğrafları ve aktif belgeyi ayrı sakla. 0.4 arşivini geçerli kimliklerle tek işlemde taşı. Başarısız olursa eski verinin üzerine örnek yazma. Seçili belgeyi, sıralamayı, boş fotoğrafı, kopyaları ve silmeyi test et.
- [x] `src/main.tsx` içinde yazmayı 400 ms sessizlikten sonra birleştir. Kesintisiz girişte en geç 2 saniyede kayıt başlat. Aynı anda bir yazım çalışsın. Kayıt sürerken yapılan değişikliği daha eski sonuçla ezme. Belge geçişinde, PDF akışına girmeden, Ctrl+S ve normal pencere kapanışında bekleyen değişiklikleri işle.
- [x] Hata mesajı tüm genişliklerde kalıcı olsun. Yeniden deneme, taslağın bellekte kaldığı bilgisi ve kaydetmeden kapanmaya karşı uyarı ekle. Kullanıcı isterse PDF kopyası alabilsin. Başarısız açılışta eski veriyi koru.
- [x] `src/Paper.tsx` içinde hazır font için ikinci ölçümü kaldır. Font geç yüklenirse ölçümü yenile. 10 şablon, uzun sayfa, fotoğraf ve Türkçe/Azerbaycanca karakterlerde baskıyı doğrula.
- [ ] İkinci performans turunda açılışta yalnız gereken belgeleri yükle. Şablon önizlemelerini görünürlüklerine göre üret. OCR motorunu görev boyunca paylaş, PDF çizimini görünür sayfaya göre sırala. Bekleme ve iptali ölç.
- [ ] Sürümlü, düzenlenebilir yerel yedek ve doğrulamalı geri yükleme ekle. Otomatik kayıt, PDF çıktısı ve bağımsız yedek ayrı eylemler olsun. Hasarlı yedekte mevcut arşive dokunma.

**Kabul.** 1 ve 30 fotoğraflı taslakla 24 karakterlik testte 0 tam arşiv, en fazla 3 belge yazımı, değişmeyen fotoğrafa 0 yazım, hazır fontla en fazla 720 blok ölçümü. Kayıt iptalinden sonra tekrar deneme, son tuşta pencereyi kapatma ve yeni profilde yedekten dönme ayrı testlerdir. Arşiv geçişi yarıda kesilirse eski kayıt açılabilmeli.

## 2 · Metne tıklanan yerde düzenleme

**Akış.** Belgeye tıkla, yaz, önizlemeyi aynı konumda gör. Sol panel ayrıntılı giriş ve erişilebilir alternatif olarak kalır.

- [x] `Paper.tsx` ve `Panels.tsx` arasında bölüm, kayıt, alan ve gerektiğinde karakter aralığıyla ortak adresleme oluştur. İlk adımda panelde doğru alanı görünür yap ve odakla. İçerik, Önizleme ve Tasarım sekmelerini dar pencerede ayır.
- [x] İsim, unvan, iletişim, başlık, şirket, tarih, madde ve açıklamalara yerinde metin girişi ekle. Görünümde birleştirilen listeler ve 380 karakterde bölünen satırlar kaynak alan üzerinden güncellensin. Kısaltılmış URL'nin tam hedefini sakla.
- [x] Tek satırda Enter uygulasın. Çok satırda Enter yeni satır eklesin, Ctrl+Enter düzenlemeyi bitirsin. Esc vazgeçsin. Tab sıradaki görünür alana geçsin.
- [x] Yerinde düzenleme oturumunu tek geri alma adımına dönüştür. Yazarken doğal metin geri almasını koru. Önizlemeye genişliğe sığdırma ekle.
- [ ] Uzun ve yinelenen metinde imleç konumunu, sayfa geçişini, düz metin yapıştırmayı, IME girişini ve Türkçe/Azerbaycanca karakterleri farklı klavyelerle dene. Odak modu ve belgeye özel yakınlaştırma ekle.
- [ ] PDF'de ayrı yazı katmanı ve font değişikliği uyarısı tasarla. Yazı sığmıyorsa komşu metne geçmeden düzeltme iste.

**Kabul.** 1366 × 768 ekranda üçüncü işin tarihine tek tık doğru alanı açar. 900 × 640'ta önizleme paneli gizleyerek genişler. İki sayfayı aşan metnin ortasına ekleme sonrası hiçbir karakter kaybolmaz. İptal, geri al ve yinele, PDF çıktısı ve yeniden açma aynı veriyi verir. Düzenleme çerçeveleri baskıda görünmez.

## 3 · CV kayıtlarını sürükleyerek sıralama

**Akış.** Metinde sürükleme yazıyı seçer. Kayıt tutamacı tarih, başlık, kurum ve açıklamayı birlikte taşır.

- [x] `model.ts` ve `order.ts` içinde kimlik tabanlı taşıma işlemi tanımla. Şablonun sütun kurallarından geçerli hedefleri üret. Gizli bölümleri beklenmedik şekilde gösterme.
- [x] Önce aynı bölümdeki kayıtları, sonra bölümleri taşı. Tutamaç, yer çizgisi, sürüklenen öğe önizlemesi, sayfa kenarında otomatik kaydırma ve Esc ile iptal ekle.
- [x] Sütunlar arası geçişi yalnız destekleyen düzenlerde aç. Taşıma sırasında geçici konum kullan. Bırakınca modeli bir kez değiştir ve yeniden sayfala.
- [x] Ok düğmeleri, klavye, tıklayarak hedef seçimi ve ekran okuyucu bildirimi aynı işlemi kullansın. Sıralama, AI seçimini ve geri alma geçmişini korusun.

**Kabul.** Tek ve çift sütunlu 10 şablonda ilk, son ve sayfalar arası taşıma denenir. Öncesi ve sonrası kayıt kimlik kümeleri aynıdır. Yanlış hedef, Esc ve kaybedilen işaretçi yakalama veri değiştirmez. Tek geri alma eski sıralamayı getirir.

**Doğrulama.** `node --test tests/order.test.mjs` ile şablonlar, görünmeyen kayıtlar, eski kimliklerle AI seçimi ve sayfa sınırları sınanır. `npm.cmd run package:preview` ardından `node tests/sort.mjs --preview` ile Windows paketinde fare, klavye, iptal, kayıt, yeniden açma, PDF baskısı ve kenar kaydırma denenir. [Görseller ve kullanım adımları](KULLANIM.md#sıralama)

**0.5.0-preview.2 için ek kontroller**

| Deneme | Sonuç |
| --- | --- |
| On şablonda kısa ve çok sayfalı örnekler | İlk ve son konumlar arasında taşınan deneyimlerin kimlikleri ve uzun açıklamanın son satırı korundu. |
| 900 × 640 pencerede sayfalar arasında sürükleme | Kenarda otomatik kaydırma ile hedefe ulaşıldı. Tek geri alma önceki sırayı geri getirdi. |
| Atlas'ta Yetenekler ana sütuna, ilk deneyim son sıraya alındı | Sıralama açık ve kapalıyken üretilen iki sayfalık PDF'lerin metni eşleşti. 144 dpi karşılaştırmada iki sayfada da farklı piksel bulunmadı. |

## 4 · Harici PDF'de görünümü koruyan taşıma

**Sınır.** Önce görünür, yatay ve bağımsız metin nesneleri. Taranmış, imzalı, şifreli, kırpılmış, döndürülmüş veya karmaşık gruplu sayfalarda güvenli seçenek açıklanır. İmza ve koruma kısıtlarına uyulur.

- [x] `src/pdf.ts` içinde metin değişikliği ve konum değişikliğini ayır. Yalnız taşıma için PDFium nesne dönüşümü kullan. Eski satırı silip yeni fontla çizme. Nesne grubu belirsizse işlemi reddet.
- [x] `PdfEditor.tsx` içinde yakınlaştırma, kırpma kutusu ve PDF'nin Y yönüne göre ekran konumunu dönüştür. Hizalama kılavuzu, Shift eksen kilidi, 1/10 punto ok adımları ve sayısal giriş ekle.
- [x] Diğer metinleri, fotoğrafları ve bağlantı alanlarını denetle. Bağlantının Rect ve QuadPoints alanlarını birlikte taşıyamıyorsan işlemi durdur. Taşıma önizlemesinde dosyayı yeniden üretme.
- [x] Geçici kopyayı yeniden aç. Metni, konumu, sayfa sayısını, bağlantı hedeflerini ve hedef dışı pikselleri karşılaştır. Farkta özgün duruma dön. Geri al ve yinele için sınırlı bellekli işlem günlüğü kullan.

**Kabul.** Ön deneydeki 11 dosyada adın +12 pt hareketi yeniden doğrulanır. Ayrıca farklı üreticilerden izinli dosyalar, çoklu font, açıklama bağlantıları, tarama ve döndürme sınanır. Desteklenmeyen örnek değişmeden kalır. Kaynak dosya hiçbir zaman üzerine yazılarak kaydedilmez.

**0.5.0-preview.3 kontrolleri**

- `npm.cmd test` içinde `tests/desktop.mjs` örnekleri oluşturur. `node tests/pdf-objects.mjs` on şablon ve beş sayfalık ek belgede adı tam eşleştirip 12 pt sağa taşır. PDFium doğrulaması tüm sayfalarda metinleri, konumları, bağlantıları ve görsel değişiklikleri kontrol eder.
- Bağımsız kontrol için pypdf, pypdfium2 ve Pillow kurulu ortamda `python tests/verify-movement.py` çalıştırılır. 144 dpi karşılaştırmasında 11 örneğin hiçbirinde eski ve yeni ad alanlarının dışında farklı piksel bulunmadı. Bu sonuç denenen belgeler ve çözünürlük için geçerlidir.
- Chromium ve pdf-lib çıktılarında farklı yazı tipleri, kaydırılmış sayfa başlangıcı, tek satırlık URL, dikdörtgen ve dört köşe koordinatları denendi. Çakışan veya birden fazla alana yayılan bağlantı, kırpma ve döndürme sınırları doğrulandı. Doğrulama sırasında hedef dışında değişen tek pikselin de işlemi durdurduğu sınandı.
- `npm.cmd run package:preview` ardından `node tests/pdf-move.mjs --preview` paketli sürümde sürükleme, Esc, eksen kilidi, sayısal giriş, yakınlaştırma, geri alma, yineleme ve kopyayı yeniden açmayı sınar. [Taşıma kılavuzu](KULLANIM.md#pdf-üzerinde-metin-taşıma)

[Fotoğraf ve karmaşık grup taşıma deneyleri](PDF-NESNE-RAPORU.html) · Kırpma ve bağlantı alanları ile ilgili sonuçlar ve güvenli geliştirme sırası.

## 5 · Ana CV ve başvuru kopyaları

- [x] Ana belge, kaynak sürüm, şirket, pozisyon, dil ve dahil edilen kayıtlar için veri modeli ekle. Eski taslakları bağımsız tut. Kopya oluşturmak eski belgeyi değiştirmesin.
- [x] İlan metnindeki gereksinimleri CV'deki kanıtlarla eşleştir. Eksik beceriyi soru olarak işaretle. AI ekleme ve sıralama önerileri kullanıcı onayından geçsin.
- [x] İki şablonu gerçek verilerle yan yana göster. Şablon önizlemesi çoklu seçimi değiştirmesin. Renk, font ve fotoğraf tercihini koruma seçeneği sun.
- [x] Ana CV değişince etkilenecek açık taslakları ve alan farklarını göster. Kopyaya özel değişikliği koru. Gönderilen PDF ve kaynak sürüm sabit kalsın.

**Kabul.** Aynı profilden üç ilana farklı proje sıraları oluştur. Birindeki telefon ve görünürlük değişikliği diğerlerine yansımasın. Ortak güncelleme yalnız seçilen kopyalarda gerçekleşsin. Ana belge silinse bile gönderilmiş kopya açılabilsin.

**Doğrulama** · `node --test tests/applications.test.mjs` üç farklı ilan için proje sıraları, çakışmalar, fotoğraf, silme ve alan seçimini sınar. `node tests/applications.mjs --preview` paketli sürümde kopyaları oluşturur, tek başvuruya telefon aktarır, gönderilmiş sürümü kilitler, test ana CV'sini siler ve yeniden açılan PDF'yi ilk çıktıyla bayt düzeyinde karşılaştırır. [Kullanım](KULLANIM.md#başvuru-sürümleri)

## 5.5 · PDF’de fotoğraflar ve nesne grupları

0.5.0-preview.5 · [Nesneler kılavuzu](KULLANIM.md#pdf-nesneleri) · [Önceki sürümün deney raporu](PDF-NESNE-RAPORU.html)

- [x] Seçilebilir fotoğraf, çizim ve gömülü PDF gruplarını sürükle. Görselin tüm kırpma yollarını aynı noktadan orantılı ölçekle.
- [x] Satırları ve görselleri Ctrl ile veya listeden birlikte seç. Kullanıcının oluşturduğu grupları PDF içindeki işaretlerle kaydet. Geri al, yinele ve yeniden açma sonrasında koru.
- [x] Gömülü PDF grubunun yalnızca seçilen örneğini dönüştür. Seçime ait basit web bağlantılarının Rect ve varsa QuadPoints koordinatlarını ölçekle ve taşı. Hedefi koru.
- [x] Kenarlara ve merkezlere hizala. Arka planları ve bağımsız metinlerin okuma sırasını koru. Örtüşme, sayfa sınırları, görünürlük ve katman sırasını kontrol et.
- [x] Sürüklerken sayfa görüntüsünden geçici bir önizleme göster. Bırakıldığında ayrı bir iş parçacığında PDF kopyasını yeniden aç, sayfaları karşılaştır ve yalnızca doğrulanan kopyayı uygula.

**Doğrulama** · `tests/desktop.mjs` örneklerini oluşturduktan sonra `node tests/pdf-selection.mjs` ile yedi fotoğraflı belgede arka arkaya taşıma ve boyutlandırma, tekrarlanan PDF grupları, bağlantı köşeleri, karışık seçim, görünürlük ve katman sırası sınanır. `node tests/pdf-graphics.mjs --preview` paketli Windows sürümünde 900 × 640 ve 1400 × 920 pencere boyutlarını, kaydedilen kopyayı yeniden açmayı ve grubu çözmeyi sınar. Bu testler tüm PDF üreticilerini kapsamaz.

**Çıktı denetimi** · `python tests/verify-graphics.py` ile yedi fotoğraflı CV ve bir bağlantılı grup örneği 144 dpi çözünürlükte tekrar karşılaştırıldı. Metin korundu. Eski ve yeni konumların üç piksellik kenar payı dışında fark bulunmadı. Gömülü grubun ikinci örneği sabit kaldı. Web adresi değişmedi ve bağlantı köşeleri beklenen konuma geldi.

## 6 · Gönderim öncesi PDF ve ATS kontrolleri

- [x] `desktop/main.cjs` içinde oluşturma ve kaydetmeyi ayır. Analiz edilen baytları kaydet. CV değişince eski analiz sonucunu geçersiz kıl.
- [x] Gerçek PDF metnini kaynakla karşılaştır. E-posta, tarih, iletişim, örnek veri kalıntısı, kelime bölünmesi, okuma sırası ve boş sayfalar için ayrı uyarı üret. Her bulgu ilgili alana gitsin.
- [x] E-posta, LinkedIn, portfolyo ve proje bağlantılarının tıklama bölgelerini doğrula. İzin olmadan adreslere ağ isteği yapma. Düz metin görünümü ve tek sütunlu alternatif sun.
- [x] Taşma ve yalnız başlık durumunda önce boşluk ayarı, ardından isteğe bağlı kısaltma göster. Önceki ve sonraki görünümü karşılaştır. İçeriği sessizce kırpma.

**Kabul.** Zirve'nin harf aralığı, Yalın'ın okuma sırası, sahte iletişim adresi, uzun bağlantı ve iki sayfaya sarkan deneyim test edilir. Uyarı ile engel ayrılır. Kullanıcı somut çıktıyı görür. İşe alım sistemlerinin kabul olasılığına ilişkin doğrulanmamış puan verilmez.

**0.5.0-preview.6 doğrulaması**

- `node --test tests/preflight.test.mjs` iletişim biçimlerini, bağlantı alanlarını, okunamayan sayfaları, yinelenen kelimeleri, eski raporun reddini ve bölünmüş kayıtları sınar.
- `node tests/preflight.mjs --preview --side-by-side` ayrı klasördeki Windows önizlemesinde gerçek çıktıyı, değişiklik sonrası yenilemeyi, iki görünümü ve düzen karşılaştırmasını sınar. Kaydedilen dosya, baskı işlevinin döndürdüğü dosyayla bayt düzeyinde karşılaştırılır.
- Masaüstü ve kontrol testlerinden sonra `python tests/verify-preflight.py` ile on şablonda e-posta ve portfolyo bağlantıları, ek örnekte LinkedIn bağlantısı da denetlenir. pypdf hedef adreslerini ve koordinatları, pypdfium2 bu koordinatlarda okunan metni kontrol eder.

[Kullanım ve sınırlamalar](KULLANIM.md#pdf-kontrolü) · [Yan yana karşılaştırma](media/pdf-karsilastirma.png)

## 7 · ChatGPT bağlamı ve belge geçmişi

- [x] `memory.ts` ve `Assistant.tsx` içinde hesap, belge, sürüm ve kalıcı alan kimliğini ayır. PDF metni veya konumu değişse de seçim izlenebilsin. Eşleşme belirsizse yeni seçim iste. Satırdan tüm sayfaya otomatik geçişi kaldır.
- [x] İstemin yanına gönderilecek alanları ve geçmişi önizleme ekle. Kişisel bilgileri gizleme, yerel geçmişi kapatma ve silme sun. Özel depo paylaşım iznini koru.
- [x] Tarih, kurum, unvan ve sayısal sonuçlara isteğe bağlı kilit koy. Alan bazında kabul, reddetme ve onay öncesi sürüm oluşturma ekle.
- [x] Sohbet günlüğünü, model bağlamını ve geri yüklenebilir sürümleri ayrı yönet. Uzun geçmişi sayfala. Eski sürümü mevcut belgeyi silmeden kopyaya geri getir.

**Kabul.** İki farklı hesap ve belgede geçmiş karışmaz. Taşınan satıra ikinci istekte yalnız izinli içerik gider. Sahte model yanıtıyla kapsam dışı işlem reddedilir. Eski sürüm yeniden açılır. Günlük silme ve belge geri yükleme birbirinden bağımsızdır.

**Uygulama · 0.5.0-preview.7**

- Forma taslağında kayıt kimliği, PDF’de sayfa ve satır kimliği kullanılır. Uygulama, önceki satırın beklenen metin ve konumunu yeni PDF ile eşleştirir. Belirsizlik, bölünme veya silme durumunda gönderim durur. Kopyaya kaydetme ve geri alma işlemleri satır kimliklerini korur.
- Yerel günlüğün son 30 kaydı gösterilir. Önceki kayıtlar 30’ar açılır. Model yalnız aynı kapsamın paylaşılabilir son altı kaydını alabilir. Maskeleme, paylaşım, günlük ve sürüm tercihleri hesap ve belgeye göre saklanır. İsteğe eklenen gizli sözcükler ve PDF satır kilitleri oturumla sınırlıdır.
- Sürüm listesi, belge içeriklerini okumadan da açılır. Eski iki parçalı sohbet anahtarları korunduğu için veritabanı dönüşümü gerekmez. Kayıtlar cihazda ek şifreleme olmadan tutulur. Sürümler disk alanı kullanır. Silme ve saklama seçenekleri [kılavuzda](KULLANIM.md#önceki-sürümü-kopyaya-geri-getirme) açıklanır.

**Doğrulama**

- `node --test tests/changes.test.mjs` ile kapsam doğrulaması, metin maskeleme, kilitler, kayıt kaldırma ve yinelenen satırlar sınanır.
- `node tests/memory.mjs --preview --side-by-side` iki hesap, eski sohbet biçimi, alan bazında onay, bağımsız taslak, silinen satır, PDF kopyası ve sürümden alınan dosyanın bayt eşitliğini sınar. Paylaşım ve onay panellerinin yatay taşması 900 × 640, 1100 × 700, 1366 × 768 ve 1440 × 900 boyutlarında kontrol edilir. Yanıtlar kurgusaldır. Gerçek kullanıcılarla süre ölçümü yapılmadı.

[Gönderilecekler](media/ai-paylasim.png) · [Alan bazında onay](media/ai-onay.png)

## 8 · Ana sayfa ve belge seçimi

- [x] Yeni ve mevcut profilleri ana sayfada aç. Örnek CV’yi isteğe bağlı yap. Son belge silindiğinde arşivi boş bırak.
- [x] Boş CV, şablon galerisi, şablondan yeni CV, PDF düzenleme ve PDF aktarımını doğrudan erişilebilir yap. Bir PDF ana sayfaya bırakıldığında işlem seçtir.
- [x] Kayıtlı bilgileri farklı bir tasarımda önizle. Yeni taslağa ayrı kimlik ver. Kaynak CV’yi koru.
- [x] Son çalışmaları, arşiv aramasını, başvuru filtrelerini, yıldızlı belgeleri ve şablonları, klavye kısayollarını ve editörden ana sayfaya dönüşü ekle.

**Kabul.** Başlangıçta boş veya örnek belge oluşturulmaz. Düzenlenmiş taslak yeniden açılabilir. Şablon seçimi iptal edilirse yeni kayıt oluşmaz. Bir belgenin kopyasındaki değişiklikler diğerini etkilemez. İki PDF girişi de çalışır.

**Uygulama · 0.5.0-preview.8** · [Kullanım](KULLANIM.md#ana-sayfa) · [Ana sayfa](media/ana-sayfa.png) · [Şablon seçimi](media/sablondan-olustur.png)

`node tests/home.mjs --preview --side-by-side` ayrı bir Windows profilinde başlangıç, kopyalama, yıldızlar, arama, isim değişikliği, PDF bırakma, çok sayfalı önizleme ve son taslağın silinmesini sınar. Editör senaryoları `tests/enter-editor.mjs` ile ana sayfadan başlatılır.

## Sonraki öneriler · Başvuru takibi ve yardımcı araçlar

Önceki sekizinci aşamanın kalan işleri ileriye alındı.

- [ ] Arşiv aramasına tarih aralığı ekle. Son açık alana dönüşü ve başvuru notlarını geliştir.
- [ ] Taslak, gönderildi, görüşme ve sonuç durumlarını ekle. Otomatik başvuru yapma. Dışarıya gönderme adımı kullanıcının kontrolünde kalsın.
- [ ] Türkçe, Azerbaycanca ve İngilizce başlık ve tarih biçimlerini arayüz dilinden ayır. Fotoğraf kırpma, ön yazı ve seçili GitHub projesinin güncelliğini karşılaştırma araçlarını bağımsız teslim et.
- [ ] PDF aktarımında tanınamayan satırdan özgün sayfaya git. OCR tekrarı ve belge ayırmada elle yapılan değişiklikleri karşılaştır. Arşiv, sürüm ve isteğe bağlı sohbet yedeği için geri yükleme provası yap.

**Kabul.** Farklı şirketlere gönderilen iki kopyanın geçmişi ana CV değişse bile ayrıdır. Filtreler doğru sürümü açar. Ağ yokken temel akış tamamlanır. İzin verilmeden proje sorgusu, AI isteği veya dış iletişim yapılmaz.

## Ortak doğrulama ve yayın

1. Her teslimde ilgili odaklı testleri ve ardından `npm test` çalıştır. Testler ayrı Electron profili ve kurgusal veriler kullansın. Kaynak dizininde 0.4 arşivini gerçek kişisel verilerle deneme.
2. 900 × 640, 1100 × 700, 1366 × 768 ve 1440 × 900 pencerelerde odak, okunabilirlik, hata bildirimi ve taşmayı kontrol et. Fare yanında klavye ve tek tıklama alternatifini dene.
3. On şablon ve uzun belgeyi yeniden PDF'ye aktar. Sayfa sayısı, yazı, son kayıt, bağlantı ve hedef dışı fark testlerini ilgili teslimde zorunlu tut.
4. Şema değişiminde geçişi iptal etme ve yeniden açma testi yap. Yayın paketini ayrı klasörde oluştur ve temiz profilde çalıştır. Geri dönüşte en son doğrulanmış veri kopyasını kullan.
5. Gerçek kullanım doğrulamasında izinli örneklerle üçüncü işi düzeltme, proje sıralama, kopya oluşturma ve yanlış taşımayı geri alma görevlerini ölç. Süreyi, yanlış seçimi ve yardım ihtiyacını teknik ölçümlerden ayrı raporla.
