# Forma CV | Ürün ve uygulama planı

23 Aralık 2026 · Windows masaüstü başlangıcı · Türkçe arayüz

0.4 sonrasındaki teslimler, bağımlılıklar ve kabul testleri için [sekiz aşamalı editör planına](EDITOR-YOL-HARITASI.md) bakın.

## Başarı ölçütü

Bir kullanıcı hesap açmadan kendi fotoğrafını, deneyimlerini, eğitimini ve yetkinliklerini girebilmeli, birkaç farklı iş başvurusu için aynı içeriğin kopyalarını hazırlayabilmeli ve gördüğü düzeni metni seçilebilen A4 PDF olarak kaydedebilmeli. Elindeki PDF'de yalnız bir satırı değiştirmek isteyen kullanıcıdan bütün CV'yi yeniden kurması istenmemeli.

## 1. Tasarım ve mimari kararları

- İlk hedef Windows x64. Electron pencere, dosya kaydetme ve PDF baskısını üstlenir. React ve TypeScript ile yazılan editör bağımsız derlenir. Web sürümünde masaüstü köprüsünün yerini tarayıcının yazdırma ve indirme işlevleri alabilir.
- Ana ekranın solunda içerik, ortasında gerçek sayfa, sağında şablon ve görünüm ayarları bulunur. Küçük pencerelerde paneller sırayla açılır. Her şablon küçük resimde de aynı kodla çizilir.
- Profil, tekrarlanan kayıtlar, serbest bölümler ve görünüm birbirinden ayrılır. Şablon değiştirmek alanları sıfırlamaz. Fotoğrafsız tasarıma geçiş resmi profilden silmez. Boş alanlar ve boş başlıklar çıktıda yer kaplamaz.
- Kişisel veriler ve fotoğraf yerelde tutulur. Başlangıçta sunucu, yapay zekâ sağlayıcısı, API anahtarı ve telemetri gerekmez. İlk örnek profil kurgusaldır. Kullanıcı tarafından doğrulanmayan başarı ve ölçüler otomatik üretilmez.
- Chromium baskısı ile editör aynı sayfaları kullanır. Düzen ekran pikselinden bağımsız, 210 × 297 mm baskıya göre ölçülür. Sayfaya sığmayan içerik devam sayfasına taşınır. Ölçüm hatasında kullanıcıya uyarı verilir.
- Harici PDF akışı bağımsızdır. PDFium yerelde sayfayı gösterir, üst düzey metin nesnelerini konumlarıyla bulur. Kullanıcı seçilen parçayı değiştirir veya bir konuma yeni metin koyar. Orijinal belge bellekte korunur ve kullanıcı yeni dosya adı seçer. Dış belgelerde metnin otomatik satır kaydırması tüm sayfayı bozabileceği için ilk sürümde satır ve konum kontrolü kullanıcıdadır.

## 2. Teslim sırası ve kabul testleri

