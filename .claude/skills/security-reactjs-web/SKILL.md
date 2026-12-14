---
name: security-reactjs-web
description: >
  Use this skill whenever the user asks about security, vulnerabilities, or
  hardening in a React.js or TypeScript web application. Triggers include:
  "React security", "XSS React", "CSRF React", "secure React app",
  "TypeScript security", "React auth security", "protect React", "CSP React",
  "Content Security Policy", "dangerouslySetInnerHTML", "sanitize input React",
  "secure environment variables React", "React token storage", "JWT storage
  browser", "secure localStorage", "React dependency audit", "npm audit",
  "Snyk React", "OWASP React", "React best practices security", "secure
  routing React", "protected route", "role-based access React", "RBAC React".
  Always use this skill alongside reactjs-web when security topics arise,
  or when the user wants to audit, harden, or review a React TypeScript app
  for vulnerabilities — even if the request seems minor like "where should
  I store my JWT token".
---

# Security Best Practices — React.js + TypeScript Web

> **Nel kit redmoon** (regole del progetto, prevalgono sul resto della skill):
> - segui anche `git-workflow` (perimetro, branch, commit);
> - in caso di conflitto valgono, in ordine: `docs/requisiti.md` del progetto,
>   il profilo di stack (`stacks/<profilo>.md`), le skill di dominio
>   (`saas-gestionale`, `custom-app`, `phaser-game`…), poi questa skill;
> - con **Firebase Auth** la sessione la gestisce l'SDK: le sezioni su JWT in cookie
>   HttpOnly e refresh token valgono solo per backend propri, non per il kit;
> - restano valide e obbligatorie: XSS, URL dinamici, segreti nel bundle, CSP,
>   rotte protette, audit delle dipendenze.

Guida alla sicurezza per applicazioni React con TypeScript, coprendo
XSS, CSRF, autenticazione, variabili d'ambiente, dipendenze e CSP.

> **Principio guida:** _"Never trust user input. Never trust the client."_
> Il frontend non è mai un confine di sicurezza — è solo UX. La vera
> sicurezza si applica sul backend, ma il frontend può ridurre la superficie
> di attacco in modo significativo.

---

## 1. XSS — Cross-Site Scripting

XSS è il rischio più comune nelle app React. React esegue l'escaping
automatico nei JSX, ma ci sono eccezioni critiche.

### ✅ React fa l'escaping automaticamente
```tsx
// SICURO — React escapa automaticamente
const userInput = "<script>alert('xss')</script>";
return <div>{userInput}</div>;  // renderizza come testo, non HTML
```

### ❌ `dangerouslySetInnerHTML` — usare con estrema cautela
```tsx
// PERICOLOSO — esegue HTML grezzo
<div dangerouslySetInnerHTML={{ __html: userContent }} />

// ✅ SOLUZIONE: sanifica sempre prima con DOMPurify
import DOMPurify from "dompurify";

const sanitized = DOMPurify.sanitize(userContent, {
  ALLOWED_TAGS: ["b", "i", "em", "strong", "a", "p", "br"],
  ALLOWED_ATTR: ["href", "target", "rel"],
  FORBID_SCRIPTS: true,
});
<div dangerouslySetInnerHTML={{ __html: sanitized }} />
```

```bash
npm install dompurify @types/dompurify
```

### ❌ URL dinamici — attenzione a `javascript:` protocol
```tsx
// PERICOLOSO
const url = "javascript:alert('xss')";
<a href={url}>Click</a>

// ✅ SOLUZIONE: valida il protocollo
function isSafeUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return ["https:", "http:", "mailto:"].includes(parsed.protocol);
  } catch {
    return false;
  }
}

<a href={isSafeUrl(url) ? url : "#"}>{label}</a>
```

### ❌ `eval()` e `new Function()`
```tsx
// MAI usare con input utente
eval(userInput);           // PERICOLOSO
new Function(userInput)(); // PERICOLOSO
```

---

## 2. Gestione token e autenticazione

