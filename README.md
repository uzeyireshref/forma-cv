# Forma CV

Forma CV is a Windows desktop app for building résumés, editing existing PDFs, and creating tailored versions for different job applications. It includes 10 templates, a Turkish interface, and local text recognition for Turkish, Azerbaijani, and English.

[![Download for Windows](docs/media/download-windows.svg)](https://github.com/uzeyireshref/forma-cv/releases/latest/download/Forma-CV-Setup.exe)

Windows x64 · [Portable EXE](https://github.com/uzeyireshref/forma-cv/releases/latest/download/Forma-CV-Portable.exe) · [Release notes and checksums](https://github.com/uzeyireshref/forma-cv/releases/latest)

[Quick start](#quick-start) · [Template catalog (PDF)](docs/media/Forma-CV-Katalog.pdf) · [Türkçe](README.tr.md) · [Kullanım kılavuzu](docs/KULLANIM.md)

![Forma CV home screen with options to create a résumé, open a PDF, and browse templates](docs/media/ana-sayfa.png)

## Start with a draft or a PDF

[Guided creation](docs/media/sohbetle-cv.png) · [Job-specific draft](docs/media/ilana-ozel.png) · [PDF layout extraction](docs/media/pdf-sablon-cikar.png) · [Settings](docs/media/ayarlar.png)

| Task | Where to start |
| --- | --- |
| Create a résumé | Choose **Boş CV oluştur** to start with a blank document, or **Örnek CV aç** to explore a fictional example. |
| Start a conversation | In **AI ile CV oluştur**, choose a résumé language and describe your experience or ask ChatGPT to interview you. Review each proposed change before creating the document. |
| Reuse a PDF design | Choose **PDF’den şablon çıkar** to analyze columns, type sizes, colors, and portrait placement locally. Adjust the reconstruction, compare it with the original, and optionally save just the layout to the gallery. |
| Try another layout | Open **Şablonlar**, filter by photo or column count, and choose a saved CV under **CV bilgileri**. Preview each page before creating an independent copy. |
| Correct an existing PDF | Drop a PDF onto the home screen and choose **PDF düzenle**. Edit text, move supported objects, and save a separate copy. |
| Turn a PDF into new drafts | Choose **Şablona aktar**, review the extracted fields, and select one or more templates. You can also split a file containing several résumés. |
| Prepare a job application | Choose **İlana özel CV** beside your recent work. Paste a posting to prioritize matching experience and skills in a separate copy. Optional ChatGPT suggestions require a separate send and review step. |
| Set defaults | Open **Ayarlar** to manage the language of new documents, workspace colors, zoom, autosave frequency, and ChatGPT account and history preferences. |

PDF design extraction uses the first page of each résumé to build a reflowable layout. Review scans and complex designs carefully. Exact font faces, illustrations and unusual arrangements may differ. Saved layouts are independent of the source document and contain no profile, photo, or PDF.

Click text on the A4 preview to edit it in place. Reorder sections and experience entries by dragging or using the keyboard. **PDF kontrolü** lets you check links, page breaks, and extracted text before export.

[Editor](docs/media/editor.png) · [Template gallery](docs/media/ana-sablonlar.png) · [PDF import](docs/media/pdf-aktarim.png) · [Layout comparison](docs/media/pdf-karsilastirma.png)

## Quick start

1. [Download Forma-CV-Setup.exe](https://github.com/uzeyireshref/forma-cv/releases/latest/download/Forma-CV-Setup.exe) and run it. The installer adds desktop and Start menu shortcuts for your Windows account. No Node.js, npm, or GitHub account is required.
2. Choose **Boş CV oluştur** for a blank résumé, **Şablon seç** for a template, or **PDF aç** for an existing PDF. Editing, OCR, and PDF export work offline.
3. The installed app checks GitHub for releases and downloads verified updates in the background. Choose **Ayarlar → Yeniden başlat ve güncelle** when you are ready.

**Prefer to skip installation?** Run [Forma-CV-Portable.exe](https://github.com/uzeyireshref/forma-cv/releases/latest/download/Forma-CV-Portable.exe). In **Ayarlar**, download a newer portable file when one is available. Both editions store drafts in the Windows user profile. Copying the EXE does not transfer documents or sessions.

**Windows security.** The executables have no Windows publisher certificate. SmartScreen may show a warning. Use the [official release](https://github.com/uzeyireshref/forma-cv/releases/latest) and compare the file’s SHA-256 with `SHA256SUMS.txt` before opening it. The installed app independently verifies its update metadata signature and the installer hash.

**Moving from 0.4 or a preview?** Back up your local profile with Forma CV closed first. The 0.5 storage format is incompatible with 0.4. The preview uses a separate profile. Save important preview documents as PDFs before switching.

## Local data and optional integrations

- **Storage.** Drafts, photos, archived PDFs, and saved conversations stay in the local app profile. Chat history and document versions have separate controls. Local drafts and history can contain sensitive information and have no additional app-level encryption.
- **ChatGPT.** Sign in to request edits. Inspect the [outgoing content](docs/media/ai-paylasim.png), mask personal details, and choose whether to include up to six recent records from the same editing scope. The request includes the selected text or fields, your instruction, and any enabled context. Original PDF files and profile photos are excluded. [Review individual changes](docs/media/ai-onay.png) before applying them. Access depends on your account and workspace settings.
- **GitHub.** Select repositories to import project descriptions and links. Private repositories require an authenticated GitHub CLI session and a separate confirmation before sharing private project details with ChatGPT.

## PDF limitations

PDF input is limited to 35 MB. Direct editing is intended for small changes. Moving a line does not reflow surrounding content. Some objects cannot be moved safely. Review names, dates, and column order after OCR, especially on scanned pages. The template import workflow gives you a fully editable draft when a layout needs substantial changes.

## Development

Forma CV uses Electron, React, TypeScript, Vite, PDFium, and Tesseract.js. To build from source on Windows x64, clone the repository or extract **Code → Download ZIP**. Open PowerShell beside `package.json`. Tested with Node.js 22.12 and npm 11.

```powershell
npm.cmd ci
npm.cmd start
```

| Command | Purpose |
| --- | --- |
| `npm.cmd run dev` | Preview the browser interface without desktop-only features. |
| `npm.cmd run build` | Type-check the project and build the renderer. |
| `npm.cmd test` | Run unit tests, isolated Electron scenarios, and PDF round-trip checks. |
| `npm.cmd run package` | Build an unpacked Windows app in `release/windows/win-unpacked`. |
| `npm.cmd run dist:win` | Build the installer and portable app in `release/windows`. See the [release guide](docs/RELEASING.md). |
| `npm.cmd run package:preview -- --side-by-side` | Build a versioned preview folder. |

The screenshots and template catalog use fictional sample data. The [user guide](docs/KULLANIM.md), [development roadmap](docs/EDITOR-YOL-HARITASI.md), and [design references](docs/ARASTIRMA.md) are in Turkish.
