# Forma CV kullanım kılavuzu

Windows x64 üzerinde çalışan Türkçe CV editörü. On şablon, yerel taslaklar, PDF düzenleyicisi ve isteğe bağlı ChatGPT bağlantısı içerir.

[Kurulum](../README.md) · [Editör görünümü](media/editor.png) · [Şablonlar](media/sablonlar.png) · [Örnek PDF kataloğu](media/Forma-CV-Katalog.pdf)

## İlk kullanım

1. [Kurulum adımlarını](../README.md) tamamlayıp uygulamayı başlatın. Windows paketini oluşturduysanız `release/Forma CV 0.4/Forma CV.exe` dosyasını açın. Başka bir bilgisayara taşımak için tüm Forma CV 0.4 klasörünü birlikte kopyalayın. PDF aktarımı, elle düzenleme ve PDF oluşturma çevrimdışı çalışır. ChatGPT için internet bağlantısı ve hesap gerekir.
2. İlk açılışta kurgusal bir özgeçmiş gösterilir. Kendi CV'niz için **CV’lerim → Boş CV oluştur** seçeneğini kullanın. Üstteki belge adına tıklayarak taslağı adlandırın.
3. Fotoğraf, ad, unvan ve iletişim bilgilerini girin. Özet, iş, eğitim, yetenek, dil ve sertifika alanlarını açmak için sol paneli kaydırın. Önizlemedeki bir başlığa tıklayarak da ilgili forma gidebilirsiniz.
4. **Bölüm ekle** ile proje, yayın, gönüllülük gibi kendi alanlarınızı açın. **Kayıt ekle** ile yeni deneyim girin. Her açıklama satırı iş deneyiminde bir maddeye dönüşür. Oklarla kayıtları ve bölümleri taşıyın. İki sütunlu şablonlarda sıralama ilgili sütun içinde uygulanır.
5. Sağdaki **Şablonlar → Tümü** seçeneği on düzeni açar. Küçük önizlemeler aynı örnek profili gösterir. Ortadaki A4 sayfası kendi verilerinizi gösterir. Şablon seçtiğinizde renk ve font şablonun varsayılanlarına döner. İsterseniz yeniden ayarlayabilirsiniz. Yalın, Klasik, Zirve ve Odak fotoğraf kullanmaz.
6. **PDF indir** ile hedef dosyayı seçin. Başka bir başvuru için **CV’lerim** içindeki kopyalama simgesiyle bir sürüm oluşturabilirsiniz. Uygulama taslakları yerel IndexedDB'de saklar. Dosya olarak dışarı aktarılan PDF'ler ayrıca saklanır.

**Kısayollar** — Ctrl+Z geri alır. Ctrl+Y veya Ctrl+Shift+Z yineler. Ana editörde Ctrl+S ya da Ctrl+P PDF oluşturur.

## Bir PDF’den birden çok CV oluşturma

1. **PDF aç → Şablona aktar** ile belgenin tüm sayfalarını inceleyin. Bekleyen satır düzenlemeniz varsa önce uygulayın veya iptal edin. [Aktarım ekranında](media/pdf-aktarim.png) ilk şablon Atlas seçili gelir.
2. **PDF metni ve sayfalar** sekmesinde sayfa sınırlarını kontrol edin. Yeni bir e-posta adresi veya belirgin bir profil başlığı farklı bir CV’ye işaret edebilir. **Bu sayfadan yeni CV başlat** seçeneğiyle sayfaları ayırın ya da birleştirin. Üstteki listeden her CV’ye geçebilirsiniz. Sayfa ayrımını değiştirmek veya OCR’ı tekrar çalıştırmak, onayınızla formdaki düzeltmeleri sıfırlar.
3. **Bilgileri kontrol et** sekmesinde adınızı, iletişim bilgilerinizi, fotoğrafınızı, bölümlerinizi, tarihleri ve bağlantıları kontrol edin. Önizlemede bir alana tıklayarak düzenleyebilirsiniz. Fotoğrafın yerine logo gelmişse fotoğrafı değiştirin veya kaldırın.
4. Alttaki şablonlara tıklayarak seçim yapın. Tek bir şablonu kullanmak için diğer seçimleri kaldırın. **Tümünü seç** on tasarımı seçer. Örneğin iki CV ve üç şablon seçtiğinizde **6 CV oluştur** düğmesi görünür. Her taslak bağımsızdır. Kaynak dosya korunur. PDF'de henüz kaydedilmemiş değişiklikler varsa PDF düzenleyicisi açık kalır.
5. **CV’lerim** üzerinden istediğiniz taslağı açıp **PDF indir** ile dışa aktarın. Her taslağın sayfa sayısı ve yerleşimi değişebilir.