### Dove NON conservare il token JWT
| Storage | Rischio | Nota |
|---|---|---|
| `localStorage` | Accessibile da JS → vulnerabile a XSS | ❌ Evitare per token sensibili |
| `sessionStorage` | Stesso problema di localStorage | ❌ Evitare |
| Variabile JS in memoria | Persa al refresh | ⚠️ Solo per sessioni brevi |
| **HttpOnly Cookie** | Non accessibile da JS → sicuro da XSS | ✅ Raccomandato |

### ✅ Pattern sicuro: HttpOnly Cookie (gestito dal backend)
```tsx
// Il backend imposta il cookie con Set-Cookie:
// Set-Cookie: token=abc123; HttpOnly; Secure; SameSite=Strict; Path=/

// Il frontend non gestisce mai il token direttamente
// Axios invia automaticamente i cookie con:
const api = axios.create({
  baseURL: process.env.VITE_API_URL,
  withCredentials: true,  // include cookie nelle richieste cross-origin
});

// Login — il backend imposta il cookie
await api.post("/auth/login", { email, password });
```

### ✅ Refresh token con rotazione
```tsx
// interceptor Axios per gestire token scaduto
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      await api.post("/auth/refresh"); // refresh cookie
      return api(original);
    }
    return Promise.reject(error);
  }
);
```

---

## 3. CSRF — Cross-Site Request Forgery

Con cookie HttpOnly è necessario proteggersi dal CSRF.

```tsx
// ✅ Aggiungi il CSRF token nelle richieste mutating (POST/PUT/DELETE)
// Il backend espone un endpoint GET /csrf-token (non in HttpOnly cookie)
const { data } = await api.get<{ csrfToken: string }>("/csrf-token");

api.defaults.headers.common["X-CSRF-Token"] = data.csrfToken;

// Oppure letto da un meta tag HTML
const csrfToken = document
  .querySelector<HTMLMetaElement>('meta[name="csrf-token"]')
  ?.content;
```

> `SameSite=Strict` sui cookie riduce drasticamente il rischio CSRF
> senza necessità di token aggiuntivi per la maggior parte dei casi.

---

## 4. Variabili d'ambiente e segreti

```tsx
// ✅ Variabili VITE_* sono pubbliche (nel bundle)
// Usarle solo per config non sensibili
const apiUrl = import.meta.env.VITE_API_URL;  // ok

// ❌ MAI mettere nelle variabili VITE_* valori come:
// - chiavi API private
// - secret JWT
// - password database
// Questi appartengono SOLO al backend (.env non versionato)
```

### `.env` e `.gitignore`
```bash
# .gitignore — OBBLIGATORIO
.env
.env.local
.env.production
.env*.local

# ✅ Committa solo il template senza valori
# .env.example
VITE_API_URL=https://api.example.com
VITE_FIREBASE_PROJECT_ID=
```

### Audit variabili esposte nel bundle
```bash
# Analizza il bundle per individuare segreti accidentali
npm run build
npx vite-bundle-visualizer
# Cerca manualmente nel dist/ per confermare
grep -r "SECRET\|PASSWORD\|PRIVATE" dist/
```

---

## 5. Content Security Policy (CSP)

La CSP è la difesa più efficace contro XSS residui.

```html
<!-- index.html — meta tag CSP (base, meglio via header HTTP) -->
<meta http-equiv="Content-Security-Policy"
  content="
    default-src 'self';
    script-src 'self';
    style-src 'self' 'unsafe-inline';
    img-src 'self' data: https:;
    connect-src 'self' https://api.myapp.com https://*.firebaseio.com;
    font-src 'self' https://fonts.gstatic.com;
    frame-ancestors 'none';
    base-uri 'self';
    form-action 'self';
  ">
```

```nginx
# ✅ Meglio via header HTTP NGINX (non bypassabile)
add_header Content-Security-Policy "default-src 'self'; script-src 'self'; ..." always;
add_header X-Frame-Options "DENY" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;
```

---

## 6. Routing sicuro — Protected Routes e RBAC

