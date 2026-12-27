# GEMINI.md — Mapa Técnico & Regras (`GR-55 Studio`)

## 1. Regras Obrigatórias de Workflow
1. **Discussão sem edição:** durante discussão/investigação, **NUNCA** edite arquivos ou rode mudanças; aguarde o "ok" explícito.
2. **Aprovação prévia:** ajustes pontuais já pedidos execute direto; para features, refatorações ou novas telas, apresente plano curto (arquivos + mudanças) e aguarde o "ok".
3. **Economia de tokens & terminal:** respostas diretas em português (labels da UI em inglês técnico do visor GR-55); leitura cirúrgica; comandos/logs filtrados.
4. **Trava de loop:** se um erro de execução/build repetir 2x seguidas, pare, explique a causa provável em até 3 linhas e peça orientação.
5. **Documentação viva:** ao concluir features ou mudar módulos/offsets SysEx, atualize `GEMINI.md` e `ROADMAP.md`.
6. **Reutilização estrita de CSS & componentes:** **NÃO** crie classes CSS novas em `src/index.css`; use utilitários Tailwind e reutilize `RotaryKnob`, `StudioSelect`, ícone `Power` e padrões de card existentes.
7. **Princípios SOLID (projeto inteiro):** responsabilidade única por módulo/componente (SRP), extensibilidade orientada a dados/tabelas (OCP), interfaces/props segregadas sem passar objetos monolíticos (ISP) e inversão de dependência — componentes de UI não importam `gr55Midi` diretamente, recebendo estado e callbacks via hooks/props (DIP).
8. **Zero layout shift em botões & confirmações em modal:** botões que mudam rótulo (`SYNC`/`SYNCING`, `Copy`/`Copied`, `Pause`/`Resume`) devem ter largura fixa; confirmações para destruição em lote ou ações que apagam muitas informações de uma vez (ex.: `Clear Cache`, `Delete All`, exclusões múltiplas) **NUNCA** expandem/substituem botões inline — sempre abrir um pequeno `ConfirmModal`.

