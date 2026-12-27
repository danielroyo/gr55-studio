# GR-55 Studio — Roadmap

Editor Web & Desktop moderno para o **Roland GR-55 Guitar Synthesizer**.

---

## Concluído (Base Atual)
- [x] Arquitetura React + TypeScript + Vite + Tailwind CSS + Web MIDI API (`GEMINI.md` com mapa técnico e regras de reutilização de CSS/componentes)
- [x] Extração automática do `midi.xml` oficial (910 timbres PCM, 42 Amps, 9 Cabinets, 5 Mics, 20 MFX, 14 MOD, 7 Delay, 5 Reverb, 4 Chorus, Modeling E.GTR/AC/E.BASS/SYNTH, 13 Alt-Tunings, 360 nomes de Presets, 535 Assign Targets, 72 Assign Sources)
- [x] Cadeia de sinais fiel ao manual oficial (`ManualGR55PT.pdf` p. 40 e p. 92): 4 fontes (`PCM 1`, `PCM 2`, `MODELING`, `NORMAL PU`) com `BYPS | AMP | MFX`, **Structure 1 (Paralelo)** vs **Structure 2 (Série)** e ordem oficial do visor (`AMP • MOD (+NS) • MFX • DLY • REV • CHO • EQ`)
- [x] Escala real `0–127` para Level/String Level de PCM e `1–127` para Pan (`100` na UI = `100` na pedaleira)
- [x] Editores completos de `AMP` (c/ Solo Level, Mic Dis/Pos/Level), `EQ` (12 parâmetros + curva), `Delay` (3 bytes `1–3400ms`), `Reverb` (`0.1–10.0s` + High Cut), `Chorus`, `NS`, `Normal PU`, `MOD` (14 tipos dinâmicos) e `MFX` (20 tipos dinâmicos)
- [x] `Assigns 1–8` completos (535 Targets com filtro, 72 Sources, Moment/Toggle, Range Lo/Hi, Internal Pedal e Wave Pedal) com SysEx bidirecional
- [x] `Pedal / GK Control (Patch)` completo (`CTL`, `EXP SW`, `EXP OFF/ON`, `GK VOL`, `GK S1/S2`) com sub-opções de *Hold*, *Tone SW*, *Pitch Bend*, *Modulation*, *Cross Fader*, *Delay/Reverb/Chorus* e *MOD Control*
- [x] Biblioteca com dropdown `USER | LEAD | RHYTHM | OTHER | LOCAL .G5L`, scan automático dos 297 nomes `USER`, 360 Presets oficiais reais e troca automática de banco/patch ao mudar no pedal
- [x] `isDirty` real por diff de bytes (`savedRawSyx`), `WRITE` permanente, confirmação ao trocar de patch, `Init` / `Revert` real da memória, Undo/Redo por gesto, callback de **Program Change**, **Auto Sync** e `<StudioSelect>` com mouse wheel

---

## Fase 1 — Polimento UI/UX, Fix de Write/Import & Arquitetura Patch vs. System (Concluída)
*Objetivo: deixar a interface compacta/consistente, corrigir bugs de gravação/importação e organizar o que é Patch vs. System.*

- [x] **Layout compacto e responsivo (desktop padrão + ultrawide):** funcionar bem tanto em monitores principais (ex.: 1080p/1440p) quanto em ultrawide, removendo o espaçamento gigante (`justify-around` em telas largas e o espaço vertical morto no `AMP`), mantendo knobs e controles compactos e agrupados com `gap` fixo
- [x] **Remover `GUITAR MODE`:** retirar o botão/badge `GUITAR` do header e o subtítulo `GUITAR MODE` do display (troca Guitar/Bass não será implementada por enquanto)
- [x] **Refino do diagrama de Estrutura (`SignalChain`):**
  - Remover o formato "pill" (`<rect>`) das labels `MFX`, `AMP` e `BYPS`, posicionando o texto limpo um pouco acima do ponto de conexão sem sobrepor as linhas
  - Padronizar a largura dos módulos (`AMP` e `MOD` não devem esticar muito maiores que `MFX`, `DLY`, `REV`, `CHO` e `EQ` em telas largas — usar largura uniforme ligada por cabos flexíveis)
  - Remover o card/borda em volta do `BYPS Dry Path`, deixando-o como uma linha de sinal contínua limpa (no mesmo estilo da linha `MFX Direct Input →`)