```tsx
// hooks/useAuth.ts — fonte unica di verità
interface AuthState {
  user: User | null;
  loading: boolean;
}

// components/ProtectedRoute.tsx
interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRole?: "admin" | "user";
}

export function ProtectedRoute({ children, requiredRole }: ProtectedRouteProps) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Spinner />;

  if (!user) {
    // Salva la destinazione per redirect post-login
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (requiredRole && user.role !== requiredRole) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <>{children}</>;
}

// router/index.tsx
{
  path: "admin",
  element: (
    <ProtectedRoute requiredRole="admin">
      <AdminPage />
    </ProtectedRoute>
  ),
}
```

> ⚠️ Il routing protetto lato client è **solo UX** — impedisce la
> visualizzazione, ma non l'accesso ai dati. La vera autorizzazione
> deve avvenire **sempre sul backend**.

---

## 7. Sicurezza dipendenze

```bash
# Audit dipendenze vulnerabili
npm audit
npm audit --audit-level=high   # solo HIGH e CRITICAL

# Fix automatico (patch sicure)
npm audit fix

# Fix forzato (può introdurre breaking changes — testa!)
npm audit fix --force

# Strumento avanzato
npx snyk test
npx snyk monitor   # monitoraggio continuo

# Mantieni le dipendenze aggiornate
npx npm-check-updates -u   # mostra aggiornamenti disponibili
```

### `.npmrc` — lock versioni
```ini
# Evita installazioni accidentali da versioni non bloccate
save-exact=true
engine-strict=true
```

---

## 8. TypeScript come layer di sicurezza

```tsx
// ✅ Tipi stretti per dati esterni (API response)
import { z } from "zod";

const UserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  role: z.enum(["user", "admin"]),
  displayName: z.string().max(100),
});

type User = z.infer<typeof UserSchema>;

// Valida SEMPRE i dati in arrivo dall'API
async function fetchUser(id: string): Promise<User> {
  const res = await api.get(`/users/${id}`);
  return UserSchema.parse(res.data); // lancia se i dati non corrispondono
}

// ✅ Evita `any` — usa `unknown` e narrowing
function processInput(input: unknown): string {
  if (typeof input !== "string") throw new Error("Expected string");
  return input.trim();
}

// ✅ Readonly per prevenire mutazioni accidentali
function processItems(items: readonly Item[]): void {
  // items.push(...)  // errore TypeScript ✅
}
```

---

## 9. Sanitizzazione e validazione form

```tsx
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

const commentSchema = z.object({
  content: z
    .string()
    .min(1, "Obbligatorio")
    .max(1000, "Massimo 1000 caratteri")
    .transform(s => s.trim()),  // rimuovi whitespace
  url: z
    .string()
    .url()
    .refine(
      url => ["https:", "http:"].includes(new URL(url).protocol),
      "Solo URL http/https"
    )
    .optional(),
});
```

---

## 10. Checklist sicurezza — React + TypeScript

```
✅ Nessun dangerouslySetInnerHTML senza DOMPurify
✅ Nessun URL dinamico senza validazione del protocollo
✅ Token JWT in HttpOnly Cookie (non localStorage)
✅ CSRF token per richieste mutating (o SameSite=Strict)
✅ Nessun segreto in variabili VITE_*
✅ .env* in .gitignore
✅ CSP configurata (header NGINX o meta tag)
✅ Protected routes con redirect
✅ Validazione RBAC sia client che server
✅ npm audit clean (no HIGH/CRITICAL)
✅ Zod per validare response API esterne
✅ Nessun any — usa unknown + type narrowing
✅ TypeScript strict mode abilitato (tsconfig)
✅ Dipendenze aggiornate (Dependabot o Renovate)
```

---

## Riferimenti
- OWASP Top 10: https://owasp.org/www-project-top-ten
- OWASP React Security Cheatsheet: https://cheatsheetseries.owasp.org/cheatsheets/React_Security_Cheat_Sheet.html
- DOMPurify: https://github.com/cure53/DOMPurify
- Content Security Policy: https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP
- Snyk: https://snyk.io