## 2. Stack & Mapa de Módulos
- **Stack:** React + TypeScript + Vite + Tailwind CSS + Web MIDI API (`http://localhost:5173`).
- `src/core/sysex.ts` — Header Roland GR-55 (`F0 41 10 00 00 53`), DT1/RQ1, checksum, encoders (`encodeNibblePair`, `encodeNibble3`, `encode7BitPair`, `ui100ToMidi127`, `uiPanToMidi127`, `encodeDelayTime3`), `buildSystem2Dt1Message` (`02 00`), `buildSystemBlockRq1`, parsers (`parseIncomingDt1`, `parseCurrentPatchReply`, `parseIncomingNameReply`).
- `src/core/systemModel.ts` — Modelo puro `GR55SystemState` (`02 00 00`, `02 00 02..03`, `02 00 04..0D`), enums/tabelas globais, `applySystemFrame`, parsers segregados (`parseSetupState`, `parseMidiState`, `parseGkSet`, `getSystemOverrideInfo`).
- `src/core/patchDiff.ts` — Diff byte-a-byte e resumo legível (`diffPatchBuffers`) entre `savedRawSyx` e `activePatch.rawSyx`.
- `src/core/patchMetadata.ts` — Descrições locais por patch (`localStorage`, cache `v2`) e extração leve de DNA visual (`extractPatchDna`: `PCM 1/2`, `Modeling`, `Normal PU`, `ALT`, `AMP`, `MOD`, `MFX` + pós-FX `DLY/REV/CHO/EQ`) para a tabela em 1 linha do `Patch Manager`.
- `src/core/managerLibrary.ts` — Lógica pura de `Save to Library`, detecção de nomes duplicados (máx. 16 chars), merge em lote na importação (`skip`, `replace`, `keep_both`) e merge inteligente de Workspace (`analyzeWorkspacePatchMerge` / `mergeWorkspacePatches`, ignorando patches byte-a-byte idênticos).
- `src/core/communityLibrary.ts` — Loader puro do pack comprimido `public/community-patches.bin.gz` (~2.808 patches únicos por bytes, 20 categorias, descompressão nativa `DecompressionStream('gzip')`).
- `src/core/patchFilters.ts` — Engine pura de busca avançada (`-palavra` para excluir), chips incluir/excluir (`≠`, OR no mesmo campo, AND entre campos), ordenação e persistência de Favoritos (`localStorage`).
- `src/core/eqResponse.ts` — Modelo DSP puro de resposta em frequência logarítmica (`20Hz..20kHz`) compartilhado por `Master EQ`, `MOD Equalizer`, `MFX Equalizer` e `AMP`.
- `src/core/blockPresets.ts` — Tabela declarativa `BLOCK_SLICE_SPECS` (com grupo compatível `pcm` para `PCM 1` ↔ `PCM 2`), extração/aplicação de snapshots, detecção de preset ativo (`findMatchingPresetId`), serialização `.json` e persistência em `localStorage`.
- `src/core/assignTargetSpecs.ts` — Ranges reais e formatadores de exibição para os 535 Assign Targets.
- `src/storage/patchStorage.ts` — Persistência binária assíncrona em `IndexedDB` (singleton reutilizável, migração transparente do `localStorage`), rolling **Safety Snapshots** (`MAX_SAFETY_SNAPSHOTS = 30`), `buildSnapshotExportPatches` (numeração `#1`, `#2` para nomes duplicados no `.g5l` sem mutar originais) e backup/restore portátil de Workspace (`serializeWorkspaceBackup` / `parseWorkspaceBackup`, incluindo `userSettings` e `safetySnapshots`).
- `src/hooks/useMidiConnection.ts` — Hook DIP de descoberta de portas, modal MIDI e toggle `Auto Sync`.
- `src/hooks/usePatchLibrary.ts` — Hook de domínio para bibliotecas (`User`, `Presets`, `My Library`, `Community`), hidratação `IndexedDB`, Favoritos, Notes e fila de importação.
- `src/hooks/useSafetySnapshots.ts` — Hook DIP de snapshots automáticos pré-`WRITE`/pré-`Restore`.
- `src/hooks/useSystemState.ts` — Hook DIP que isola `gr55Midi` dos componentes de UI (`SystemView` e painéis em `src/components/system/`), com sync core leve + lazy load dos 10 GK Sets.
- `src/hooks/useBlockPresets.ts` — Hook DIP para clipboard de bloco e presets salvos.
- `src/hooks/useBulkTransfer.ts` — Hook DIP para backup em lote `.g5l` e restauração seletiva no `Patch Manager`.
- `src/core/userSettings.ts` — Preferências do usuário (`sidebarClickMode`, `moduleViewMode`, `autoSyncDefault`, `autoSyncIntervalSec`, `verifyFlashDefault`, `midiMonitorEnabled`).
- `src/hooks/useUserSettings.ts` — Hook DIP que persiste preferências em `localStorage`.
- `src/hooks/useMidiMonitor.ts` — Hook DIP que isola logs/histórico SysEx de `BottomBar` e `MidiMonitorDrawer`.
- `src/hooks/usePatchHistory.ts` — Pilhas de Undo/Redo com refs sincronizadas (fora de updaters do `setState`).
- `src/hooks/useGlobalShortcuts.ts` — Registro centralizado dos atalhos globais de teclado (`Ctrl+S`, `Ctrl+Z/Y`, `Ctrl+C/V`).
- `src/core/patchModel.ts` — Modelo `GR55Patch`, `MidiFrame`, `EMPTY_SYX`, mapa `SYX_BLOCK_BASES` (1333B), `patchFromRawSyx`, `arePatchBytesEqual`, `extractChangedBlockFrames`, `assignByteAddr`, 297 User + 360 Guitar Presets (`LEAD 120`, `RHYTHM 120`, `OTHER 120`).
- `src/core/webMidi.ts` — Interface `MidiTransport` e classe `GR55WebMidi` (Web MIDI bidirecional, fila FIFO de `readUserPatchFull`, coalescência de TX 16ms, detecção de desconexão física, `subscribeLog` e ring buffer `MidiLogEntry` de 200 entradas, scan de 297 nomes User, `Program Change (0xC0)`, `Auto Sync`, gravação permanente em slot User).
- `src/core/g5lParser.ts` — Import/export `.g5l` (incl. `exportPatchesToG5l` com `public/default.g5l`, `readG5lSliceByte`) e `.syx` (`exportPatchToSyx` completo via `writeSyxByte`).
- `src/components/` — `AppLogo`, `HeaderBar`, `PatchSidebar`, `ExportPatchButton`, `SignalChain`, `ParameterEditor`, `AmpEditorPanel`, `PcmTonePickerModal`, `EqualizerPanel`, `ParametricEqGraph`, `BlockPresetBar`, `BlockPresetsManagerTab`, `CommunityLibraryPanel`, `PatchDnaCells`, `PatchContextMenu`, `PatchFilterBar`, `MidiPortModal`, `MidiMonitorDrawer`, `SettingsModal`, `ConfirmModal`, `AboutModal`, `PcmSynthPanel`, `ModelingInstrumentPanel`, `DynamicFxEditor`, `AssignsView`, `PedalGkView`, `ExpPedalSubParams`, `MasterView`, `SystemView` (+ `system/SystemSetupAudioPanel`, `system/SystemMidiPanel`, `system/SystemPedalGkPanel`, `system/SystemGkSetPanel`), `PatchManagerView`, `WritePatchModal`, `ManagerConflictModals`, `BottomBar`, `RotaryKnob`, `StudioSelect`.
- `src/data/` — `gr55-tones.json` (gerado por `scripts/extract-midi-map.mjs`), `gr55-fx-schemas.json` (gerado por `scripts/extract-fx-schemas.mjs`).