- [x] **Reorganização Patch vs. System (fiel ao manual GR-55):**
  - Agrupar **Master**, **Pedal/GK (Patch)** e **Assigns 1–8** dentro da área do **Patch (`Tone / Effect`)** — tudo que pertence ao patch e é salvo via `WRITE`
  - Reservar a seção **System** exclusivamente para parâmetros globais (incluindo o `Pedal/GK Global` na Fase 3)
- [x] **Fix de refresh no `WRITE` e audition de patch importado:**
  - Ao abrir um patch importado (`.g5l`/`.syx`) conectado, enviar automaticamente o buffer para o temporário (`18 00`) do GR-55 para ouvir na hora
  - Após `WRITE` na memória permanente (`20/21/22`), disparar a seleção do slot gravado (`01 00 00 00` após ~180ms) para atualizar o visor e o som da pedaleira imediatamente
- [x] **Fluxo de Import aprimorado (`.g5l` / `.syx`):** acesso rápido para importar direto na aba `LOCAL .G5L` da sidebar (além do `Patch Manager`), feedback claro de audition e gravação em slots `USER` com menos cliques
- [x] **Menu de contexto (botão direito) + atalhos de teclado:** copiar/colar patch inteiro na biblioteca (`Ctrl+C` / `Ctrl+V`), `Ctrl+S` para abrir `WRITE` e setas `↑/↓` para navegar patches

---

## Fase 2 — Fontes de Som Completas & `Master` BPM/Sync (Concluída)
*Objetivo: cobrir 100% dos parâmetros de síntese e timbragem do patch.*

- [x] **`PCM 1 & 2` completos:** *Filter Type* (`OFF/LPF/BPF/HPF/PKG/LPF2/LPF3/TONE`), envelopes *TVF/TVA* (ADSR completos), *Pitch Env*, *Velocity/Nuance* e **LFO 1 / LFO 2** sincronizados ao BPM (`PcmSynthPanel.tsx`, `LSB 30/31`)
- [x] **`Modeling` completo:** parâmetros específicos de cada instrumento (seletor de 5/3 posições na Strat/LP, *Body/Resonance/Buzz* no violão/Sitar/Banjo/Reso, *E.Bass* e *COSM Synths*: Analog GR, Wave Synth, Filter Bass, Crystal, Organ, Brass) + SysEx real de `12-String` (`10:1D..2A`, `ModelingInstrumentPanel.tsx`)
- [x] **`Master` completo + Sync por BPM:** *V-LINK* (`02:26..2B`), *Patch Tempo* real (`20–250 BPM`, 2 bytes em `02:3C..3D`) e alternância `ms` ↔ figura musical em Delay (`06:07..09`) e LFO 1/2

---

## Fase 3 — `System` Bidirecional Completo (Concluída)
*Objetivo: ler e editar todas as configurações globais do GR-55.*

- [x] **Leitura real de `System` híbrida** (blocos core `02 00 00`, `02 00 02..03` ao conectar + lazy async dos 10 `GK Sets` ao abrir a aba)
- [x] **`Pedal/GK Global` dentro de `System`:** opção `PATCH SETTING` vs override global de `CTL`, `EXP OFF/ON`, `EXP SW`, `GK VOL` e `GK S1/S2` + badges `SYSTEM:` no `Pedal/GK (Patch)` e `Master`
- [x] **Guitar-to-MIDI Out:** *Guitar→MIDI Sw*, *Poly/Mono Mode*, *Chromatic*, *Bend Range*, *Data Thin*, *String Channel* e *CC#* transmitidos por CTL/EXP/GK
- [x] **USB Audio & Audio Player:** *USB In/Out Level*, *Direct Monitor* e *Audio Player Level* (backing tracks MP3/WAV do pen drive)
- [x] **Os 10 bancos `GK Set`:** nome, *PU Type*, *Scale*, *Distance*, *Sensitivity*, *Velocity*, *Nuance* e *Down Tune*

---

## Fase 4 — Librarian & Produtividade de Estúdio (Concluída)
*Objetivo: ferramentas de gerenciamento e fluxo rápido para estúdio e palco.*