Analiz cihazda çalışır ve ChatGPT kullanımı gerektirmez. Uygulama yerleşimi ve sık kullanılan Türkçe, Azerbaycanca ve İngilizce başlıkları değerlendirir. Metin azsa masaüstünde paketle gelen Tesseract OCR devreye girer. Gerekirse **OCR ile tekrar oku** ile tüm sayfaları yeniden okuyabilirsiniz. Bulanık taramalar, farklı sütun yapıları, aynı sayfadaki birden fazla profil, bağlantı simgeleri ve özel başlıklar elle düzeltme gerektirebilir. OCR taranmış bir sayfadan portreyi otomatik ayırmaz.

## ChatGPT ile düzenleme

1. Üst çubukta **ChatGPT → ChatGPT ile devam et** seçeneğini açın. [Giriş ekranı](media/chatgpt.png) üzerinden varsayılan tarayıcınıza geçersiniz. OpenAI sayfasında hesabı ve varsa çalışma alanını seçin. Uygulama adını kontrol edin ve plan kullanımına izin verin. Tarayıcıdaki geri dönüş sayfası açılınca Forma CV’ye dönün.
2. İlk bağlantıda kullanım bilgisini okuyup **Anladım** düğmesine basın. Hesabınız için listelenen modellerden birini seçin. **Düzenlenecek alan** listesinden tüm CV’yi, yalnızca tasarımı, kişisel bilgileri, bir bölümü veya tek bir kaydı seçebilirsiniz. PDF'de geçerli sayfayı ya da bir metin satırını seçin. PDF editöründe bir satır açıkken asistan yalnızca o satır üzerinde çalışır.
3. İsteğinizi yazıp yukarı oka veya **Ctrl+Enter** tuşlarına basın. Örneğin “Yalnızca bu iş deneyimindeki açıklamayı üç kısa maddeye indir. Sayı veya unvan ekleme.” Tasarımı değiştirmek için “Fotoğrafsız, tek sütunlu bir şablon seç ve başlıkları lacivert yap.” diyebilirsiniz.
4. **Önce** ve **Öneri** görünümlerini karşılaştırın. Tarihleri, kişisel bilgileri, başarıları ve sayfa düzenini kontrol edin. CV'de öneriyi yeni bir talimatla düzeltebilirsiniz. **Değişiklikleri uygula** tüm öneriyi tek adımda işler. **Vazgeç** öneriyi siler. Editörde geri alma çalışır. Harici PDF için ayrıca **Kopyayı kaydet** düğmesine basın. PDF’de diğer satırlar otomatik kaymaz.

### Sohbet ve değişiklik geçmişi

**Değişiklikleri uygula** sonrasında konuşma açık kalır. **Sohbet** sekmesi bu belge ve hesap için kayıtlı mesajları gösterir. **Değişiklikler** sekmesinde bir kaydı açıp tarihini, kapsamını, önceki ve sonraki değerleri görebilirsiniz. Geri alınan ve yinelenen asistan işlemleri ayrıca görünür. [Örnek değişiklik kaydı](media/degisiklikler.png) test verisi kullanır.

Taslaklar belge kimliğiyle, PDF’ler dosya içeriğiyle eşleştirilir. Aynı PDF’yi farklı adla açtığınızda geçmiş korunur. **Kopyayı kaydet** ile oluşturulan değişmiş PDF, işlem sırasındaki geçmişin bir kopyasını alır. Uygulama dışında yeniden oluşturulan PDF farklı bir belge sayılabilir. Şablonla oluşturulan her yeni taslak kendi sohbetiyle başlar. PDF’nin içine sohbet kaydı yazılmaz.

Kayıtlar aynı Windows profilindeki yerel IndexedDB’de kalır. Sohbetler ve önceki metinler kişisel bilgiler içerebilir ve ayrıca şifrelenmez. **Geçmişi sil** sadece bu belgenin aktif hesaptaki kayıtlarını temizler. Bir Forma taslağını silmek o taslağın yerel sohbetlerini de kaldırır. Çıkış yapmak geçmişi temizlemez. Geçmiş, belgenin yedeği değildir. Bekleyen öneriler pencere kapatıldığında uygulanmaz. Önceki sürümlerde saklanmamış konuşmalar geri getirilemez.

