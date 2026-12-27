<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/logo-readme-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./docs/logo-readme-light.svg" />
  <img alt="GR-55 Studio" src="./docs/logo-readme-dark.svg" width="260" />
</picture>

<br />

<h3>Modern real-time Web MIDI editor &amp; librarian for the Roland GR-55 Guitar Synthesizer.</h3>

<p>
  Edit patches, rewire your signal chain, browse 2,800+ community tones, and manage backups directly in your browser over USB — no more menu diving on the small LCD screen.
</p>

<p>
  <img src="https://img.shields.io/badge/version-v0.3.0%20Alpha-f97316?style=flat-square" alt="Version v0.3.0 Alpha" />
  <img src="https://img.shields.io/badge/license-GPL--3.0-114b70?style=flat-square" alt="License GPL-3.0" />
  <img src="https://img.shields.io/badge/hardware-Roland%20GR--55-0e4568?style=flat-square" alt="Roland GR-55" />
  <img src="https://img.shields.io/badge/Web%20MIDI-Chrome%20%7C%20Edge-0891b2?style=flat-square" alt="Web MIDI Chrome / Edge" />
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-334155?style=flat-square" alt="Windows | macOS | Linux" />
</p>

<p>
  <a href="#key-features"><strong>Key Features</strong></a>
  &nbsp;·&nbsp;
  <a href="#patch-manager"><strong>Patch Manager</strong></a>
  &nbsp;·&nbsp;
  <a href="#getting-started"><strong>Getting Started</strong></a>
  &nbsp;·&nbsp;
  <a href="#shortcuts"><strong>Shortcuts</strong></a>
  &nbsp;·&nbsp;
  <a href="./ROADMAP.md"><strong>Roadmap</strong></a>
  &nbsp;·&nbsp;
  <a href="#credits-license"><strong>Credits &amp; License</strong></a>
</p>

<br />

<img src="./docs/screenshot-main.jpg" alt="GR-55 Studio — Patch Editor & Signal Chain" width="100%" />

</div>

---

> [!WARNING] WARNING: Read Before Using
> **Early Alpha Software — Always Back Up First**
>
> GR-55 Studio is still under active development and bugs may occur. **Back up your GR-55 patches and System settings** (to a USB flash drive or via GR-55FloorBoard) before writing to User slots or changing global settings. Provided **"AS IS"** without warranty.

> [!NOTE] Note: Built with AI ("Vibe Coding")
>
> In the spirit of full transparency: Virtually all of the code in GR-55 Studio was written by AI, guided by hands-on testing, design direction, and continuous feedback on a real Roland GR-55 pedalboard.

---

<a id="key-features"></a>
## ✨ Key Features

### 🎛️ Real-Time Editing over USB
- **Instant two-way sync:** connect in **Chrome** or **Edge** — switching patches on your GR-55 updates the editor right away (with optional **Auto Sync**).
- **Edit with confidence:** **A/B comparison**, **Undo / Redo**, **Init / Revert**, and a clear **change summary before WRITE**.
- **Safe live preview:** audition `.g5l`, `.syx`, `.mid`, or Community patches directly on your GR-55 without overwriting your saved User slots.

### 🎸 Tone Shaping & Signal Chain
- **Visual Signal Chain:** route all 4 sound sources (**PCM 1**, **PCM 2**, **COSM Modeling**, **Normal PU**) independently and flip between **Structure 1 (Parallel)** and **Structure 2 (Series)** in one click.
- **Complete sound & FX editors:** browse all **910 PCM tones**, **COSM Guitar / Bass / Synth models**, **42 Amps**, **MOD**, **MFX**, **Delay**, **Reverb**, **Chorus**, and a live **Parametric EQ curve**.
- **Reusable Block Presets:** copy/paste individual blocks between patches, save favorite AMP/FX/Synth settings as named presets, and share them as `.json`.

### 🦶 Pedals, Assigns & Global System
- **Live control setup:** configure **Master & Alternate Tunings**, **CTL / EXP / GK pedals**, and all **8 Control Assigns** from clean visual screens.
- **System:** edit global audio, MIDI, and pickup settings for up to 10 guitars, with full `system.syx` backup & restore.

