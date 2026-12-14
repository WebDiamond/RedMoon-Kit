# Profili di stack

Ogni progetto sceglie **un** profilo con `/nuovo-progetto`. Il profilo dice
struttura delle cartelle, perimetri, skill di partenza, Story di fondazione,
variabili d'ambiente, anteprima, controlli e rilascio. `CLAUDE.md` lo importa
con `@stacks/<profilo>.md`.

| Profilo | Tipo | Tecnologie | Agente AI nell'app |
|---|---|---|---|
| `web-firebase` | Applicazione web | React + Vite, backend Firebase | — |
| `web-firebase-agente` | Applicazione web | React + Vite, backend Firebase | sì |
| `web-supabase` | Applicazione web | React + Vite, backend Express con Supabase | — |
| `web-supabase-agente` | Applicazione web | React + Vite, backend Express con Supabase | sì |
| `mobile-firebase` | Applicazione mobile | Expo, backend Firebase | — |
| `mobile-firebase-agente` | Applicazione mobile | Expo, backend Firebase | sì |
| `mobile-supabase` | Applicazione mobile | Expo, backend Express con Supabase | — |
| `mobile-supabase-agente` | Applicazione mobile | Expo, backend Express con Supabase | sì |
| `webmobile-firebase` | Web + mobile | React + Vite e Expo, backend Firebase | — |
| `webmobile-firebase-agente` | Web + mobile | React + Vite e Expo, backend Firebase | sì |
| `webmobile-supabase` | Web + mobile | React + Vite e Expo, backend Express con Supabase | — |
| `webmobile-supabase-agente` | Web + mobile | React + Vite e Expo, backend Express con Supabase | sì |
| `gioco-firebase-steam` | Gioco 2D | Phaser 4 + Vite, asset da Blender, backend Firebase, versione Steam con Electron (Windows) | — |

"Agente AI nell'app" significa un modulo del backend che usa l'API di Claude
per svolgere un compito del dominio (raccogliere e confrontare documenti,
classificare, estrarre dati, proporre azioni), a orario o su richiesta. Vedi
la skill `app-agent`. È diverso dai subagenti di Claude Code, che servono a
costruire il progetto.

Il profilo `gioco-firebase-steam` è scritto a mano (non generato): un gioco
che si gioca nel browser e su Steam, con gli asset creati in Blender dal
subagente `artista-2d`.

Si può cambiare profilo più avanti (per esempio aggiungere l'app mobile o
l'agente): si aggiorna la riga in `CLAUDE.md` e si pianificano le Story di
fondazione mancanti con `/aggiorna-requisiti`.