| Aşama | Çalışma | Tamamlanma ölçütü |
| --- | --- | --- |
| A · Araştırma | Örnek CV, başvuru sistemi, lisans ve GitHub kodu incelemesi | Her şablon için kullanım amacı ve kaynak kaydı bulunur. |
| B · Yerel editör | Yeni belge, örnek, kopya, adlandırma, otomatik kayıt, geri al ve yinele, fotoğraf yönetimi, iletişim, özet, deneyim, eğitim, yetenek, dil ve ek bölümler | Kapatıp açınca taslaklar ve farklı başvurular korunur. Boş belgeye örnek bilgi karışmaz. |
| C · Tasarım kataloğu | İlk on düzen, fotoğraf kontrolü, renk, font, yoğunluk, sayfa yakınlaştırma ve canlı baskı önizlemesi | Geçişlerde içerik kaybı olmaz. Tek sütun, yan sütun, başlık bandı, ortalı, serifli ve tarih odaklı stiller karşılaştırılabilir. |
| D · Baskı | Yazı tipleri pakette, A4 sayfalama, çok sayfalı test, gerçek PDF üzerinde metin ve görüntü kontrolü | Türkçe karakterler aranabilir. Birden fazla sayfada son kaydın son kelimesi görünür. İlk sayfa ve son sayfa kenarlarında kesilme olmaz. |
| E · Harici PDF | Sayfa seçimi, metin seçimi, değiştirme, silme, yeni metin, konum, renk, boyut ve farklı kaydetme | Eski metin çıkarılan metinde kalmaz. Dokunulmayan sayfadaki içerik ve konumlar korunur. İmzalı, şifreli ve döndürülmüş sayfalarda sınır açıkça bildirilir. |
| F · Windows paketi | Bağımlılıklardan bağımsız yerel çalıştırma, çevrimdışı başlatma ve hata durumları | Paket içinden örnek açılır, tasarım değişir ve PDF üretilebilir. |
| F2 · 0.2 ChatGPT bağlantısı | Masaüstünde isteğe bağlı tarayıcı girişi, plan izni, model ve kapsam seçimi, seçili CV alanlarını ve PDF satırlarını talimatla düzenleme | Kapsam dışı değişiklik reddedilir. Öneri onaylanana kadar taslak aynı kalır. Uygulanan işlem tek adımda geri alınır. Plan izni yoksa çıkarım isteği yapılmaz. |
| F3 · 0.3 GitHub projeleri | Profil veya depo adresinden seçilen projelerin açıklamalarını ve bağlantılarını CV’ye ekleme | Kullanıcı seçimi ve özel depolar için paylaşım izni korunur. |
| G · 0.4 PDF aktarımı ve sohbet | Sütunlara göre metin gruplama, yerel OCR, alanları kontrol etme, sayfaları farklı CV’lere ayırma, çoklu şablon seçimi ve değişiklik geçmişi | Her taslak ayrı düzenlenebilir. Kaynak PDF korunur. Belge ve hesaba göre ayrılan sohbet yeniden açılabilir. |
| G2 · Planlanan düzenleme araçları | Fotoğraf kırpma, elle sayfa sonu, başvuruya göre bölüm seçme | Değişiklikler önizleme ve baskıda aynı görünür. |
| H · Katalog genişletme | Türkçe, Azerbaycanca ve İngilizce bölüm başlıkları, teknik, yeni mezun, sağlık, yönetici, akademik ve yaratıcı mesleklere özel içerik örnekleriyle 20+ düzen | Her yeni tasarım kısa, uzun, fotoğraflı ve fotoğrafsız örnekle test edilir. Kaynak ve dağıtım koşulları kayıtlıdır. |
| I · Web ve sunucu | Aynı editör, sürümlü JSON API, hesap, eşitleme, yetkilendirme, yedekleme, silme ve isteğe bağlı sunucu baskısı | Yerel profil açık seçimle aktarılır. Farklı kullanıcılar belgelerini birbirinden izole görür. Tarayıcı ve masaüstü aynı örneği eşit sayfa sayısıyla basar. |

## 3. Doğrulama ve yayın

1. Kısa, uzun, fotoğrafsız, bağlantısı uzun ve Türkçe karakterli verileri tüm şablonlara uygula. Sayfa kenarlarını, başlıktan kopmuş kayıtları ve açıklamaları görsel kontrol et.
   - ChatGPT için önce yerel örneklerle izin reddi, hesap, tek alan, onay, geri alma ve sınır senaryolarını çalıştır. Canlı kabulde kullanıcı kendi hesabıyla izin verdiğinde kurgusal örnek üzerinde tek kısa talimatla model yanıtını ve ChatGPT kullanım ayarlarını kontrol et. Manuel düzenlemenin bağlantısız kaldığında da çalıştığını doğrula.
2. Baskıyı bağımsız bir araçla açıp ad, iletişim, iş başlıkları, dil ve son kaydı metin olarak ara. ATS için tek sütunda seçip kopyalama sırasını kontrol et. Bir yazılımın işe alım başarısı garanti edilmez.
3. Dış PDF'de tek değişikliği ayrı kopyaya yaz. Eski ve yeni metni ara, kaynak baytlarını ve diğer sayfanın görüntüsünü karşılaştır. Yeni yazının hedef konumunu gözle kontrol et.
4. Dağıtımdan önce Windows imzalama, kurucu, sürüm güncelleme ve kaldırma akışlarını ekle. Güncellemelerde yerel taslaklar ve şema geçişleri için geri yükleme provası yap.
5. İkinci sürüm öncesi gerçek kullanıcı testini yalnız izin verilen, kişisel verileri ayıklanmış örnekler ile yürüt. İlk ölçümler ilk PDF'ye kadar süre, hatalı taşma sayısı ve doğru eşlenen satır oranıdır.

## 4. Bilinen teknik riskler

PDF'lerde bir satır onlarca parçaya ayrılmış, şekle çevrilmiş veya görüntü içine gömülmüş olabilir. Üst düzey metin nesnesi yoksa ekleme yapılabilir. Gömülü alt küme fontlarında yeni harfler bulunmayabilir. Bu nedenle değişen metinde yerel Noto Sans kullanılır ve sayfa yeniden gösterilir. Bu akış kişisel bilgileri belgeden güvenli biçimde arındırma aracı değildir. Meta veriler, bağlantılar ve gizli içerik ayrıca incelenmelidir.

Tasarım referansları ve uygulamaya aktarılan kararlar [araştırma dosyasında](ARASTIRMA.md) izlenir. Güncel teslim kapsamı ve çalıştırma yönergeleri [README](../README.md) içindedir.
