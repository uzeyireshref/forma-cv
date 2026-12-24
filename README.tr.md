# Forma CV

[English](README.md) · Türkçe

[Sohbetle CV oluşturma, ilana uyarlama, PDF’den şablon çıkarma ve ayarlar](docs/KULLANIM.md#yeni-bir-cv-hazırlama)

Forma CV, Windows için Türkçe bir özgeçmiş editörüdür. Bilgilerinizi bir kez girerek **10 farklı şablonda** CV hazırlayabilir, mevcut bir PDF’de tek bir satırı düzeltebilir veya aynı içeriği yeni bir tasarıma aktarabilirsiniz.

Örneğin aynı PDF’den fotoğraflı bir **Atlas** ve tek sütunlu, fotoğrafsız bir **Yalın** oluşturabilirsiniz. İki taslak ayrı kaydedilir. Bir başvuru için düzenlediğiniz metin diğerini etkilemez.

[Kurulum](#kurulum) · [Kullanım kılavuzu](docs/KULLANIM.md) · [10 şablonun PDF kataloğu](docs/media/Forma-CV-Katalog.pdf) · [Şablon galerisi](docs/media/ana-sablonlar.png) · [Editör](docs/media/editor.png)

![Forma CV ana sayfasında belge oluşturma, PDF araçları ve şablon önizlemeleri](docs/media/ana-sayfa.png)

## Kurulum

[**Windows için indir**](https://github.com/uzeyireshref/forma-cv/releases/latest/download/Forma-CV-Setup.exe) · [Kurulumsuz sürüm](https://github.com/uzeyireshref/forma-cv/releases/latest/download/Forma-CV-Portable.exe) · [Sürüm notları ve doğrulama dosyaları](https://github.com/uzeyireshref/forma-cv/releases/latest)

1. Windows x64 için `Forma-CV-Setup.exe` dosyasını indirip çalıştırın. Masaüstüne ve Başlat menüsüne kısayol eklenir. Node.js, npm veya GitHub hesabı gerekmez.
2. **Boş CV oluştur**, **Şablon seç** veya **PDF aç** ile başlayın. Düzenleme, metin tanıma ve PDF çıktısı çevrimdışı çalışır. ChatGPT bağlantısı isteğe bağlıdır.
3. Kurulu uygulama yeni sürümleri GitHub’dan otomatik denetler ve indirir. Hazır olduğunuzda **Ayarlar → Yeniden başlat ve güncelle** seçeneğini kullanın.

**Kurulumsuz kullanım** için `Forma-CV-Portable.exe` dosyasını açın. Güncelleme geldiğinde **Ayarlar → Yeni sürümü indir** seçeneğini kullanın. Her iki sürüm de taslakları Windows kullanıcı profilinde tutar. Tek başına EXE dosyasını kopyalamak belgelerinizi ve oturumunuzu taşımaz.

**Windows uyarısı** · Dosyalarda Windows yayıncı sertifikası bulunmadığı için SmartScreen uyarı gösterebilir. Dosyayı [resmî sürüm sayfasından](https://github.com/uzeyireshref/forma-cv/releases/latest) indirin ve SHA-256 değerini `SHA256SUMS.txt` ile karşılaştırın. Kurulu uygulama ayrıca güncelleme bilgilerinin imzasını ve inen dosyayı doğrular.

**Eski sürümden geçiş** · 0.4 kullanıyorsanız önce uygulamayı kapatıp profilinizi yedekleyin. Eski sürüm yeni veri düzenini okuyamaz. 0.5 önizlemesi ayrı bir profil kullanır. Önemli önizleme belgelerinizi geçişten önce PDF olarak kaydedin. [Geçiş notları](docs/KULLANIM.md#ilk-kullanım)

## İlk CV’nizi hazırlayın

**Ana sayfa** · boş bir CV açabilir, bir PDF bırakabilir veya bir şablonda kendi bilgilerinizin nasıl görüneceğine bakabilirsiniz. **Şablon seç → CV bilgileri** ile kayıtlı bir CV'yi farklı bir tasarıma kopyalayın. **Ctrl+K** ile CV ve şablonlarınızı arayın. [Ana sayfa kılavuzu](docs/KULLANIM.md#ana-sayfa) · [Son çalışmalar](docs/media/son-calismalar.png) · [Şablondan oluşturma](docs/media/sablondan-olustur.png)

**ChatGPT ile kontrollü düzenleme** · [gönderilecekleri inceleyin](docs/media/ai-paylasim.png), [önerileri tek tek seçin](docs/media/ai-onay.png) ve önceki sürümü ayrı bir kopyada açın. PDF satırı taşındıktan sonra da aynı satırla devam edebilirsiniz. [Kullanım ve sınırlar](docs/KULLANIM.md#gönderilecekler-ve-kilitler)

**Gönderimden önce** · **PDF kontrolü** ile gerçek çıktıyı ve düz metni inceleyin. Bağlantı alanlarını kontrol edin, iki sütunlu CV’yi tek sütunlu Yalın ile karşılaştırın veya aralıkları daraltın. Taslağı değiştirmek için **Düzeni uygula** seçeneğini kullanın. [Kontrol kılavuzu](docs/KULLANIM.md#pdf-kontrolü) · [Karşılaştırma](docs/media/pdf-karsilastirma.png)

1. **Ana sayfa → Boş CV oluştur** ile başlayın. Sol panelden iletişim bilgilerinizi, deneyimlerinizi ve eğitiminizi girin. **Bölüm ekle** ile projelerinizi veya yayınlarınızı ekleyin.
2. **Şablonlar → Tümü** ile tasarımları karşılaştırın. Rengi, yazı tipini ve metin boyutunu ayarlayın. Önizlemedeki metne tıklayıp doğrudan yazın. Ayrıntılı giriş için sol paneli de kullanabilirsiniz.
3. **PDF indir** ile A4 çıktısını kaydedin. Daha sonra aynı taslağa **CV’lerim** üzerinden ulaşabilirsiniz.

**0.5 önizlemesinde sıralama** · A4 önizlemesinden **Sırala** seçeneğini açın. Yeşil tutamaçlarla bölümleri, beyaz tutamaçlarla tek tek kayıtları taşıyın. Tıklayarak veya klavyeyle de konum seçebilirsiniz. [Sıralama kılavuzu](docs/KULLANIM.md#sıralama) · [Ekran görüntüsü](docs/media/siralama.png)

**PDF üzerinde taşıma** · **PDF aç** üzerinden bağımsız metinleri özgün yazı tipini koruyarak taşıyabilirsiniz. Satırı sürükleyin, **Taşımayı uygula** ile kontrol edin ve **Kopyayı kaydet** ile ayrı bir dosya oluşturun. [Desteklenen içerikler ve kısayollar](docs/KULLANIM.md#pdf-üzerinde-metin-taşıma) · [Ekran görüntüsü](docs/media/pdf-tasima.png)

**Başvuru sürümleri** · **Başvuru** düğmesiyle ana CV'den her ilan için ayrı kopyalar hazırlayın. İki şablonu karşılaştırın, ortak güncellemeleri seçin ve gönderilmiş PDF'yi yerel arşive sabitleyin. [Kullanım](docs/KULLANIM.md#başvuru-sürümleri) · [Karşılaştırma ekranı](docs/media/basvuru.png)

## Mevcut PDF’nizi kullanın

**Fotoğraf ve gruplar** · **PDF aç → Nesneler** ile görseli sürükleyin veya köşeden boyutlandırın. Ctrl ile birden fazla öğe seçip gruplayabilirsiniz. Desteklenen bağlantıların tıklama alanı grupla birlikte taşınır. Önizlemeyi inceleyip **Uygula → Kopyayı kaydet** ile bitirin. [Kılavuz ve sınırlar](docs/KULLANIM.md#pdf-nesneleri) · [Fotoğraf](docs/media/pdf-nesneler.png) · [Grup ve bağlantı](docs/media/pdf-gruplar.png)

**PDF aç** ile en fazla 35 MB boyutundaki bir dosyayı seçin.

| Amaç | İzlenecek yol |
| --- | --- |
| Mevcut düzeni koruyup bir satırı düzeltmek | Satıra tıklayın, metni düzenleyin ve **Uygula → Kopyayı kaydet** ile ayrı bir PDF oluşturun. |
| Aynı bilgilerle farklı CV’ler hazırlamak | **Şablona aktar → Bilgileri kontrol et** adımında alanları gözden geçirin. Bir veya birkaç şablon seçip taslakları oluşturun. |
| Bir dosyadaki farklı CV’leri ayırmak | **PDF metni ve sayfalar** sekmesinde her yeni özgeçmiş için **Bu sayfadan yeni CV başlat** seçeneğini işaretleyin. |
| Taranmış belgeleri okumak | **Şablona aktar** sırasında metin azsa yerel OCR devreye girer. Gerekirse **OCR ile tekrar oku** seçeneğini kullanın. |

Metin tanıma Türkçe, Azerbaycanca ve İngilizceyi destekler. Özellikle taranmış veya çok sütunlu belgelerde adları, tarihleri, iletişim bilgilerini ve bölüm sınırlarını kaydetmeden önce kontrol edin.

![Bir PDF’den birden fazla şablon seçerek bağımsız taslaklar oluşturma](docs/media/pdf-aktarim.png)

## ChatGPT ve GitHub ile düzenleme

**ChatGPT → ChatGPT ile devam et** üzerinden giriş yapın ve düzenlenecek alanı seçin. Örneğin **İş deneyimi** bölümünde şu talimatı deneyin.

> Son işimdeki görevleri üç kısa maddeye indir. Şirket adını, unvanı ve tarihleri koru. Yeni bilgi ekleme.

**Gönderilecekler** ile talimatı, alanı ve paylaşılacak geçmişi kontrol edin. Kişisel bilgileri maskeleyebilir, tarihleri, kurumları, unvanları ve sayısal sonuçları kilitleyebilirsiniz. **Önce** ve **Öneri** görünümlerini karşılaştırın. İstemediğiniz değişikliklerin işaretini kaldırıp **Değişiklikleri uygula** ile onaylayın. [Değişiklikler sekmesinde](docs/media/degisiklikler.png) eski ve yeni değerleri inceleyebilirsiniz. [GitHub’dan proje al](docs/media/github-projeler.png) ile profilinizdeki projeleri seçip açıklamalarını ve bağlantılarını CV’ye ekleyebilirsiniz.

### Verileriniz nerede saklanır?

- Taslaklar ve sohbetler bu bilgisayarda saklanır. Sohbetler belge ve ChatGPT hesabına göre ayrılır. **Geçmişi sil** etkin hesap ve belgenin sohbetini temizler.
- **Sürümler** bölümünde onaydan önceki CV’yi ayrı taslak olarak açabilir veya PDF kopyası kaydedebilirsiniz. [Sohbet ve sürüm kayıtları](docs/KULLANIM.md#sohbet-ve-değişiklik-geçmişi) birbirinden bağımsız kapatılabilir ve silinebilir.
- ChatGPT’ye talimat gönderdiğinizde seçili alanın içeriği ve geçmiş paylaşımı açıksa aynı kapsamdaki son altı kayıt paylaşılır. PDF dosyası ve profil fotoğrafı isteğe eklenmez. Kullanım, hesabınızın planına ve çalışma alanı izinlerine bağlıdır.
- ChatGPT ve GitHub özellikleri internet bağlantısı kullanır. Özel depolar için GitHub CLI ile oturum açılması gerekir. [Kılavuzda](docs/KULLANIM.md) hesap izinleri, veri paylaşımı ve sorun giderme adımları bulunur.

## Geliştirme ve testler

Editör React ve TypeScript ile yazıldı. Electron masaüstü penceresini ve PDF çıktısını yönetir. PDFium sayfaları işler, Tesseract.js görüntülerdeki metni okur.

Kaynak kodundan çalıştırmak için Windows x64 üzerinde Node.js ve npm gerekir. Proje Node.js 22.12 ve npm 11 ile test edildi. Depoyu klonlayın veya **Code → Download ZIP** ile indirip açın. `package.json` dosyasının bulunduğu klasörde PowerShell’i açın.

```powershell
npm.cmd ci
npm.cmd start
```

| Komut | İşlevi |
| --- | --- |
| `npm.cmd run dev` | Tarayıcıda yerel arayüz önizlemesini açar. |
| `npm.cmd run build` | TypeScript denetimini ve Vite derlemesini çalıştırır. |
| `npm.cmd test` | Birim testlerini, ayrı profilde masaüstü testlerini ve PDF’lerin yeniden içe aktarım kontrollerini çalıştırır. |
| `npm.cmd run package` | Windows x64 uygulama klasörünü oluşturur. |
| `npm.cmd run dist:win` | Kurulum dosyasını ve taşınabilir sürümü `release/windows` klasörüne yazar. |
| `npm.cmd run package:preview -- --side-by-side` | Önizleme açıkken yeni paketi ayrı bir klasöre yazar. İki önizleme aynı profili kullanır. Yeni sürümü açmadan önce eski pencereyi kapatın. |

[Sekiz aşamalı editör planı](docs/EDITOR-YOL-HARITASI.md) · [Ürün ve uygulama planı](docs/UYGULAMA-PLANI.md) · [Tasarım araştırması ve kaynaklar](docs/ARASTIRMA.md) · [Kaynak kod haritası](docs/KULLANIM.md#kaynak-haritası)
