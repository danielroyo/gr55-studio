# GR-55 Studio

A modern real-time patch editor and librarian for the **Roland GR-55** (**GR55** / **GR 55**) **Guitar Synthesizer**, running directly in your browser over USB.

Shape tones, rewire your signal chain, configure pedals and Assigns, organize backups, and fine-tune global settings (`System` + all 10 `GK Sets`) with instant response on your GR-55 — without digging through dozens of submenus on the small LCD screen.

> [!WARNING]
> **Alpha Software Notice — Please Read Before Using**
>
> GR-55 Studio is currently in **early Alpha testing**. It is still under active development, is not yet feature-complete, and **bugs, incomplete behavior, or unexpected glitches may occur**.
>
> **Always back up your GR-55 before writing anything.** Save a full backup of your patches and System settings (directly to a USB flash drive on the GR-55, or using GR-55FloorBoard) before overwriting any User slots or changing global settings. This software is provided **"AS IS"** without warranty of any kind — use it at your own risk.

> [!NOTE]
> **Built with AI ("Vibe Coding")**
>
> In the spirit of full transparency: **GR-55 Studio was created through vibe coding.** Virtually all of the code was written by AI. My role as the creator was to operate the tools, define the structure and features, test everything hands-on with a real Roland GR-55 pedalboard, spot bugs, and guide the workflow and design through continuous feedback.

---

## Key Features

### Real-Time Editing over USB
- **Direct browser connection** in Google Chrome or Microsoft Edge with automatic patch reading and two-way sync.
- **Follows your pedalboard:** changing patches directly on the GR-55 immediately updates the editor.
- **Optional Auto Sync** keeps the screen quietly aligned with your GR-55 while you play.
- **A/B Comparison:** toggle instantly between your saved original patch (**A**) and your current edits (**B**).
- **Undo / Redo, Init & Revert:** experiment freely and roll back any change with confidence.
- **Change summary before WRITE:** review what changed before permanently saving to any User slot (`U01-1` to `U99-3`).
- **Safe live preview for `.g5l` / `.syx` files:** audition patches directly on your GR-55 (`Preview on Uxx-x`) without overwriting your saved User slots.

### Interactive Signal Chain
- View and switch all 4 sound sources (**PCM 1**, **PCM 2**, **MODELING**, and **NORMAL PU**) with independent routing to `BYPS`, `AMP`, or `MFX`.
- Toggle between **Structure 1 (Parallel)** and **Structure 2 (Series)** with a single click, matching the GR-55's signal flow.

### Complete Sound Sources
- **PCM 1 & PCM 2:** browse and search all 910 built-in tones, with full editing for `Tone`, `Pitch`, `Filter / TVF`, `TVA`, and **BPM-synced** `LFO 1 & 2`.
- **COSM Modeling:** dedicated controls for `E.Guitar`, `Acoustic`, `E.Bass`, and `Synth` models, plus `Model NS`, `Pitch`, and **`12-String`**.
- **Normal PU:** on/off switch and level for your guitar's magnetic pickups.

### Amps, Effects & Parametric EQ
- **AMP:** 42 amp models with `Gain Sw`, `Bright`, `Solo / Solo Level`, `Cabinet`, `Mic Type / Distance / Position / Level`, and a live frequency curve.
- **MOD** (14 effect types + `Noise Suppressor`) and **MFX** (20 effect types).
- **Delay** (`1–3400 ms` or BPM-synced note values), **Reverb**, **Chorus**, and **Master EQ**.
- **Real-Time Parametric EQ Graph:** a unified `20Hz–20kHz` logarithmic curve and matching rotary-knob layout across **Master EQ**, **MOD Equalizer**, **MFX Equalizer**, and **AMP** — including `Lo/Hi Cut`, shelf gains, mid `Freq`/`Q`, and `Level`.

### Block Copy/Paste & Reusable Presets
- Copy and paste individual blocks (`AMP`, `MOD`, `MFX`, `Delay`, `Reverb`, `Chorus`, `EQ`, `Modeling`, and `PCM 1 ↔ PCM 2`) between patches.
- Save your favorite settings as named **Block Presets**, recall them in one click, manage them in the `Presets` tab, and **export / import `.json`** preset packs.

