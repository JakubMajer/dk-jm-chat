# DK & JM chat

Soukromá chatovací PWA pro dva lidi: textové zprávy, fotky, videa, GIFy a emoji.
Každá zpráva ukazuje, kdo ji napsal a kdy.

Žádný server ani databáze: **zprávy se ukládají přímo do soukromého git repozitáře.**

| Repozitář | Viditelnost | Obsah |
|---|---|---|
| `dk-jm-chat` (tenhle) | veřejný | kód aplikace, hostuje se na GitHub Pages |
| `dk-jm-chat-data` | **soukromý** | zprávy, fotky, videa |

## Jak to funguje
- Každá zpráva = jeden commit do `dk-jm-chat-data`:
  - `messages/RRRR/MM/DD/<čas>-<id>.json` – text, autor, čas
  - `media/RRRR/MM/<id>.jpg|mp4|gif` – přílohy (každá příloha má svůj commit)
  - `profiles.json` – kdo je kdo (stálé ID + jméno). Zprávy jsou podepsané ID,
    takže změna jména se projeví i u starých zpráv.
- **Změna jména:** klik na své jméno vpravo nahoře → Nastavení.
- **Smazání zprávy:** podržet prstem na své zprávě (na počítači pravé tlačítko) → Smazat.
  Smaže se soubor zprávy i příloha; v historii gitu ale zůstanou (git nic nezapomíná).
- JSON zprávy je i v textu commitu, takže aplikace čte celý chat z historie commitů jedním požadavkem.
- Nové zprávy se kontrolují každých 5 s (na pozadí každých 30 s). Opakované dotazy bez změny
  nepočítají do limitu GitHub API.
- Přílohy se stahují jednou a ukládají do mezipaměti telefonu.
- Do aplikace se nikde neukládá žádný klíč: každé zařízení si při prvním spuštění vloží
  vlastní GitHub token, který zůstane jen v něm.

## Jednorázové nastavení

### 1. Repozitář na data
GitHub → **New repository** → název `dk-jm-chat-data`, **Private**, nic dalšího nezaškrtávat.

### 2. Tokeny (pro každého jeden)
GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**
([odkaz](https://github.com/settings/personal-access-tokens/new)):
- **Token name:** např. `dk-jm-chat – Jakub`
- **Expiration:** co nejdelší (po vypršení se v aplikaci jen vloží nový)
- **Repository access:** *Only select repositories* → `dk-jm-chat-data`
- **Permissions → Repository permissions → Contents:** *Read and write*

Druhý člověk nepotřebuje GitHub účet: vytvoř druhý token stejným postupem a pošli mu ho.
Kdo co napsal, se pozná podle jména, které si každý zadá v aplikaci.

### 3. GitHub Pages
1. Repo `dk-jm-chat` → **Settings → Pages → Source: GitHub Actions**.
2. **Actions → Deploy to GitHub Pages → Run workflow** (nebo stačí pushnout do `main`).
3. Aplikace poběží na `https://jakubmajer.github.io/dk-jm-chat/`.

### 4. Instalace do telefonu
- **iPhone:** otevřít v Safari → Sdílet → **Přidat na plochu**.
- **Android:** Chrome → menu → **Nainstalovat aplikaci**.

Při prvním spuštění: token → „Kdo jsi?“ (vybrat sebe, nebo zadat jméno poprvé) → hotovo.
Na dalším zařízení stačí vybrat „Jsem …“ a appka tě pozná jako stejného člověka.

## GIFy
- GIF z galerie jde poslat vždy přes 📎.
- Vyhledávání GIFů (tlačítko **GIF**) se objeví po přidání secretu `VITE_GIPHY_KEY`
  (Settings → Secrets and variables → Actions). Klíč: [developers.giphy.com](https://developers.giphy.com) → Create an App.

## Lokální vývoj
```bash
npm install
npm run dev
```
Volitelně `.env` podle `.env.example`.

## Limity
- Příloha max. 25 MB. Fotky se před odesláním zmenší na max. 1920 px.
- GitHub doporučuje repozitář do ~1 GB a git si pamatuje vše navždy – fotky v pohodě,
  s hodně videi se k limitu dá dojít.
- Zprávy se objevují se zpožděním do ~5 s. Push notifikace bez serveru nejdou.
- Ikony se generují z `public/icon.svg` příkazem `npm run icons`.