## 3. Regras Críticas do Hardware GR-55
- **SysEx carry 7-bit (`syxByteIndex`):** frames USB maiores que 128B (ex.: resposta agrupada `00:00` de 334B cobrindo `00/01/02`, `03:00` de 274B cobrindo `03/04/05`, `10:00` de 214B cobrindo `10/11`) usam carry `effLsb = lsb + (offset >> 7)` e `effOffset = offset & 0x7F`; bloco `0x04` tem `length: 128`.
- **Switches invertidos (`0=ON, 1=OFF`):** `PCM 1` (`20:03`), `PCM 2` (`21:03`), `Modeling` (`10:0A`), `Normal PU` (`02:32`).
- **Escalas PCM / Modeling:** PCM Level (`20/21:04`) e String Levels (`10..15`) usam MIDI `0..127` ↔ UI `0..100`; Pan (`09`) usa `1..127` (centro `64`); PCM Pitch (`20/21:0A..0B`) usa centro `0x40` (`64`). **Atenção:** Modeling String Pitch (`10:11..1C`), 12-String (`10:1F..2A`) e Analog GR (`10:53..56`) são **zero-based** (`0x18=24` para `-24..+24`, `0x0C=12` para `-12..+12`, `0x32=50` para `-50..+50`).
- **Multibyte:** Patch Level (`02:30..31`) 2-byte nibbled `0..200`; PCM Portamento Time (`20/21:0D..0E`) 2-byte nibbled `0..100`; Delay Time (`06:07..09`) 3-byte nibbled `1..3400ms`.
- **Slots ativos (`01 00 00 00`):** USER `0..296` (`MSB 00..02`); LEAD `0..119` (`MSB 10+`), RHYTHM `120..239`, OTHER `240..359`.
- **Roteamento:** `PCM 1/2` (`20/21:16`), `Modeling` (`02:2D`), `Normal PU` (`02:2E`) → `00=BYPS`, `01=AMP`, `02=MFX`. Structure 1 (`02:2C=00`) paralelo `MFX ∥ AMP→MOD`; Structure 2 (`02:2C=01`) série `AMP→MOD→MFX`.
- **Assigns 1–8:** stride linear de 19 bytes a partir de `01:0C`; no Assign 7 cruza página `01:7F → 02:00` (Target byte 0 em `01:7F`, bytes 1..2 em `02:00..01`).
- **Pedal/GK (Patch `00:*`):** `CTL` (`00:11..1E`), `EXP OFF` (`00:1F..35`), `EXP ON` (`00:36..4C`), `EXP SW` (`00:4D..5A`), `GK VOL` (`00:5B..71`), `GK S1` (`00:72..7E`), `GK S2` (`00:7F`, `01:04..0B`), `MOD CTRL` (`02:42..47`).
- **System Global (`02 00 <lsb> <offset>`):** `00` (39B — Setup/Audio/MIDI/GTR→MIDI; `Audio Player` `1B..1C`, `USB In` `1D..1E`, `USB Out` `1F..20` usam par **7-bit** `(b0<<7)|b1` para `0..200`), `02` (128B — Pedal/GK Global, `01=PATCH SETTING`) + `03` (5B), `04..0D` (83B cada — `GK SET 1..10`; `Scale` em `09..0A` usa par **nibble 4-bit**).

## 4. Comandos Rápidos
- **Testes:** `npm test` (rodar sempre `npm test && npm run build` ao concluir mudanças!)
- **Gerar pack Community:** `npm run build-community` (`scripts/build-community-pack.mjs` → `public/community-patches.bin.gz`)
- **Build:** `npm run build` | **Dev:** `npm run dev`
- **Extrair mapa MIDI:** `node scripts/extract-midi-map.mjs`
- **Instalar deps (TLS Windows):** `$env:NODE_OPTIONS="--use-system-ca"; npm install`
- **Referências locais:** `../gr55floorboard_source/` (GPL — manter atribuição a Colin Willcocks / gumtown), `FloorBoard Prints/`, `../ManualGR55PT.pdf`.
