# Forma CV

Forma CV, Windows için Türkçe bir özgeçmiş editörüdür. Bilgilerinizi bir kez girerek **10 farklı şablonda** CV hazırlayabilir, mevcut bir PDF’de tek bir satırı düzeltebilir veya aynı içeriği yeni bir tasarıma aktarabilirsiniz.

Örneğin aynı PDF’den fotoğraflı bir **Atlas** ve tek sütunlu, fotoğrafsız bir **Yalın** oluşturabilirsiniz. İki taslak ayrı kaydedilir. Bir başvuru için düzenlediğiniz metin diğerini etkilemez.

[Kurulum](#kurulum) · [Kullanım kılavuzu](docs/KULLANIM.md) · [10 şablonun PDF kataloğu](docs/media/Forma-CV-Katalog.pdf) · [Şablon galerisi](docs/media/sablonlar.png)

![Forma CV editöründe solda kişisel bilgiler, ortada A4 önizlemesi ve sağda tasarım seçenekleri](docs/media/editor.png)

## Kurulum

Windows x64 üzerinde Git, Node.js ve npm gerekir. Proje Node.js 22.12 ve npm 11 ile test edildi. Depoya erişimi olan bir GitHub hesabıyla PowerShell’de şu komutları çalıştırın.

```powershell
git clone https://github.com/uzeyireshref/forma-cv.git
Set-Location forma-cv
npm.cmd ci
npm.cmd start
```

İlk kurulumda bağımlılıklar indirilir. Uygulama açıldığında kurgusal bir örnek CV görürsünüz. CV hazırlama, PDF aktarımı, taranmış metni okuma ve PDF oluşturma çevrimdışı çalışır. Bu işlemler için ChatGPT hesabı gerekmez.

### Taşınabilir Windows paketi

Uygulamayı kapatıp proje klasöründe `npm.cmd run package` çalıştırın. Oluşan `release/Forma CV 0.4/Forma CV.exe` dosyasını açın. Başka bir bilgisayara taşırken **Forma CV 0.4** klasörünün tamamını kopyalayın. Taslaklar ve oturumlar Windows kullanıcı profilinde kalır.

## İlk CV’nizi hazırlayın

1. **CV’lerim → Boş CV oluştur** ile başlayın. Sol panelden iletişim bilgilerinizi, deneyimlerinizi ve eğitiminizi girin. **Bölüm ekle** ile projelerinizi veya yayınlarınızı ekleyin.
2. **Şablonlar → Tümü** ile tasarımları karşılaştırın. Rengi, yazı tipini ve metin boyutunu ayarlayın. Önizlemedeki bir alana tıklayarak düzenleme formuna dönün.
3. **PDF indir** ile A4 çıktısını kaydedin. Daha sonra aynı taslağa **CV’lerim** üzerinden ulaşabilirsiniz.

## Mevcut PDF’nizi kullanın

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

**Önce** ve **Öneri** görünümlerini karşılaştırın. **Değişiklikleri uygula** ile onaylayın. [Değişiklikler sekmesinde](docs/media/degisiklikler.png) eski ve yeni değerleri inceleyebilirsiniz. [GitHub’dan proje al](docs/media/github-projeler.png) ile profilinizdeki projeleri seçip açıklamalarını ve bağlantılarını CV’ye ekleyebilirsiniz.

### Verileriniz nerede saklanır?

- Taslaklar ve sohbetler bu bilgisayarda saklanır. Sohbetler belge ve ChatGPT hesabına göre ayrılır. **Geçmişi sil** etkin hesap ve belgenin sohbetini temizler.
- ChatGPT’ye talimat gönderdiğinizde seçili alanın içeriği ve aynı kapsamdaki son altı kayıt paylaşılır. PDF dosyası ve profil fotoğrafı isteğe eklenmez. Kullanım, hesabınızın planına ve çalışma alanı izinlerine bağlıdır.
- ChatGPT ve GitHub özellikleri internet bağlantısı kullanır. Özel depolar için GitHub CLI ile oturum açılması gerekir. [Kılavuzda](docs/KULLANIM.md) hesap izinleri, veri paylaşımı ve sorun giderme adımları bulunur.

## Geliştirme ve testler

Editör React ve TypeScript ile yazıldı. Electron masaüstü penceresini ve PDF çıktısını yönetir. PDFium sayfaları işler, Tesseract.js görüntülerdeki metni okur.

| Komut | İşlevi |
| --- | --- |
| `npm.cmd run dev` | Tarayıcıda yerel arayüz önizlemesini açar. |
| `npm.cmd run build` | TypeScript denetimini ve Vite derlemesini çalıştırır. |
| `npm.cmd test` | Birim testlerini, ayrı profilde masaüstü testlerini ve PDF’lerin yeniden içe aktarım kontrollerini çalıştırır. |
| `npm.cmd run package` | Windows x64 uygulama klasörünü oluşturur. |

[Ürün ve uygulama planı](docs/UYGULAMA-PLANI.md) · [Tasarım araştırması ve kaynaklar](docs/ARASTIRMA.md) · [Kaynak kod haritası](docs/KULLANIM.md#kaynak-haritası)
