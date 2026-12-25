import React from 'react';
import { ExternalLink, Guitar, X } from 'lucide-react';

interface AboutModalProps {
  onClose: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({ onClose }) => {
  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#141821] border border-[#2f394d] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#283040] bg-[#11151d]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center">
              <Guitar className="w-4 h-4 text-white" />
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-widest text-white">
                GR-55 Studio
              </h3>
              <div className="text-[10px] text-amber-300 font-semibold">
                v0.3.0 • Alpha Testing
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs text-slate-300 max-h-[75vh] overflow-y-auto">
          <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-3 text-[11px] text-amber-200 leading-relaxed">
            <strong>Alpha Notice:</strong> Always back up your GR-55 patches and System settings
            before writing to the pedalboard. Provided &ldquo;AS IS&rdquo; without warranty under{' '}
            <strong>GPL-3.0-or-later</strong>.
          </div>

          <div className="rounded-lg bg-[#0d1016] border border-[#283040] p-3 text-[11px] text-slate-300 leading-relaxed">
            <strong className="text-cyan-300">Built with AI (Vibe Coding):</strong> Virtually all of
            the code was written by AI, guided by hands-on testing, structure, and feedback on a
            real Roland GR-55.
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
              Quick Shortcuts
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              {[
                ['Ctrl + S', 'Write Patch'],
                ['Ctrl + Z / Y', 'Undo / Redo'],
                ['Ctrl + C / V', 'Copy / Paste Patch'],
                ['↑ / ↓ + Enter', 'Browse Sidebar'],
                ['Shift + Click', 'Range Select'],
                ['Double-click knob', 'Reset Default'],
              ].map(([key, label]) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-2 px-2.5 py-1 rounded bg-[#0d1016] border border-[#222938]"
                >
                  <span className="font-mono-num text-[10px] text-cyan-300">{key}</span>
                  <span className="text-slate-400 truncate">{label}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
              Helpful Links
            </div>
            <div className="flex flex-col gap-1.5">
              {[
                {
                  label: 'Roland GR-55 Official Support & USB Drivers',
                  href: 'https://www.roland.com/global/products/gr-55/support/',
                },
                {
                  label: 'Node.js Official Downloads (LTS)',
                  href: 'https://nodejs.org/en/download',
                },
                {
                  label: 'V-Guitar Forums (Patches & Community)',
                  href: 'https://www.vguitarforums.com',
                },
                {
                  label: 'Support GR-55FloorBoard (Colin Willcocks / PayPal)',
                  href: 'https://paypal.me/gumtown?country.x=NZ&locale.x=en_US',
                },
              ].map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#0d1016] hover:bg-[#1a2230] border border-[#283040] text-cyan-300 hover:text-cyan-200 transition"
                >
                  <span>{link.label}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-70" />
                </a>
              ))}
            </div>
          </div>

          <div className="text-[10px] text-slate-500 leading-relaxed pt-2 border-t border-[#222938]">
            Based on the MIDI/SysEx mapping and reference work of{' '}
            <strong className="text-slate-300">GR-55FloorBoard</strong> © 2007–2026 Colin Willcocks
            (<code className="text-slate-400">gumtown</code>) and{' '}
            <strong className="text-slate-300">GT-8 FxFloorBoard</strong> © 2005–2007 Uco Mesdag.
            Roland, GR-55, and GK-3 are trademarks of Roland Corporation.
          </div>
        </div>

        <div className="flex justify-end px-5 py-3 border-t border-[#283040] bg-[#11151d]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider text-white bg-[#1c222e] hover:bg-[#252d3d] border border-[#2f394d] cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
