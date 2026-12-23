# GR-55 Studio

Editor em tempo real para o **Roland GR-55** (**GR55** / **GR 55**) **Guitar Synthesizer**, executado diretamente no navegador via USB-MIDI (Web MIDI API).

Edite timbres, cadeia de sinais, pedais, Assigns e configurações globais (`System` + 10 bancos `GK Set`) com resposta imediata na pedaleira — sem precisar navegar por dezenas de submenus no visor do GR-55.

> **Status:** Base + Fases 1, 2 e 3 concluídas. Consulte o [ROADMAP.md](./ROADMAP.md) para ver o que vem a seguir.

---

## Principais Recursos

### Edição em Tempo Real via USB-MIDI
- Conexão direta pelo navegador (Google Chrome ou Microsoft Edge) com leitura automática do patch ativo e sincronização bidirecional.
- Reconhece trocas de patch feitas fisicamente nos pedais do GR-55 e atualiza a tela na hora.
- **Auto Sync** opcional para manter o editor sincronizado silenciosamente.
- **WRITE permanente** em qualquer slot `USER` (`U01-1` a `U99-3`) gravando direto na memória Flash da pedaleira.
- **Audition imediato** ao abrir arquivos `.g5l` ou `.syx`: ouça o patch na hora antes de decidir gravar.

### Cadeia de Sinais Interativa
- Visualize e controle as 4 fontes (**PCM 1**, **PCM 2**, **MODELING** e **NORMAL PU**) com roteamento independente para `BYPS`, `AMP` ou `MFX`.
- Alterne com um clique entre **Structure 1 (Paralelo)** e **Structure 2 (Série)** seguindo a ordem oficial do visor do GR-55.

### Fontes de Som Completas
- **PCM 1 & PCM 2:** todos os 910 timbres oficiais, edição de `Tone`, `Pitch`, `Filter / TVF`, `TVA` e `LFO 1 & 2` com **sync pelo BPM** do patch.
- **Modeling:** controles específicos para cada instrumento (`E.Guitar`, `Acoustic`, `E.Bass` e `COSM Synths`), `Model NS`, `Pitch` e **`12-String`**.
- **Normal PU:** liga/desliga e nível dos captadores magnéticos.

### Amplificadores & Efeitos
- **AMP:** 42 modelos de amplificador, `Solo / Solo Level`, `Cabinet`, `Mic Type/Distance/Position/Level` e `Bright` automático apenas nos modelos compatíveis.
- **MOD** (14 tipos dinâmicos + `Noise Suppressor`) e **MFX** (20 tipos dinâmicos).
- **Delay** (`1–3400 ms` ou figura musical por BPM), **Reverb**, **Chorus** e **Master EQ** com curva gráfica.

### Master, Pedais & Assigns
- **Master:** `Patch Level (0–200)`, `Patch Tempo (20–250 BPM)`, `Guitar Out`, `GK Set Select`, `Alternate Tuning` (13 afinações + User Shift) e `V-LINK`.
- **Pedal / GK Control (Patch):** configuração completa de `CTL`, `EXP SW`, `EXP OFF/ON`, `GK VOL`, `GK S1` e `GK S2`, com aviso automático quando algum controlador está sobrescrito pelo `System`.
- **Assigns 1–8:** todos os 535 Targets e 72 Sources, `Moment/Toggle`, `Range Lo/Hi`, `Internal Pedal` e `Wave Pedal`.

### System Global & 10 Bancos GK Set
- **Setup & Audio:** `Output Select`, `Guitar Out Source`, `Master Tune`, `Tuner Mute`, `USB In/Out Level`, `Audio Player Level` e `Direct Monitor`.
- **Pedal / GK Global:** `Assign Hold` e escolha individual entre `PATCH SETTING` ou override global para todos os pedais e controles GK.
- **MIDI / Guitar-to-MIDI:** `Patch Ch`, `PC RX/TX`, `V-LINK TX Ch`, `RX PC Map`, modo `MONO/POLY`, `Chromatic`, `Data Thin`, `String Channel`, `EXP Bend Range` e `CC#` transmitidos por `CTL/EXP/GK`.
- **GK Sets (1–10):** gerenciamento dos 10 bancos (nome de 8 caracteres, `PU Type`, `Scale` com atalhos `ST`/`LP`, fase/direção/S1-S2, ganho, `Piezo Low/High`, sensibilidade e distância por corda, `Velocity`, `Nuance` e `Down Tune`).

### Biblioteca de Patches
- Navegue pelos bancos **USER** (297 slots com leitura automática dos nomes reais), **LEAD** (120), **RHYTHM** (120), **OTHER** (120) e **LOCAL .G5L**.
- Importe e exporte patches `.g5l` e `.syx` diretamente pela barra lateral ou pelo `Patch Manager`.

---

## Como Usar

### Requisitos
- **Navegador:** Google Chrome ou Microsoft Edge (com suporte à Web MIDI API).
- **Pedaleira:** Roland GR-55 conectada via USB com o driver oficial da Roland instalado.
- **Node.js:** v18 ou superior.

### Executar Localmente

```bash
npm install
npm run dev
```

Depois abra `http://localhost:5173` no navegador e clique em **Connect**.

> **Windows:** você também pode dar dois cliques em `Iniciar-GR55-Studio.bat` para iniciar o servidor e abrir o editor automaticamente.

### Build de Produção

```bash
npm run build
npm run preview
```

---

## Atalhos Úteis

| Atalho | Ação |
| :--- | :--- |
| `Ctrl + S` | Abrir janela **WRITE** para salvar o patch na memória |
| `Ctrl + Z` / `Ctrl + Y` | Desfazer / Refazer alteração |
| `Ctrl + C` / `Ctrl + V` | Copiar / Colar patch na biblioteca |
| `↑` / `↓` | Navegar entre patches da lista |
| **Scroll do mouse** | Alterar opções em menus suspensos (`<select>`) |
| **Botão direito** | Menu rápido de ações na biblioteca de patches |

---

## Créditos e Aviso Legal

- Mapeamento MIDI/SysEx e especificações baseados no projeto **GR-55 FloorBoard** de **Colin Willcocks (`gumtown`)** e no manual oficial da Roland GR-55.
- *Roland*, *GR-55* e *GK-3* são marcas registradas da Roland Corporation. Este projeto é independente e sem afiliação oficial com a Roland.
