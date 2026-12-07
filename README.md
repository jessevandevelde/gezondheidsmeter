# Gezondheidsmeter

Deze npm-workspace bevat de Angular 20-frontend in `client/` en de Express-server met TypeScript in `server/`. Gebruik Node 24 zoals vastgelegd in `.node-version`.

## Lokaal starten

Voer vanuit de hoofdmap `npm ci` uit. Start daarna in twee terminals `npm run start:server` en `npm run start:client`.

Open [de frontend](http://127.0.0.1:4200). Angular stuurt verzoeken onder `/api/` door naar poort 3000. Via [de healthcheck](http://127.0.0.1:4200/api/health) controleer je de verbinding met de server.

Bij een nieuwe checkout kopieer je `.env.example` naar `.env` in de hoofdmap. Vul `SUPABASE_SECRET_KEY` in met de serversleutel uit [Supabase API Keys](https://supabase.com/dashboard/project/bsgyygoauhnfdutvrbmz/settings/api-keys). Bewaar de sleutel alleen op de server en buiten Git. De productieversie leest de variabelen uit de procesomgeving. Stel ook `NODE_ENV=production` in en gebruik HTTPS. Als je de serverpoort wijzigt, pas dan ook het doel in `client/proxy.conf.json` aan.

## Database en authenticatie

Voer vanuit de hoofdmap `npm run check:db -w server` uit. De check roept via de Supabase Data API de sessiefunctie aan met een ongeldige hash. Er wordt geen account of sessie aangemaakt. De gewone healthcheck test alleen Express.

De migratie in `supabase/migrations/20261207094500_auth.sql` is al uitgevoerd op project `bsgyygoauhnfdutvrbmz`. Voer die bij een nieuwe database één keer uit na het bestaande Gezondheidsmeter-schema. De functies gebruiken `public.users`, teams, uitnodigingen en pgcrypto. De accounts staan in de eigen gebruikerstabel. Alleen de backend roept de functies aan.

Stuur alle POST-verzoeken als `application/json`. Gebruik vanuit Angular relatieve URL's onder `/api/auth` zodat de browser de cookie meestuurt.

| Route | Gegevens | Resultaat |
| --- | --- | --- |
| `POST /api/auth/register` | `email`, `password`, `firstName`, `lastName`, `birthDate` (JJJJ-MM-DD), `invitationToken` (64 tekens), `privacyAccepted` (true), `privacyVersion` (tekst) | 201. Het team komt uit de uitnodiging en de rol is `gebruiker`. Log daarna in. |
| `POST /api/auth/login` | `email`, `password` | 200 met `accessToken`, `tokenType`, `expiresIn` in seconden en `mustChangePassword`. De browser ontvangt de refresh-cookie. |
| `GET /api/auth/me` | Bearer-token | 200 met id, naam, e-mail, rol en team-ID |
| `POST /api/auth/refresh` | `{}` en cookie `gm_refresh` | 200 met dezelfde velden als bij login. Beide tokens worden vervangen. |
| `POST /api/auth/logout` | `{}` en cookie `gm_refresh` | 204. De huidige sessie wordt ingetrokken en de cookie gewist. |
| `POST /api/auth/password` | Bearer-token, `currentPassword`, `newPassword` | 204. Alle sessies van deze gebruiker worden ingetrokken. Log opnieuw in. |

Bewaar het access token in het geheugen en stuur het als `Authorization: Bearer <accessToken>`. Het is maximaal 15 minuten geldig. De HttpOnly-cookie heeft `SameSite=Strict`. De sessie verloopt uiterlijk 30 dagen na inloggen. De database bewaart alleen SHA-256-hashes van de tokens. Vernieuw maar één keer tegelijk, ook als er meerdere verzoeken tegelijk een 401 krijgen.

Nieuwe wachtwoorden moeten minimaal 12 tekens lang zijn en mogen maximaal 72 UTF-8-bytes bevatten. Bij `mustChangePassword: true` is het profiel geblokkeerd tot de gebruiker het wachtwoord wijzigt. Na vijf mislukte inlogpogingen per e-mailadres binnen 15 minuten volgt 429. Een ongeldig of verlopen token geeft 401 en een onbereikbare database geeft 503.

Gebruik `requireAuth` uit `server/src/auth/index.ts` vóór nieuwe beveiligde routes. Na controle staat het profiel in `res.locals.user`. Controleer per route ook de vereiste rol en het team.

## Build en linting

- `npm run build` bouwt de server en de Angular-frontend.
- `npm test -w server` bouwt de server en test de Express-routes met gesimuleerde Supabase-antwoorden.
- `npm run lint:all` controleert TypeScript, Angular-templates en CSS.
- `npm run eslint:all` en `npm run stylelint` voeren de controles afzonderlijk uit.
