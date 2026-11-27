# Voice Brain — Implementação local · em validação

**Função:** captura de pensamentos por áudio no WhatsApp, transcrição **local** e acervo cronológico privado.

| Item | Implementação | Testes simulados | Validação real |
|---|---|---|---|
| Fila persistente, deduplicação, recuperação, proteção de disco e RAM | ✅ | ✅ | — |
| Transcrição local (whisper.cpp base multilíngue, segmentação por silêncio, binários com hash fixado) | ✅ | ✅ | ◐ benchmark offline com áudio sintético em pt-BR |
| Barreiras de privacidade (rota, filtro de eco e citação, veto pré-modelo) | ✅ | ✅ | ✅ veto confirmado pelo executor real de hooks |
| Rota no WhatsApp | ✅ desligada | ✅ | — teste com áudio neutro pendente |

**Comandos:** `/gravar`, `/finalizar`, `/pensamentos`, `/transcrever`, `/vozstatus`.
**Vai ao modelo externo:** nada.
**Limites conhecidos:**
- Termos técnicos têm transcrição menos precisa.
- RAM limitada: um áudio por vez, com piso de memória.
- Áudios originais preservados até revisão; nenhuma exclusão automática.
