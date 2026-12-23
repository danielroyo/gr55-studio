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

## Fase 4 — Librarian & Produtividade de Estúdio
*Objetivo: ferramentas de gerenciamento e fluxo rápido para estúdio e palco.*

- [ ] **Backup completo dos 297 User Patches (`.g5l`):** leitura em lote do GR-55 para um único arquivo `.g5l` e restauração seletiva
- [ ] **Diff visual antes de `WRITE` & Comparação A/B:** mostrar o que mudou em relação ao patch salvo (`savedRawSyx`) e alternar rapidamente entre a versão salva e a editada
- [ ] **Presets salvos por bloco (`User Block Presets`) & Copiar/Colar bloco:** salvar e reaplicar configs individuais (ex.: seu *Chorus*, *AMP*, *EQ* ou *PCM 1* favorito) em qualquer patch
- [ ] **Patch Notes:** anotações por patch (música, afinação, função do CTL ao vivo), salvas localmente e incluídas no backup
- [ ] **Favoritos e Setlists:** marcar patches favoritos e montar listas por música/show com busca instantânea

---

## Fase 5 — App Desktop Nativo (Tauri)
*Objetivo: empacotamento leve para distribuição sem navegador.*

- [ ] Empacotar a mesma interface como `.exe`/`.dmg` leve (~10–15 MB) com **Tauri** e acesso direto à pasta local de `.g5l` / backups

---

## Ideias Futuras
- [ ] **`EZ Edit` (ajuste macro rápido):** controles rápidos estilo `menuPage_EZ_Edit.cpp` (*Character*, *Ambience* geral de DLY/REV/CHO e *Tone Balance* entre PCM 1, PCM 2, Modeling e Normal PU)
