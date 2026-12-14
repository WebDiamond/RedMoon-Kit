---
name: reactjs-web
description: >
  Use this skill whenever the user wants to build, structure, or improve a
  web application or web page using React.js. Triggers include any mention of:
  "React", "ReactJS", "React app", "React component", "React page", "Vite +
  React", "Create React App", "CRA", "JSX", "TSX", "useState", "useEffect",
  "useContext", "useReducer", "useMemo", "useCallback", "React Router",
  "React hooks", "Context API", "React Query", "Zustand", "Redux", "Tailwind
  CSS with React", "component library", "SPA", "single page application".
  Also triggers for: structuring a React project, code splitting, lazy loading,
  performance optimization, form handling with React Hook Form, data fetching
  patterns, custom hooks, and deploying React apps (Vercel, Netlify, GitHub
  Pages). Always use this skill for React web development — even if the user
  just says "build me a page" or "create a dashboard" in a web context, default
  to this skill to ensure best-practice architecture and modern patterns.
---

# React.js Web Development Skill

> **Nel kit redmoon** (regole del progetto, prevalgono sul resto della skill):
> - segui anche `git-workflow` (perimetro, branch, commit);
> - in caso di conflitto valgono, in ordine: `docs/requisiti.md` del progetto,
>   il profilo di stack (`stacks/<profilo>.md`), le skill di dominio
>   (`saas-gestionale`, `custom-app`, `phaser-game`…), poi questa skill;
> - stack fisso: **Vite + React + TypeScript** (niente Create React App); test con
>   **Vitest + Testing Library**; il deploy su Firebase Hosting lo fa la fase di rilascio
>   (ignora le sezioni su Vercel, Netlify e GitHub Pages);
> - l'app si avvia anche senza configurazione e imposta `window.__APP_READY__ = true`
>   dopo il primo render (lo controlla il revisore nel browser).

Guida completa per costruire applicazioni web moderne con **React 18+**,
coprendo architettura, state management, routing, data fetching, performance
e deploy.

---

## 1. Scaffolding del progetto

### Vite (raccomandato — veloce, moderno)
```bash
npm create vite@latest my-app -- --template react-ts
cd my-app && npm install && npm run dev
```

### Create React App (legacy, ancora diffuso)
```bash
npx create-react-app my-app --template typescript
cd my-app && npm start
```

### Struttura directory consigliata
```
src/
├── assets/               # Immagini, font, icone statiche
├── components/           # Componenti riusabili (Button, Modal, Card…)
│   └── ui/               # Componenti UI primitivi (shadcn, radix…)
├── features/             # Moduli per dominio (auth/, dashboard/, posts/…)
│   └── auth/
│       ├── components/   # Componenti specifici del feature
│       ├── hooks/        # Hook specifici del feature
│       └── api.ts        # Chiamate API del feature
├── hooks/                # Custom hooks globali
├── lib/                  # Istanze client (axios, firebase, queryClient…)
├── pages/                # Pagine (una per route)
├── router/               # Config React Router
├── store/                # State management globale (Zustand, Redux)
├── types/                # TypeScript types/interfaces globali
└── utils/                # Funzioni di utilità pure
```

---

## 2. Componenti e Pattern principali

### Functional Component con TypeScript
```tsx
// components/UserCard.tsx
interface UserCardProps {
  name: string;
  email: string;
  avatarUrl?: string;
  onSelect: (email: string) => void;
}

export function UserCard({ name, email, avatarUrl, onSelect }: UserCardProps) {
  return (
    <div className="card" onClick={() => onSelect(email)}>
      {avatarUrl && <img src={avatarUrl} alt={name} />}
      <h3>{name}</h3>
      <p>{email}</p>
    </div>
  );
}
```

### Children e composizione
```tsx
interface CardProps {
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function Card({ title, children, footer }: CardProps) {
  return (
    <div className="card">
      <div className="card-header"><h2>{title}</h2></div>
      <div className="card-body">{children}</div>
      {footer && <div className="card-footer">{footer}</div>}
    </div>
  );
}
```