### Master, Pedals & Assigns
- **Master:** `Patch Level (0–200)`, `Patch Tempo (20–250 BPM)`, `Guitar Out`, `GK Set Select`, `Alternate Tuning` (13 tunings + per-string `User Shift`), and `V-LINK`.
- **Pedal / GK Control (Patch):** full setup for `CTL`, `EXP SW`, `EXP OFF/ON`, `GK VOL`, `GK S1`, and `GK S2`, with clear visual alerts whenever a controller is overridden by global `System` settings.
- **Assigns 1–8:** all 535 Targets and 72 Sources, `Moment / Toggle`, `Range Lo / Hi`, `Internal Pedal`, and `Wave Pedal`.

### System Settings & 10 GK Sets
- **Setup & Audio:** `Output Select`, `Guitar Out Source`, `Master Tune`, `Tuner Mute`, `USB In/Out Level`, `Audio Player Level`, and `Direct Monitor`.
- **Pedal / GK Global:** `Assign Hold` and per-controller choice between `PATCH SETTING` or a global override.
- **MIDI / Guitar-to-MIDI:** `Patch Ch`, `PC RX/TX`, `V-LINK TX Ch`, `RX PC Map`, `MONO / POLY`, `Chromatic`, `Data Thin`, `String Channel`, `EXP Bend Range`, and `CC#` assignments for `CTL / EXP / GK`.
- **GK Sets (1–10):** manage all 10 guitar pickup banks — name (up to 8 characters), `PU Type`, `Scale` (with `ST` / `LP` shortcuts), phase/direction/S1-S2, gain, `Piezo Low/High`, per-string sensitivity and bridge distance, `Velocity`, `Nuance`, and `Down Tune`.
- **Backup & Restore of System settings:** export and restore all global settings and all 10 GK Sets using a standard `system.syx` file.

### Patch Manager, Library & Community Patches
- Browse **USER** (297 slots with real names scanned from your GR-55), **LEAD** (120), **RHYTHM** (120), **OTHER** (120), and your personal **My Library** tab.
- **Built-in Community Library (2,800+ patches):** inside `Library → Community`, explore over 2,800 unique, deduplicated Guitar-mode patches from the **V-Guitar Forums** and **GR-55FloorBoard** organized into 20 categories (`Rock`, `Synth`, `Acoustic`, `Artist`, `Clean`, `Jazz`, `Normal Guitar`, `Alt Tunings`, `FloorBoard`, and more). Filter by category, search by amp/effect/tone, preview live on your GR-55, and promote favorites straight to **My Library** with one click.
- **Single-line overview table:** quickly scan active `Sources` (`PCM1`, `PCM2`, `Modeling`, `PU`, `ALT`), `AMP · MOD · MFX`, compact 2-letter `FX` tags (`DL`, `RV`, `CH`, `EQ`), and inline **Notes** (or category in `Community`), with instant search.
- **Advanced search, filters, sorting & favorites:** exclude words with `-word`, stack include/exclude filter chips (`Category`, `Source`, `Model`, `AMP`, `FX`), sort by `Slot`, `Name`, or `Category`, adjust rows per page (`50 / 100 / 250 / 500`), and star `★` favorites across all tabs.
- **Full & selective backup/restore:** back up any selection — or all 297 User patches — into a single `.g5l` file, import `.g5l`, `.syx`, and `.mid` (SMF) files, restore selected patches to any starting User slot, and export `.g5l` or single `.syx` files.
- **MIDI port picker:** automatically connects when a single GR-55 is present, or lets you pick between direct USB and wireless USB-MIDI adapters when multiple devices are detected.
- **Save directly to Library:** send any patch or edit straight into **My Library** without generating a file, with smart duplicate-name handling (**Update**, **Save as New**, **Replace**, or **Skip**) for both saving and batch imports.

---

## Getting Started (Windows & macOS)

GR-55 Studio works on **Windows**, **macOS**, and **Linux**.