### GitHub projelerini ekleme

1. **ChatGPT** panelinde bir Forma taslağı için **Tüm CV** veya **Projeler** alanını seçin. Mevcut PDF'de **Personal Projects / Projeler** başlığı bulunan sayfayı açın ve satır seçimini kapatın.
2. **GitHub’dan proje al** düğmesine basın veya proje isteğinize `github.com/kullanıcı` ya da `github.com/kullanıcı/depo` biçiminde bir adres ekleyin. Genel bir tarayıcı açılmaz. GitHub’dan depo bilgileri alınır. [Örnek seçim ekranı](media/github-projeler.png) kurgusal verileri gösterir.
3. Hesabın herkese açık depoları listelenir. **Özel depolarımı da göster** seçeneği, Windows'ta standart konuma kurulmuş ve oturumu açık GitHub CLI üzerinden kendi hesap adınızı doğrular. Özel bir depoyu CV’ye eklemeniz erişim izinlerini değiştirmez. CV’yi alanlar depo adını ve yazdığınız açıklamayı görür, bağlantıyı açmak için ayrıca GitHub yetkileri gerekir.
4. En fazla altı depoyu istediğiniz sırada işaretleyin ve **Projeyi incele** adımına geçin. Yalnızca seçilen depoların README girişleri ve mevcut açıklamaları kullanılır. README eksikse kısa bir açıklama yazabilirsiniz. Kişisel veya gizli bilgileri paylaşmadan önce metinleri kontrol edin.
5. Açıklamaları elle yazıp **Belgede önizle** seçeneğiyle model isteği göndermeden devam edebilirsiniz. **ChatGPT ile düzenle** seçeneği talimat, bölüm başlığı ve seçilen proje verileriyle bir plan isteği yapar. Özel depo bilgilerinin gönderimi için ayrıca onay gerekir. Depo adreslerini Forma CV ekler.
6. **Önce / Öneri** görünümünde metin ve bağlantıları karşılaştırın. **Değişiklikleri uygula** düğmesiyle onaylayın. PDF'de **Kopyayı kaydet** ile ayrı bir dosya yazın.

Liste profil başına en fazla 500 depoyu kapsar. PDF’de metin olarak okunabilen, tek bir proje başlığı gerekir. Uygulama bir sonraki başlığa kadar olan alanı sayfa düzeninden tahmin eder. Sütunları ve bölüm sınırlarını önizlemede kontrol edin. Metin sığmazsa açıklamaları kısaltın. Karmaşık çizimler ve taramalar için elle düzenleme gerekebilir.

### Tarayıcıda kurum izni hatası

OpenAI sayfasında `3p_delegated_access_policy_denied` görünürse seçilen çalışma alanı dış uygulama erişimine izin vermiyor. Bu hata tarayıcıda kalabilir. Forma CV'ye dönüp **Tarayıcıda hata aldım** düğmesine basın. Bu seçenek bekleyen girişi iptal eder. [Erişim yardımı](media/chatgpt-erisim.png) giriş öncesinde **Çalışma alanı ve giriş yardımı** ile de açılır.

