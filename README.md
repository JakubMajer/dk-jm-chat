# DK & JM chat

Soukromá chatovací PWA pro dva lidi: textové zprávy, fotky, videa, GIFy a emoji.
Každá zpráva ukazuje, kdo ji napsal a kdy.

- **Frontend:** Vite + React + vite-plugin-pwa
- **Backend:** Supabase (databáze, realtime, přihlášení, úložiště souborů)
- **Hosting:** GitHub Pages (nasazuje se automaticky po každém pushi do `main`)

## Jednorázové nastavení

### 1. Supabase
1. Založ projekt na [supabase.com](https://supabase.com) (stačí free tarif, region např. Frankfurt).
2. **SQL Editor → New query** → vlož obsah [`supabase/schema.sql`](supabase/schema.sql) → **Run**.
3. **Authentication → Sign In / Providers** → vypni **Allow new users to sign up**.
   Tím se nikdo cizí nemůže zaregistrovat.
4. **Authentication → Users → Add user → Create new user**. Založ oba účty (e-mail + heslo)
   a zaškrtni **Auto Confirm User**.
5. **Project Settings → API**: zkopíruj **Project URL** a klíč **anon / publishable**.
   Ten klíč je veřejný, data chrání pravidla v databázi.

### 2. GitHub
1. Repo → **Settings → Secrets and variables → Actions → New repository secret**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_GIPHY_KEY` (volitelné, viz níže)
2. Repo → **Settings → Pages → Source: GitHub Actions**.
3. **Actions → Deploy to GitHub Pages → Run workflow** (nebo stačí pushnout).
4. Aplikace poběží na `https://jakubmajer.github.io/dk-jm-chat/`.

### 3. Instalace do telefonu
- **iPhone:** otevřít v Safari → Sdílet → **Přidat na plochu**.
- **Android:** Chrome → menu → **Nainstalovat aplikaci**.

Při prvním přihlášení se aplikace zeptá na jméno, které uvidí ten druhý.

## GIFy
- GIF z galerie jde poslat vždy přes 📎.
- Vyhledávání GIFů (tlačítko **GIF**) se objeví po doplnění `VITE_GIPHY_KEY`:
  [developers.giphy.com](https://developers.giphy.com) → Create an App → API → zkopírovat klíč.

## Lokální vývoj
```bash
cp .env.example .env   # doplnit hodnoty
npm install
npm run dev
```

## Limity
- Jeden soubor max. 50 MB. Fotky se před odesláním zmenší na max. 1920 px.
- Free Supabase: 1 GB souborů, 500 MB databáze. Projekt se uspí po 7 dnech bez aktivity
  (v dashboardu ho jde jedním klikem probudit).
- Ikony se generují z `public/icon.svg` příkazem `npm run icons`.