> **Supported browsers:** **Google Chrome** or **Microsoft Edge**.
> *(**Safari** on macOS is **not** supported because it does not support USB-MIDI connections from the browser.)*

### Step 1 — Install the Official Roland GR-55 USB Driver
Download the driver for your operating system from the official Roland support page:
- **Roland GR-55 Support & Downloads:** [https://www.roland.com/global/products/gr-55/support/](https://www.roland.com/global/products/gr-55/support/)
  - **Windows 10 / 11:** *GR-55 Driver Ver.1.0.1*
  - **macOS:** select the driver that matches your macOS version (e.g., *Ver.1.0.6* for Sonoma and later, or *Ver.1.0.5* for Big Sur / Monterey / Ventura). Follow Roland's included Readme; if prompted, allow the system extension under **System Settings → Privacy & Security**.

### Step 2 — Install Node.js (LTS)
Node.js is used only to launch GR-55 Studio locally on your computer:
1. Go to the official download page: [https://nodejs.org/en/download](https://nodejs.org/en/download)
2. Download the **LTS (Long Term Support)** installer (`.msi` for Windows, `.pkg` for macOS).
3. Run the installer using the default options.

### Step 3 — Start GR-55 Studio
- **On Windows:**
  1. Double-click **`Start-GR55-Studio.bat`** inside the project folder.
     *(On the very first run, it automatically installs dependencies and opens `http://localhost:5173` in your default browser.)*
  2. If it opens in a browser other than Chrome/Edge, copy `http://localhost:5173` into Chrome or Edge.
  3. Connect your GR-55 via USB and click **Connect**.

- **On macOS / Linux:**
  1. Open **Terminal** inside the project folder.
  2. Run:
     ```bash
     npm install
     npm run dev
     ```
  3. Open `http://localhost:5173` in **Google Chrome** or **Microsoft Edge**.
  4. Connect your GR-55 via USB and click **Connect**.

---

## Shortcuts & Mouse Controls

| Action | Shortcut |
| :--- | :--- |
| Save patch permanently (**WRITE**) | `Ctrl + S` |
| Undo / Redo edit | `Ctrl + Z` / `Ctrl + Y` |
| Copy / Paste patch | `Ctrl + C` / `Ctrl + V` |
| Previous / Next patch | `↑` / `↓` |
| Select a range in Patch Manager | `Shift + Click` |
| Reset knob to default value | **Double-click** |
| Adjust knobs or dropdown lists | **Mouse wheel** |
| Quick patch actions menu | **Right-click** |

---

## Credits, License & Legal Disclaimer

### Credits
GR-55 Studio would not exist without the foundational open-source work of the guitar synth community:
- **GR-55FloorBoard** — Copyright © 2007–2026 **Colin Willcocks (`gumtown`)**, based on the original **GT-8 FxFloorBoard** Copyright © 2005–2007 **Uco Mesdag**. This project builds upon GR-55FloorBoard's MIDI tables (`midi.xml`), SysEx address mappings, and `.g5l` / `.syx` file-format documentation.
  - If you appreciate Colin's years of work maintaining FloorBoard for the community, consider supporting him here: [Donate via PayPal](https://paypal.me/gumtown?country.x=NZ&locale.x=en_US).
- **V-Guitar Forums** ([https://www.vguitarforums.com](https://www.vguitarforums.com)) — for years of shared patches, testing, and technical knowledge.
- **Roland Corporation** — official *GR-55 Owner's Manual* and MIDI implementation reference.

### License
This project is released under the **GNU General Public License v3.0 or later (GPL-3.0-or-later)** — see the [LICENSE](./LICENSE) file for the full text.

### Disclaimer
```text
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### Trademarks
*Roland*, *GR-55*, *COSM*, and *GK-3* are trademarks or registered trademarks of Roland Corporation. *Windows* is a trademark of Microsoft Corporation. *macOS* and *Safari* are trademarks of Apple Inc. GR-55 Studio is an independent community project and is not affiliated with, endorsed by, or sponsored by Roland Corporation.