### forwardRef (per librerie UI)
```tsx
const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input ref={ref} className={`input ${className}`} {...props} />
  )
);
Input.displayName = "Input";
```

---

## 3. React Hooks

### useState & useEffect
```tsx
const [data, setData] = useState<Post[]>([]);
const [loading, setLoading] = useState(false);
const [error, setError] = useState<string | null>(null);

useEffect(() => {
  let cancelled = false;
  setLoading(true);
  fetchPosts()
    .then(res => { if (!cancelled) setData(res); })
    .catch(err => { if (!cancelled) setError(err.message); })
    .finally(() => { if (!cancelled) setLoading(false); });
  return () => { cancelled = true; }; // cleanup per evitare memory leak
}, []);
```

### useReducer (state complesso)
```tsx
type State = { count: number; step: number };
type Action = { type: "increment" } | { type: "decrement" } | { type: "setStep"; payload: number };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "increment": return { ...state, count: state.count + state.step };
    case "decrement": return { ...state, count: state.count - state.step };
    case "setStep":   return { ...state, step: action.payload };
  }
}

const [state, dispatch] = useReducer(reducer, { count: 0, step: 1 });
```

### Context API (stato globale leggero)
```tsx
// context/ThemeContext.tsx
interface ThemeContextValue {
  theme: "light" | "dark";
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const toggleTheme = () => setTheme(t => t === "light" ? "dark" : "light");
  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
```

### Custom Hooks
```tsx
// hooks/useDebounce.ts
export function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

// hooks/useLocalStorage.ts
export function useLocalStorage<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try { return JSON.parse(localStorage.getItem(key) ?? "null") ?? initial; }
    catch { return initial; }
  });
  const set = (v: T) => { setValue(v); localStorage.setItem(key, JSON.stringify(v)); };
  return [value, set] as const;
}
```

---

## 4. React Router v6

```bash
npm install react-router-dom
```

```tsx
// router/index.tsx
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { RootLayout } from "../layouts/RootLayout";
import { HomePage } from "../pages/HomePage";
import { PostPage } from "../pages/PostPage";
import { NotFoundPage } from "../pages/NotFoundPage";

const router = createBrowserRouter([
  {
    path: "/",
    element: <RootLayout />,
    errorElement: <NotFoundPage />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "posts/:id", element: <PostPage /> },
      {
        path: "admin",
        element: <AdminLayout />,
        children: [
          { path: "users", element: <UsersPage /> },
        ],
      },
    ],
  },
]);

// main.tsx
<RouterProvider router={router} />
```

```tsx
// Navigazione e route params
import { useNavigate, useParams, Link, NavLink } from "react-router-dom";

const { id } = useParams<{ id: string }>();
const navigate = useNavigate();
navigate("/posts/123", { replace: true });
navigate(-1); // back

// Protected route
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  return user ? <>{children}</> : <Navigate to="/login" replace />;
}
```

---

## 5. Data Fetching con TanStack Query (React Query)

```bash
npm install @tanstack/react-query
```

```tsx
// lib/queryClient.ts
import { QueryClient } from "@tanstack/react-query";
export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 1000 * 60 * 5 } }, // 5 min
});

// main.tsx
<QueryClientProvider client={queryClient}>
  <App />
</QueryClientProvider>

// features/posts/hooks.ts
export function usePosts() {
  return useQuery({
    queryKey: ["posts"],
    queryFn: () => fetch("/api/posts").then(r => r.json()),
  });
}

export function useCreatePost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: NewPost) =>
      fetch("/api/posts", { method: "POST", body: JSON.stringify(data) }).then(r => r.json()),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["posts"] }),
  });
}
```

---

## 6. State Management con Zustand

```bash
npm install zustand
```