<a id="patch-manager"></a>
### 📚 Patch Manager & 2,800+ Community Patches
- **Everything in one view:** browse **297 User slots**, **360 Factory Presets**, and your personal **My Library** with color-coded tone tags (`Sources`, `AMP · MOD · MFX`, `FX`), favorites, and notes.
- **Built-in Community Library:** search and filter **2,800+ deduplicated patches** from V-Guitar Forums and GR-55FloorBoard by category, amp, or effect, preview live, and save favorites in one click.
- **Easy backups & transfers:** import/export `.g5l`, `.syx`, and `.mid` files, or back up and restore selected slots (or all 297 User patches) at once.

<p align="center">
  <img src="./docs/screenshot-library.png" alt="Patch Manager — My Library with tone tags and filters" width="100%" />
  <br />
  <sub><strong>My Library:</strong> instant overview of sound sources, amps, effects, favorites, and personal notes.</sub>
</p>

<p align="center">
  <img src="./docs/screenshot-community.png" alt="Patch Manager — Built-in Community Library with 2,808 patches" width="100%" />
  <br />
  <sub><strong>Community Library (2,808 patches):</strong> filter by category, amp, or effect and preview live on your GR-55.</sub>
</p>

---

<a id="getting-started"></a>
## 🚀 Getting Started

Works on **Windows**, **macOS**, and **Linux** using **Google Chrome** or **Microsoft Edge**.
*(Safari does not support Web MIDI.)*

1. **Install the Roland GR-55 USB Driver**
   Download and install the driver for your OS from [Roland GR-55 Support](https://www.roland.com/global/products/gr-55/support/).
2. **Install Node.js (LTS)**
   Download the LTS installer from [nodejs.org](https://nodejs.org/en/download) using the default options.
3. **Launch GR-55 Studio**
   - **Windows:** double-click **`Start-GR55-Studio.bat`** inside the project folder (first run installs dependencies automatically and opens `http://localhost:5173`).
   - **macOS / Linux:** run `npm install && npm run dev` in Terminal, then open `http://localhost:5173` in Chrome or Edge.
4. **Connect your GR-55** via USB and click **CONNECT**.

---

<a id="shortcuts"></a>
## ⌨️ Shortcuts & Mouse Controls

| Action                          | Control                 |
| :------------------------------ | :---------------------- |
| Save patch to GR-55 (**WRITE**) | `Ctrl + S`              |
| Undo / Redo                     | `Ctrl + Z` / `Ctrl + Y` |
| Copy / Paste patch              | `Ctrl + C` / `Ctrl + V` |
| Previous / Next patch           | `↑` / `↓`               |
| Select range in Patch Manager   | `Shift + Click`         |
| Reset knob to default           | **Double-click**        |
| Fine-adjust knobs or dropdowns  | **Mouse wheel**         |
| Patch quick-actions menu        | **Right-click**         |

---

<a id="credits-license"></a>
## 🙌 Credits & License

### Credits
GR-55 Studio builds on the open-source MIDI tables, SysEx mappings, and file-format work of the guitar synth community:
- **GR-55FloorBoard** — © 2007–2026 **Colin Willcocks (`gumtown`)**, based on **GT-8 FxFloorBoard** © 2005–2007 **Uco Mesdag**.
  - Consider supporting Colin's years of work for the community: [Donate via PayPal](https://paypal.me/gumtown?country.x=NZ&locale.x=en_US).
- **V-Guitar Forums** ([vguitarforums.com](https://www.vguitarforums.com)) — shared patches, testing, and community knowledge.
- **Roland Corporation** — official *GR-55 Owner's Manual* and MIDI implementation reference.

### License & Disclaimer
Released under the **GNU General Public License v3.0 or later (`GPL-3.0-or-later`)** — see [LICENSE](./LICENSE).

<details>
<summary>Legal Disclaimer &amp; Trademarks</summary>

```text
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

*Roland*, *GR-55*, *COSM*, and *GK-3* are trademarks or registered trademarks of Roland Corporation. *Windows* is a trademark of Microsoft Corporation. *macOS* and *Safari* are trademarks of Apple Inc. GR-55 Studio is an independent community project and is not affiliated with, endorsed by, or sponsored by Roland Corporation.

</details>
