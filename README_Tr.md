<a id="top"></a>

<div align="right">

🇬🇧 [English](./README.md)

</div>

<div align="center">

# Veritas

**Makalelerinin kanıtlayabileceği sorular sor.**

![Version](https://img.shields.io/badge/version-0.1.0-ec9147?style=flat-square)
![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-555?style=flat-square)
![Stack](https://img.shields.io/badge/stack-FastAPI%20%2B%20LangGraph%20%2B%20Neo4j%20%2B%20React-3d85e0?style=flat-square)
![Python](https://img.shields.io/badge/python-3.11%2B-3776ab?style=flat-square)
![Node](https://img.shields.io/badge/node-20%2B%20(optional)-5fa04e?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-e0aaff?style=flat-square)
![MEF University](https://img.shields.io/badge/MEF%20University-COMP%20451%20ders%20projesi-0b2f5b?style=flat-square)

> Adlandırılmış varlık tanıma (NER) üzerine 25 makalelik bir koleksiyon için çok ajanlı araştırma asistanı. Tamamen kendi bilgisayarınızda çalışır; API anahtarı ve ücret gerektirmez. MEF Üniversitesi COMP 451 Proje 2, dersin hocası Şeniz Demir.

</div>

## İçindekiler

- [Genel bakış](#genel-bakış)
- [Özellikler](#özellikler)
- [Ekran görüntüleri](#ekran-görüntüleri)
- [Teknolojiler](#teknolojiler)
- [Gereksinimler](#gereksinimler)
- [Hızlı başlangıç](#hızlı-başlangıç)
- [Nasıl çalışır](#nasıl-çalışır)
- [Ayarlar](#ayarlar)
- [Geliştirme](#geliştirme)
- [Derleme](#derleme)
- [Proje yapısı](#proje-yapısı)
- [Değerlendirme](#değerlendirme)
- [Sorun giderme](#sorun-giderme)
- [Yol haritası](#yol-haritası)
- [Katkı](#katkı)
- [Yazarlar](#yazarlar)
- [Lisans](#lisans)

## Genel bakış

Makale koleksiyonundan Neo4j GraphRAG ile bir bilgi grafı kurulur. Beş LangGraph ajanı ortak bir durum üzerinde çalışır: plan yapar, grafı sorgular, pasajları getirir, atıflı yanıt yazar ve her cümleyi denetler. Proje, yanıtının kaynağını görmek isteyen öğrenci ve araştırmacılar içindir.

```
question ──► Planner ──┬──────────────────────► Retriever ──► Answerer ──► Verifier ──► answer + citations
              (LLM)    └─► Graph query (LLM ─┘     passages +     (LLM)        (LLM)          ▲        │
                           writes Cypher)          graph (Neo4j)                 └── unsupported claims ┘ (one retry)
```

## Özellikler

### Yanıtlar

- Akarak gelen yanıt; her ajanın gerçek durumu ve süresi görünür.
- Her `[E#]` etiketi atıf yapılan pasajı açar.
- Desteklenmeyen cümleler bir kez geri gönderilir, sonra silinir.
- Karşılaştırma sorularında bilgi grafından bir tablo eklenir.
- Sayma ve sıralama soruları için denetlenen, salt okunur Cypher.

### Koleksiyonu keşfetme

- Zaman çizelgesi, filtreler ve her makale için ayrı sayfa içeren kütüphane.
- Bir makaleyi merkeze alan, araştırma alanına göre gruplanan atıf grafı.
- İstatistik grafikleri, kayıtlı demo tekrarları ve dört slaytlık sunum modu.

### Arayüz

- Gece teması (varsayılan) ve fildişi teması, gömülü yazı tipleri.
- `Ctrl+K` komut paleti, `/` soru kutusuna odaklanır.

Arayüz ve yanıtlar İngilizcedir.

## Ekran görüntüleri

**Soru ekranı**

![Soru ekranı](screenshots/ask.png)

**Kanıtlı yanıt**

![Kanıtlı yanıt](screenshots/answer-evidence.png)

**Makale kütüphanesi**

![Makale kütüphanesi](screenshots/library.png)

**Atıf grafı**

![Atıf grafı](screenshots/graph.png)

**Makale sayfası**

![Makale sayfası](screenshots/paper.png)

**İstatistikler**

![İstatistikler](screenshots/insights.png)

**Sunum modu**

![Sunum modu](screenshots/presentation.png)

**Mobil**

<img src="screenshots/mobile.png" alt="Mobil" width="300" />

## Teknolojiler

| Katman | Teknoloji |
|---|---|
| Ajanlar | LangGraph, Python 3.11+ |
| Bilgi grafı | Neo4j 5.26 (APOC), `neo4j-graphrag` |
| Modeller | Ollama: `qwen3:8b`, `nomic-embed-text` |
| API | FastAPI, Uvicorn |
| Arayüz | React 19, TypeScript, Vite 6, lucide-react |

Tarayıcı FastAPI ile HTTP üzerinden konuşur. `POST /api/ask`, satır satır JSON olayları akıtır (`step`, `token`, `reset`, `answer`, `error`). FastAPI, Neo4j'ye Bolt, Ollama'ya HTTP ile bağlanır.

## Gereksinimler

| Gereksinim | Sürüm | Not |
|---|---|---|
| Docker | güncel | Neo4j için |
| Ollama | güncel | modeller yaklaşık 5,3 GB |
| Python | 3.11+ | |
| Node.js | 20+ | yalnızca arayüzü yeniden derlemek için |

## Hızlı başlangıç

```bash
git clone https://github.com/minniesmick/comp451-project2.git
cd comp451-project2
docker compose up -d                        # Neo4j (APOC ile), http://localhost:7474
ollama pull qwen3:8b                        # dil modeli, yaklaşık 5 GB
ollama pull nomic-embed-text                # gömme modeli, yaklaşık 270 MB
```

```bash
python -m venv .venv
.venv/Scripts/activate                      # Windows; macOS / Linux: source .venv/bin/activate
python -m pip install -r requirements.txt
```

```bash
python -m paperagents download              # ACL Anthology'den 25 PDF ve metinleri
python -m paperagents load                  # hazır bilgi grafı (birkaç dakika)
python -m paperagents doctor                # Neo4j, Ollama, modeller ve grafı denetler
python -m paperagents serve                 # http://localhost:8000
```

Grafı yüklemek yerine kendiniz kurmak için `python -m paperagents build` çalıştırın (tek GPU'da 8B modelle yaklaşık 1,5 saat; yeniden başlatınca biten makaleler atlanır). `python -m paperagents export` grafı başkaları için dışa aktarır. `python -m paperagents refresh` yalnızca LLM gerektirmeyen adımları yineler: kaynakça listeleri ve şemadaki örnek adları (GENIA gibi) onlardan hiç söz etmeyen makalelerden silen denetim.

Arayüzsüz soru sormak için: `python -m paperagents ask "Which papers use LUKE-style entity embeddings?"`

## Nasıl çalışır

### Bilgi grafı

| Katman | Kaynak | Düğümler |
|---|---|---|
| Koleksiyon | `papers.json` | `Paper` |
| Atıflar | PDF kaynakçaları, LLM kullanmadan | `Reference` |
| Metin | Neo4j GraphRAG `SimpleKGPipeline` | `Document`, `Chunk` |
| Kavramlar | aynı hat, sabit şemaya göre LLM çıkarımı | `ModelArchitecture`, `ResearchMethod`, `Dataset`, `ResearchTask`, `EvaluationMetric`, `ExperimentalResult`, `ResearchLimitation` |

Aynı etiket ve ada sahip varlıklar makaleler arasında birleştirilir.

### Ajanlar

| Ajan | Görev |
|---|---|
| Planner | soruyu okur, "ilk makale" gibi ifadeleri çözer, alt görevlere böler |
| Graph query | sayma ve sıralama soruları için salt okunur Cypher yazar |
| Retriever | pasajlarda melez arama (vektör ve tam metin) ve graf sorguları |
| Answerer | yalnızca kanıttan, `[E#]` etiketli yanıt yazar |
| Verifier | her cümleyi atıf yaptığı kanıtla karşılaştırır |

### Örnek konuşma

```
User:   I want to explore research papers about named entity recognition
System: I found 8 papers in the collection that match named entity recognition. The most relevant ones: 1. Pooled Contextualized Embeddings …
User:   Show me the details of the first paper
System: (summary with [E#] citations, 8/8 sentences verified)
User:   Which papers does this paper cite?
System: lists its references; those inside the collection are marked
User:   Which papers in this collection cite that paper?
System: the papers with a CITES edge to it
```

## Ayarlar

Varsayılanlar doğrudan çalışır. Değiştirmek için `.env.example` dosyasını `.env` olarak kopyalayın.

```ini
NEO4J_URI=bolt://localhost:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=paperagents
OLLAMA_HOST=http://localhost:11434
LLM_MODEL=qwen3:8b
EMBED_MODEL=nomic-embed-text
EMBED_DIM=768
NEO4J_HTTP_PORT=7474
NEO4J_BOLT_PORT=7687
```

| Anahtar | Anlamı |
|---|---|
| `NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD` | veritabanı bağlantısı |
| `OLLAMA_HOST` | Ollama adresi |
| `LLM_MODEL` | planlayan, yazan ve denetleyen model |
| `EMBED_MODEL`, `EMBED_DIM` | gömme modeli ve vektör boyutu; değişirse graf yeniden kurulmalı |
| `NEO4J_HTTP_PORT`, `NEO4J_BOLT_PORT` | Docker Compose'un kullandığı portlar |

`data/` klasörü PDF, metin ve Neo4j dosyalarını tutar. Başka diske sembolik bağlantı veya junction olabilir.

## Geliştirme

| Servis | Port |
|---|---|
| Arayüz ve API (`serve`) | 8000 |
| Vite geliştirme sunucusu | 5173, `/api` isteklerini 8000'e yönlendirir |
| Neo4j tarayıcı / Bolt | 7474 / 7687 |
| Ollama | 11434 |

`python -m paperagents serve` çalıştırın, sonra `web/` içinde `npm run dev`.

- Yeni ekran: `web/src/views/` altına dosya, `web/src/App.tsx` içine rota ve menü girdisi.
- Yeni API yolu: `paperagents/server.py`, ardından `web/src/api.ts`.
- Yalnızca backend'den gelen değerleri gösterin. Ajanlar sırayla çalışır.
- Değişiklikleri `python -m paperagents selftest` ile denetleyin (LLM gerekmez).

## Derleme

Derlenmiş arayüz `web/out` içinde depodadır; projeyi çalıştırmak için Node gerekmez. Yeniden derlemek için:

```bash
cd web
npm ci
npm run build
```

## Proje yapısı

```text
paperagents/            # Python paketi
  agents/               # ajanlar
    planner.py          # plan ve alt görevler
    graph_query.py      # sayma/sıralama için salt okunur Cypher
    retriever.py        # pasajlar ve graf bilgileri
    answerer.py         # atıflı yanıt
    verifier.py         # cümle denetimi
    workflow.py         # LangGraph akışı
  server.py             # FastAPI ve statik dosyalar
  kg.py                 # graf kurma, dışa/içe aktarma
web/
  src/                  # arayüz kaynağı
  out/                  # depodaki derleme
export/                 # hazır graf ve demo yanıtları
eval/                   # 20 soru ve son sonuçlar
report/                 # ders raporu
screenshots/            # bu dosyadaki görseller
papers.json             # 25 makale
docker-compose.yml      # Neo4j 5 + APOC
```

## Değerlendirme

`qwen3:8b` ile 20 soruluk son koşu ([eval/RESULTS.md](eval/RESULTS.md)). Yeniden ölçmek için `python -m paperagents evaluate`; demo yanıtlarını kaydetmek için `python -m paperagents demo-record`.

| Ölçüm | Sonuç |
|---|---|
| Doğru makalenin kanıt olarak getirilmesi | %100 |
| Atıf taşıyan yanıt cümleleri | %91 |
| Denetçinin desteklediği cümleler | %100 |
| Atıf kesinliği / duyarlılığı (3 soru) | %100 / %100 |
| Ortanca yanıt süresi (Apple M3 Pro) | 38,8 sn |

## Sorun giderme

- `doctor` eksikleri ve düzelten komutu yazar.
- Neo4j ilk açılışta APOC indirmek için bir kez internet ister.
- İlk soru modeli GPU'ya yükler ve bir dakikayı geçebilir. Demodan önce bir soru sorun.
- Gömme modelini değiştirirseniz grafı yeniden kurun.

## Yol haritası

- [ ] "ACE 2005" ve "ACE2005" gibi veri kümesi yazımlarını birleştirmek
- [ ] Atıf değerlendirmesini 3 sorudan fazlasına genişletmek
- [ ] Otomatik arayüz testleri

## Katkı

Dal açın veya fork edin, commit atın, push edin ve `main` dalına pull request açın. Önce `python -m paperagents selftest` ve `npm run build` çalıştırın.

## Yazarlar

- Alper Yusuf Yaman ([@minniesmick](https://github.com/minniesmick))
- Derin Yayımlı
- Zeynep Çakır
- Ceyda Akgün

Ders: COMP 451 (Güz 2026), MEF Üniversitesi. Hoca: Şeniz Demir. Bu bir öğrenci projesidir; MEF Üniversitesi'nin resmi ürünü değildir.

## Lisans

MIT Lisansı ile lisanslıdır. Bkz. [LICENSE](./LICENSE). Makalelerin hakları yazarlarına ve yayıncılarına aittir.

<div align="center">
  <sub>Her iddia kaynağına bağlıdır.</sub>
  <br/><br/>
  <a href="#top">↑ başa dön</a>
</div>