```ts
// store/useAuthStore.ts
import { create } from "zustand";
import { persist } from "zustand/middleware";

interface AuthState {
  user: User | null;
  token: string | null;
  login: (user: User, token: string) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      login: (user, token) => set({ user, token }),
      logout: () => set({ user: null, token: null }),
    }),
    { name: "auth-storage" }
  )
);
```

---

## 7. Form con React Hook Form + Zod

```bash
npm install react-hook-form zod @hookform/resolvers
```

```tsx
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

const loginSchema = z.object({
  email: z.string().email("Email non valida"),
  password: z.string().min(8, "Almeno 8 caratteri"),
});

type LoginForm = z.infer<typeof loginSchema>;

export function LoginForm() {
  const { register, handleSubmit, formState: { errors, isSubmitting } } =
    useForm<LoginForm>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (data: LoginForm) => {
    await loginUser(data); // chiamata API
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <input {...register("email")} placeholder="Email" />
      {errors.email && <span>{errors.email.message}</span>}
      <input {...register("password")} type="password" />
      {errors.password && <span>{errors.password.message}</span>}
      <button type="submit" disabled={isSubmitting}>Login</button>
    </form>
  );
}
```

---

## 8. Performance Optimization

```tsx
// Memoizzazione componente
const HeavyList = React.memo(({ items }: { items: Item[] }) => (
  <ul>{items.map(i => <li key={i.id}>{i.name}</li>)}</ul>
));

// Memoizzazione valori/funzioni
const sorted = useMemo(() => [...items].sort((a, b) => a.name.localeCompare(b.name)), [items]);
const handleClick = useCallback((id: string) => dispatch({ type: "select", id }), [dispatch]);

// Code splitting / lazy loading
const AdminPage = React.lazy(() => import("./pages/AdminPage"));
<Suspense fallback={<Spinner />}>
  <AdminPage />
</Suspense>

// Virtualizzazione liste lunghe
import { FixedSizeList } from "react-window";
<FixedSizeList height={400} itemCount={1000} itemSize={50} width="100%">
  {({ index, style }) => <div style={style}>{items[index].name}</div>}
</FixedSizeList>
```

---

## 9. Styling — opzioni principali

### Tailwind CSS (raccomandato)
```bash
npm install -D tailwindcss postcss autoprefixer && npx tailwindcss init -p
```
```tsx
<button className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition">
  Clicca
</button>
```

### CSS Modules
```tsx
import styles from "./Button.module.css";
<button className={styles.primary}>Clicca</button>
```

### shadcn/ui (componenti Radix + Tailwind)
```bash
npx shadcn-ui@latest init
npx shadcn-ui@latest add button input card dialog
```

---

## 10. Deploy

| Piattaforma | Comando | Note |
|---|---|---|
| **Vercel** | `npx vercel` | Zero-config, ottimo per Vite/CRA |
| **Netlify** | `netlify deploy --prod` | `dist/` come publish dir |
| **GitHub Pages** | `npm run build && gh-pages -d dist` | Richiede `homepage` in package.json |
| **Docker** | `docker build -t my-app .` | Multi-stage build consigliato |

### Vite — `vite.config.ts` base
```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  server: { proxy: { "/api": "http://localhost:3000" } },
});
```

---

## 11. Troubleshooting comune

| Problema | Soluzione |
|---|---|
| Infinite loop in `useEffect` | Controlla le dipendenze, usa `useCallback` per le funzioni |
| Stale closure | Usa il functional updater: `setCount(c => c + 1)` |
| Re-render eccessivi | `React.memo`, `useMemo`, `useCallback`, profiler DevTools |
| "Cannot read property of undefined" | Optional chaining `data?.user?.name` o loading guard |
| CORS in sviluppo | Usa il proxy di Vite (`server.proxy`) |

---

## Riferimenti
- React docs: https://react.dev
- TanStack Query: https://tanstack.com/query
- Zustand: https://zustand-demo.pmnd.rs
- React Router: https://reactrouter.com
- Zod: https://zod.dev
- shadcn/ui: https://ui.shadcn.com