- **Kişisel kullanım** için kişisel hesabınız veya ayrı bir kişisel çalışma alanınız varsa [ChatGPT profil menüsünde](https://help.openai.com/en/articles/20001068-using-multiple-chatgpt-accounts-on-web-and-mobile) doğru hesabı kontrol edin. Forma CV'de **Başka hesap veya çalışma alanı seç** düğmesine basın. OpenAI seçenek sunarsa **Personal / Kişisel** alanı seçin. Yeni oturum, seçtiğiniz alanın planını kullanır. Kurumsal belgeleri kişisel hesaba göndermeden önce kurumunuzun kurallarını kontrol edin.
- **Kurum planı** için yöneticinizin [Admin Console](https://admin.openai.com/) içinde **Tenant settings → External access → All Open Source Software (OSS) → Use ChatGPT plan** ayarını ve varsa Forma CV'ye özel kısıtlamaları incelemesi gerekir. Bu ayar başka uygulamaları da etkileyebilir. [OpenAI plan kullanımı ve yönetici izinleri](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites) kurumun planı ve çalışma alanı koşullarını açıklar.
- Kişisel hesapta da aynı uyarı çıkarsa hata sayfasındaki **Copy diagnostics** bilgilerini [OpenAI desteğiyle](https://help.openai.com/) paylaşın. Giriş bağlantısı, şifre veya oturum belirteci göndermeyin.

### Plan, gizlilik ve oturum

- Hesapla giriş ve plan kullanımı ayrı izinlerdir. [OpenAI’nin yerel uygulama akışı](https://developers.openai.com/siwc/token-sharing-open-source) ile onaylanmış istekler plan hakkını kullanır. Plan ve çalışma alanı koşulları geçerlidir. İzinlerinize göre kredileriniz de kullanılabilir. Forma CV bir API anahtarı istemez ve ayrı bir API faturalandırma yoluna geçmez.
- **Kullanımı yönet** ile [ChatGPT kullanım ayarlarını](https://chatgpt.com/settings/usage) açın. Yalnızca dahil olan hakkı kullanmak istiyorsanız kişisel hesabınızda uygulamaların ek kredi kullanma seçeneğini kapalı tutun. [Plan kullanımı ve sınırlar](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites) hesap türüne göre değişir. Bir isteği iptal etmek ya da öneriyi reddetmek işlenmiş kullanımın iade edileceği anlamına gelmez.
- Giriş ve model listeleme sırasında CV gönderilmez. **Gönder** ile talimatınız, seçtiğiniz alan ve aynı kapsamdaki en son altı mesaj veya işlem kaydı OpenAI’ye gider. GitHub incelemesi normal sohbet bağlamına eklenmez. Tüm CV seçimi iletişim bilgilerinizi ve taslağa eklenen projeleri de kapsar. PDF'de seçili satırların metni ve konumları gönderilir. Fotoğraf, özgün PDF dosyası ve diğer taslaklar bu isteğe eklenmez. Taranmış metni düzenlemek için önce şablona aktarın.
- Oturum bilgileri Electron safeStorage ile Windows profilinde şifrelenir. **Çıkış yap** etkin oturumun yenileme iznini iptal etmeyi dener ve yerel oturum anahtarlarını siler. Yeniden girişte aynı bağlantı kaydını kullanabilmek için hesap etiketi ve kayıt kimliği korunur. Hesap seçicisinden başka hesap veya çalışma alanı ekleyebilirsiniz. Aynı Windows profilini paylaşan kişiler aynı yerel CV taslaklarına ulaşabilir.
- ChatGPT web sitesindeki sohbetlerinize erişilmez. İstekler [OpenAI belgelerindeki](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference) `store: false` ayarı ile yapılır. Forma CV kendi yerel sohbet kayıtlarını tutar.
- Bu sürümde ChatGPT bağlantısı masaüstüyle sınırlıdır. Ücretli veya uzak sunucuda barındırılan sürüm için [OpenAI’nin ilgili başvuru süreci](https://developers.openai.com/siwc/token-sharing-open-source) ayrıca değerlendirilmelidir.

## Elinizdeki PDF'yi değiştirme

**PDF aç** ile en fazla 35 MB boyutunda bir belge seçin. Sayfadaki bir metin parçasına ya da soldaki listeye tıklayın. İçeriği, puntoyu, rengi, kalınlığı ve konumu düzenleyip **Uygula** düğmesine basın. **Metin ekle** ile sayfaya tıklayarak yeni satırlar yerleştirin. Konumlar sol üst köşeden ölçülür ve metnin taban çizgisi esas alınır. Yeni içerik için boş sayfa ekleyebilirsiniz.

- **Kopyayı kaydet** düğmesini kullanana kadar PDF düzenlemeleri bellekte tutulur. Aynı kaynak yolu seçildiğinde uygulama farklı bir ad ister. Kaydettiğiniz kopyayı açarak düzenlemeye devam edebilirsiniz.
- Seçili metin nesneleri sayfa içeriğinden çıkarılır. Yeni metin Noto Sans ile yazılır. Font, harf genişliği ve satır sonu özgün belgeden farklı görünebilir. Konumu önizleyin, gerekiyorsa geri alın. Diğer satırlar otomatik kaymaz.
- Bazı belgelerde metin parçaları ayrı görünür veya seçilemez. Doğrudan PDF düzenleme sırasında taramaların üzerine yeni yazı ekleyebilirsiniz. Metni okuyup Forma alanlarına almak için **Şablona aktar** seçeneğini kullanın.
- Döndürülmüş sayfalar, dijital imzalı belgeler ve açma parolası isteyen dosyalar için doğrudan düzenleme sınırlıdır. Bağlantı hedefleri, belge özellikleri, gizli metin ve form alanları ayrıca kontrol edilmelidir. Bu düzenleyici güvenli karartma amacıyla kullanılmamalıdır.
- Deneme sürümü yerel çalışır. Cihazdaki diğer kişilerle aynı Windows profilini paylaşıyorsanız taslakların uygulama düzeyinde parola koruması bulunmadığını dikkate alın.

## Geliştirme

Windows x64'te Node.js 22.12 ve npm 11 ile sınandı. Bağımlılıklar kilit dosyasında tutulur.

```powershell
npm.cmd ci
npm.cmd start
```

- `npm.cmd run dev` yerel web önizlemesini açar. Web'de tarayıcı baskısı ve dosya indirme kullanılır. Sunucu, hesap ve eşitleme eklenmedi.
- `npm.cmd run package` Windows klasörünü oluşturur. Paketleme öncesinde çalışan Forma CV örneğini kapatın. Hazır klasör kurucu içermez ve uygulama adına ayrıca kod imzalama yapılmamıştır.
- `npm.cmd test` TypeScript, üretim derlemesi, yerel OAuth akış testleri ve ayrı profille Electron testlerini çalıştırır. Paketli sürüm için `node tests/desktop.mjs --packaged` ve `node tests/ai.mjs --packaged` kullanın. `node --test tests/chatgpt.test.mjs` hesap ve yanıt işleme testlerini ayrı çalıştırır. Otomatik testler gerçek kullanıcı oturumu veya plan hakkı kullanmaz.
- `python -m pip install --target tmp/python pypdf pypdfium2 Pillow` ve ardından `python tests/verify.py` ile test PDF'lerini kontrol edin. Deneme verileri `tmp/pdfs` altına, on şablonun karşılaştırma kataloğu ve Atlas örneği `output/pdf` altına yazılır.

## Kaynak haritası

| Konum | Sorumluluk |
| --- | --- |
| desktop/main.cjs, preload.cjs | Windows penceresi, sınırlı kayıt köprüsü, yerel kaynaklar, PDF baskısı |
| desktop/chatgpt.mjs, inference.mjs | OAuth, izin ve oturum yönetimi, model listesi, istek ve yanıt işleme |
| desktop/github.mjs, src/ProjectPicker.tsx, src/projects.ts | GitHub depo seçimi, açıklama inceleme, özel depo onayı ve proje alanı yerleşimi |
| src/Assistant.tsx, changes.ts, assistant.css | Kapsam seçimi, sohbet, öneri doğrulama, karşılaştırma ve onay |
| src/memory.ts | Hesap ve belgeye göre konuşmalar, işlem günlüğü, kopya geçmişi |
| src/ImportDialog.tsx, importCV.ts, import.css, desktop/ocr.cjs | Sayfa analizi, yerel OCR, içerik kontrolü ve toplu şablon seçimi |
| tests/import.mjs, import.test.mjs | Aktarım ve geçmiş testleri. Paket için `node tests/import.mjs --packaged` |
| src/model.ts, storage.ts | Profil, tekrar eden kayıtlar, şablon tercihi ve taslaklar |
| src/Panels.tsx, main.tsx, app.css | Formlar, galeri, yakınlaştırma ve işlem geçmişi |
| src/Paper.tsx, paper.css | Gerçek boyutta ölçüm, sayfa geçişleri, şablon ve baskı stilleri |
| src/pdf.ts, PdfEditor.tsx, pdf.css | PDFium ile okuma, görüntüleme ve seçili nesne üzerinde değişiklik |
| tests/desktop.mjs, verify.py | Masaüstü ve bağımsız PDF doğrulaması |

Araştırma için indirilen önizlemeler ve incelenen başka proje dosyaları `tmp/research` altındadır. Bunlar dağıtımın parçası değildir. Gerekli lisanslar paket içindeki `licenses` dizininde ve ilgili çalışma zamanı dosyalarının yanında bulunur.