- [x] **Backup completo dos 297 User Patches (`.g5l`):** leitura em lote (ou faixa personalizada) direto no `Patch Manager` para um único arquivo `.g5l` e restauração seletiva por checkboxes
- [x] **Diff visual antes de `WRITE` & Comparação A/B:** resumo de alterações por bloco/parâmetro em relação ao patch salvo (`savedRawSyx`) + botão `A/B` no header para alternar em tempo real entre a versão salva e a editada
- [x] **Presets salvos por bloco (`User Block Presets`) & Copiar/Colar bloco:** controles compactos inline ao lado do título do módulo (compartilhando presets entre `PCM 1` e `PCM 2`)

---

## Fase 5 — Organização de Palco & Backup System (Concluída)
*Objetivo: metadados locais de repertório e backup completo das configurações globais.*

- [x] **Backup & Restore de `System` (`.syx`):** exportar/importar todos os blocos globais `02 00` (Setup, Audio, MIDI, Pedal/GK Global e os 10 `GK Sets`) compatível com o formato `system.syx` (1.186B)
- [x] **Patch Notes:** anotações inline por patch na tabela do `Patch Manager`, salvas localmente
- [x] **Favoritos (`★`) + Filtros avançados:** marcar favoritos em `User`, `My Library` e `Community`, busca com `-palavra`, chips incluir/excluir (`≠`) e ordenação por coluna
- [x] **Importação `.mid` (SMF), Seletor de Porta MIDI (USB / Wireless) e Modal `About / Help`**

---

## Fase 6 — Quick Wins de UX, `Settings`, Workspace & Produtividade Imediata (Concluída)
*Objetivo: entregas rápidas de alto impacto prático reaproveitando engines já prontas no código.*

- [x] **Polimento do `HeaderBar`, `AboutModal` & `BottomBar`:** display do patch mais compacto (`250–270px`), controle unificado `[↻ SYNC | AUTO]`, botões `Settings` e `? Help` no topo, links atualizados no `AboutModal` (GitHub + créditos SourceForge de `GR-55FloorBoard`, `gumtown`, `GT-8 FxFloorBoard` e `Uco Mesdag`), remoção do VU estático no rodapé e proteção `beforeunload` ao sair com alterações não salvas
- [x] **Modal de `Settings` & Workspace:** modo de clique na sidebar (*Double / Single*), modo padrão de módulo (*Inline / Expanded Modal*), Auto-Sync default + intervalo (`3s / 5s / 10s`), `Verify Flash after Write` padrão, **Export / Import Workspace** (`.json` *Merge/Replace*), limpeza de cache local e toggle `Enable MIDI Monitor (Advanced)`
- [x] **MIDI Monitor / Debug Drawer:** histórico ao vivo de mensagens `TX/RX/INFO` SysEx (ring buffer 200 entradas, filtros, pausa, busca e botão copiar) clicando na barra de status do rodapé quando habilitado nas `Settings`
- [x] **Modal Expandido nos módulos do Editor:** botão `Maximize / Minimize` no cabeçalho do `ParameterEditor` (e abertura direta em modal se configurado nas `Settings`)
- [x] **Importar bloco direto de qualquer patch (*Cherry-Pick*):** submenu lateral `Import Block ▸` no menu de contexto (`Sidebar`, `Patch Manager` e `Community`) para puxar qualquer um dos 10 blocos (incl. `PCM 1 → 2` e `PCM 2 → 1`) direto para o patch atual

---

## Fase 7 — Layout Responsivo & Adaptação de Telas
*Objetivo: manter a interface confortável e sem quebras desde notebooks compactos (1280×720 / 1366×768) e tablets até monitores ultrawide.*

- [ ] **Escala da interface (`Normal` / `Large`):** opção nas `Settings` para aumentar textos e controles em telas distantes (uso com a guitarra no colo)
- [ ] **Sidebar retrátil / fixável (`Pin / Collapse`):** botão para esconder ou fixar a `Patch Library` lateral (e modo drawer sobreposto em telas estreitas), liberando largura útil para o `Patch Editor` e o `Patch Manager`
- [ ] **Cadeia de Sinais (`SignalChain`) recolhível (`Fold`) / compacta:** botão no card de estrutura para recolher o diagrama para uma barra resumida de 1 linha (ou ocultar totalmente), liberando altura vertical para os editores de parâmetros em notebooks
- [ ] **Seletor de abas adaptativo (dropdown compacto):** em janelas estreitas, colapsar os grupos de abas (`Edit / Master / Pedal / GK / Assigns`, `Setup & Audio / Pedal / MIDI / GK Sets`, `User / Library / Presets` e `My Library / Community`) em um botão único mostrando a aba ativa com seta para baixo (`▾`) estilo dropdown
- [ ] **Cabeçalho e barra de ações com overflow inteligente:** em telas menores, compactar botões secundários (`Init`, `Revert`, `Undo/Redo`, `A|B`, `Export/Backup`) para ícone + tooltip ou menu `⋯`, evitando quebra do topo em múltiplas linhas
- [ ] **Tabelas responsivas no `Patch Manager`:** priorizar colunas essenciais (`Slot`, `Name`, `Actions`) em larguras reduzidas, ocultando ou condensando colunas secundárias (`FX`, `Notes`, `AMP · MOD · MFX`) para evitar scroll horizontal excessivo
- [ ] **Empilhamento fluido de editores e gráficos (EQ / AMP):** reorganizar painéis lado a lado (knobs + gráfico) em pilha vertical automaticamente abaixo do breakpoint, preservando legibilidade dos knobs e curvas
- [ ] **Modo compacto / suporte a toque (tablets):** ajustes de área de toque em sliders/knobs e opção de visualização limpa para uso em estante/palco

---

## Fase 8 — Visualizadores Interativos (PCM / Guitarra) & Bank Organizer
*Objetivo: tornar parâmetros de síntese mais intuitivos para guitarristas e agilizar a organização de bancos.*

- [ ] **Visualização das 6 cordas (`E A D G B e`):**
  - No **`Alt Tuning` / `12-String`**: exibir a afinação resultante corda por corda em tempo real (`D A D G A D`, `-2`, `+12`, etc.)
  - No **`String Level` (PCM / Modeling)** e **`GK Sensitivity` (`GK Sets`)**: 6 barras/faders verticais lado a lado para balanceamento visual rápido entre as cordas
- [ ] **Gráfico de Envelope ADSR ao vivo no PCM (`TVF` / `TVA` / `Pitch Env`):** curva interativa *Attack → Decay → Sustain → Release* atualizada em tempo real ao girar os knobs
- [ ] **Curva de Filtro (`TVF`) no PCM:** visualização gráfica do filtro (`LPF / BPF / HPF / PKG`) reagindo dinamicamente ao *Cutoff* e ao pico de *Resonance*
- [ ] **Forma de onda do `LFO 1 / LFO 2`:** desenho da onda selecionada (`SIN`, `TRI`, `SAW`, `SQR`, `RND`, etc.) com indicação visual da velocidade / figura musical ligada ao BPM
- [ ] **Browser inteligente de 910 Timbres PCM:** seletor com categorias musicais (*Piano, Organ, Strings, Brass, Lead, Pad, Bass, Drums/FX*), favoritos (`★`) de timbres PCM e preview rápido navegando por setas `↑/↓` direto na pedaleira
- [ ] **Reordenar Bancos `USER` com Drag & Drop (*Bank Organizer*):** arrastar patches para trocar slots (`U01-1`..`U99-3`) ou abrir espaços entre músicas e aplicar todas as mudanças em lote no GR-55

---

## Fase 9 — App Desktop Nativo (Tauri) & Recursos Avançados
*Objetivo: empacotamento leve para distribuição sem navegador e recursos dependentes de janela/áudio nativos.*

- [ ] Empacotar a mesma interface como `.exe`/`.dmg` leve (~10–15 MB) com **Tauri** e acesso direto à pasta local de `.g5l` / backups
- [ ] **Janelas separadas (*Pop-out* sem barras):** abrir módulos do editor em janelas nativas *frameless* / *always-on-top*
- [ ] **VU Meter de áudio real (opcional):** leitura da entrada USB da GR-55 via Web Audio API na `BottomBar`

---

## Ideias Futuras
- [ ] **`EZ Edit` (ajuste macro rápido):** controles rápidos estilo `menuPage_EZ_Edit.cpp` (*Character*, *Ambience* geral de DLY/REV/CHO e *Tone Balance* entre PCM 1, PCM 2, Modeling e Normal PU)
